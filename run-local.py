"""Run the Windows FitLife development stack against its own local database."""
import json, os, secrets, socket, subprocess as sp, sys, time, urllib.request
from pathlib import Path

project = Path(__file__).resolve().parent
home = Path(os.environ['LOCALAPPDATA']) / 'FitLifeDev'
bin_dir = home / 'pgsql/bin'
data = home / 'data'
if not (bin_dir / 'pg_ctl.exe').exists():
    sys.exit(f'Install PostgreSQL 16 binaries under {bin_dir} first.')
for port in (55437, 5000, 5173):
    with socket.socket() as sock:
        if sock.connect_ex(('127.0.0.1', port)) == 0:
            sys.exit(f'Port {port} is busy. Close the previous local stack first.')

def pg(tool, *args, **kw):
    return sp.run([bin_dir / (tool + '.exe'), *args], check=True, **kw)

password = home / 'db-password'
if not data.exists():
    if not password.exists():
        password.write_text(secrets.token_urlsafe(32), encoding='ascii')
    pg('initdb', '-D', data, '-U', 'postgres', '--auth=scram-sha-256', '--pwfile', password, '--encoding=UTF8', '--no-locale')
secret = password.read_text(encoding='ascii').strip()
ctl = ['-D', data, '-w']
children = []
try:
    pg('pg_ctl', *ctl, '-l', home / 'postgres.log', '-o', '-h 127.0.0.1 -p 55437', 'start')
    connection = ['-h', '127.0.0.1', '-p', '55437', '-U', 'postgres', '-w']
    db_env = dict(os.environ, PGPASSWORD=secret)
    check = pg('psql', *connection, '-XAt', '-d', 'postgres', '-c', "SELECT 1 FROM pg_database WHERE datname='fitlife_dev'", env=db_env, capture_output=True, text=True)
    if check.stdout.strip() != '1':
        pg('createdb', *connection, 'fitlife_dev', env=db_env)
    env = dict(os.environ, DATABASE_URL=f'postgresql://postgres:{secret}@127.0.0.1:55437/fitlife_dev', JWT_SECRET=secrets.token_urlsafe(48), NODE_ENV='development', PORT='5000', FRONTEND_URL='http://localhost:5173', GOOGLE_REDIRECT_URI='http://localhost:5000/api/v1/auth/google/callback')
    sp.run(['node', 'scripts/migrate-postgres.js'], cwd=project/'backend', env=env, check=True)
    def launch(folder, args, environment, url):
        proc = sp.Popen(['node', *args], cwd=project/folder, env=environment)
        children.append(proc)
        for _ in range(80):
            if proc.poll() is not None:
                sys.exit(f'{folder} failed to start.')
            try:
                with urllib.request.urlopen(url, timeout=2) as response:
                    if folder == 'backend' and json.load(response)['status'] != 'ready':
                        raise RuntimeError('PostgreSQL not ready')
                    return
            except OSError:
                time.sleep(.25)
        sys.exit(f'{folder} did not become ready.')
    launch('backend', ['server-postgres.js'], env, 'http://127.0.0.1:5000/api/health/db')
    launch('react', ['node_modules/vite/bin/vite.js', '--host', 'localhost', '--port', '5173', '--strictPort'], dict(os.environ, VITE_API_URL='http://localhost:5000'), 'http://localhost:5173/')
    print('FitLife ready: http://localhost:5173/   Ctrl+C to stop.', flush=True)
    if '--check' not in sys.argv:
        while all(child.poll() is None for child in children):
            time.sleep(.5)
except KeyboardInterrupt:
    pass
finally:
    for child in children:
        if child.poll() is None:
            child.terminate()
        child.wait(timeout=10)
    # pg_ctl start can time out while the postmaster is still coming up, so
    # always try to stop it, including after a failed or partial startup.
    for attempt in range(3):
        stopped = sp.run([bin_dir / 'pg_ctl.exe', *ctl, '-m', 'fast', 'stop'], capture_output=True, text=True)
        output = stopped.stdout + stopped.stderr
        if stopped.returncode == 0 or 'no server running' in output or 'does not exist' in output:
            break
        if attempt < 2:
            time.sleep(1)
    else:
        print('Warning: PostgreSQL may still be running; stop it with pg_ctl.', file=sys.stderr)
