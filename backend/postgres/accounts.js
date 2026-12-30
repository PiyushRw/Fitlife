import { accountView, publicView } from './profile.js';

const accountFields = 'id, first_name, last_name, email, profile, is_active, is_admin, email_verified, last_login, created_at, updated_at';

export function accounts(db) {
  const first = async (sql, values) => (await db.query(sql, values)).rows[0];
  const view = row => row && accountView(row);
  const touchGoogle = subject => first(`UPDATE fitlife.users SET last_login = now(), updated_at = now()
    WHERE google_subject = $1 AND is_active RETURNING id`, [subject]);

  return {
    async register({ firstName, lastName, email, hash, profile }) {
      return view(await first(`INSERT INTO fitlife.users (first_name, last_name, email, password_hash, profile)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (lower(email)) DO NOTHING RETURNING ${accountFields}`,
      [firstName, lastName, email, hash, profile]));
    },
    async credential(email) {
      return first('SELECT id, password_hash FROM fitlife.users WHERE lower(email) = $1 AND is_active', [email]);
    },
    async passwordHash(id) {
      const row = await first('SELECT password_hash FROM fitlife.users WHERE id = $1 AND is_active', [id]);
      return row?.password_hash;
    },
    async recordLogin(id, hash) {
      return view(await first(`UPDATE fitlife.users SET last_login = now(), updated_at = now()
        WHERE id = $1 AND password_hash = $2 AND is_active RETURNING ${accountFields}`, [id, hash]));
    },
    async changePassword(id, oldHash, newHash) {
      return first(`UPDATE fitlife.users SET password_hash = $3, updated_at = now()
        WHERE id = $1 AND password_hash = $2 AND is_active RETURNING id`, [id, oldHash, newHash]);
    },
    async get(id) {
      return view(await first(`SELECT ${accountFields} FROM fitlife.users WHERE id = $1 AND is_active`, [id]));
    },
    async getPublic(id) {
      const row = await first(`SELECT id, first_name, last_name,
        jsonb_build_object('name', profile->'name', 'profilePicture', profile->'profilePicture') AS profile
        FROM fitlife.users WHERE id = $1 AND is_active AND COALESCE(profile->>'privacySettings', 'public') = 'public'`, [id]);
      return row && publicView(row);
    },
    async update(id, { firstName, lastName, profile, preferences, mergePreferences }) {
      return view(await first(`UPDATE fitlife.users SET first_name = COALESCE($2, first_name),
        last_name = COALESCE($3, last_name), updated_at = now(),
        profile = profile || $4::jsonb || CASE WHEN $5::jsonb IS NULL THEN '{}'::jsonb
          ELSE jsonb_build_object('preferences', CASE WHEN $6
            THEN COALESCE(profile->'preferences', '{}'::jsonb) || $5::jsonb ELSE $5::jsonb END) END
        WHERE id = $1 AND is_active RETURNING ${accountFields}`,
      [id, firstName, lastName, profile, preferences, mergePreferences]));
    },
    async google(profile) {
      const { sub, email } = profile;
      const existing = await touchGoogle(sub);
      if (existing) return existing;
      const name = key => typeof profile[key] === 'string' ? profile[key].trim().slice(0, 50) : '';
      const created = await first(`INSERT INTO fitlife.users (google_subject, email, email_verified, first_name, last_name)
        VALUES ($1, $2, true, $3, $4) ON CONFLICT DO NOTHING RETURNING id`,
      [sub, email.trim().toLowerCase(), name('given_name') || 'FitLife member', name('family_name')]);
      // A conflicting normalized email never links two accounts; only the subject resolves a retry.
      return created || touchGoogle(sub);
    },
  };
}