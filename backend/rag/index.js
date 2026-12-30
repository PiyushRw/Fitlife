import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSearch, features } from './embedding.js';

const directory = fileURLToPath(new URL('../../react/src/wellness/', import.meta.url));
const guides = fileURLToPath(new URL('../../react/src/wellness/guides.json', import.meta.url));
const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const cache = join(homedir(), '.cache', 'fitlife', `${hash(directory)}.json`);
const roles = ['guest', 'member', 'admin'];
const slug = /^[a-z0-9_-]+$/i;
const internal = /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]*(?:\?[a-z0-9_-]+=[a-z0-9_-]+)?$/i;
const unsafe = /[<>`@]|https?:\/\/|(?:password|api[_-]?key|token|secret)\s*[:=]|\b[A-Za-z0-9_-]{40,}\b|\d{9,}/i;
const plain = s => typeof s === 'string' && s.trim() && !unsafe.test(s);
const clean = s => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

async function source(file, optional) {
  try {
    const stat = await lstat(file);
    if (!stat.isFile() || stat.size > 2_000_000) throw new Error('Invalid guide source');
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (!Array.isArray(data)) throw new Error('Expected guide array');
    return data;
  } catch (error) {
    if (optional && error.code === 'ENOENT') return [];
    throw error;
  }
}

// Keep paragraphs separate and pack whole sentences; split overlong sentences by word.
function* split(text) {
  for (const paragraph of text.split(/\n\s*\n/)) {
    let chunk = '';
    for (const sentence of clean(paragraph).split(/(?<=[.!?])\s+/)) {
      if (chunk && chunk.length + sentence.length >= 720) {
        yield chunk;
        chunk = '';
      }
      for (const word of sentence.split(' ')) {
        if (chunk.length + word.length >= 720 && chunk) {
          yield chunk;
          chunk = '';
        }
        chunk = chunk ? `${chunk} ${word}` : word;
      }
    }
    if (chunk) yield chunk;
  }
}

function* documents(kind, rows) {
  for (const row of rows) {
    if (typeof row?.id !== 'string' || !slug.test(row.id) || !plain(row.title) || !plain(row.text)
      || !Array.isArray(row.keywords) || !row.keywords.every(plain)) continue;
    let { path, role } = row;
    if (kind === 'senior' || kind === 'natural') {
      if (role !== undefined && role !== 'guest') continue;
      role = 'guest';
      path = kind === 'natural' ? `/natural-wellness?concern=${row.id}`
        : `/senior-wellness?section=${row.section ?? row.id}`;
    }
    if (!roles.includes(role) || typeof path !== 'string' || !internal.test(path)) continue;
    let part = 0;
    for (const text of split(row.text)) {
      const id = kind === 'routes' ? row.id : `${kind}:${row.id}`;
      const doc = { id: part ? `${id}:${part}` : id, title: clean(row.title), text, path, role };
      yield { doc, keywords: row.keywords.map(clean) };
      part++;
    }
  }
}

async function persist(file, entries) {
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(temp, JSON.stringify(entries), { flag: 'wx', mode: 0o600 });
    await rename(temp, file);
    return true;
  } catch {
    await rm(temp, { force: true }).catch(() => {});
    return false; // A read-only deployment can still search the in-memory index.
  }
}

export function createIndex({ directory, cache }) {
  let snapshot, refreshing;
  async function refresh() {
    const kinds = ['routes', 'senior', 'natural', 'guides'];
    const sources = await Promise.all(kinds.map(kind => kind === 'guides'
      ? source(guides, false) : source(join(directory, `${kind}.json`), true)));
    let old = snapshot?.entries;
    if (!old) {
      try { old = new Map(JSON.parse(await readFile(cache, 'utf8'))); }
      catch { old = new Map(); }
    }
    const entries = new Map();
    const passages = [];
    let updated = 0;
    for (const [i, rows] of sources.entries()) {
      for (const { doc, keywords } of documents(kinds[i], rows)) {
        const key = hash([2, doc, keywords]);
        let entry = old.get(doc.id);
        if (entry?.key !== key || !entry.data || entry.checksum !== hash(entry.data)) {
          const data = features({ ...doc, keywords });
          entry = { key, data, checksum: hash(data) };
          updated++;
        }
        entries.set(doc.id, entry);
        passages.push({ ...entry.data, doc }); // never take text, URLs or permissions from cache
      }
    }
    const removed = [...old.keys()].filter(id => !entries.has(id)).length;
    const changed = updated > 0 || removed > 0;
    const persisted = (changed || snapshot?.persisted === false) ? await persist(cache, [...entries]) : true;
    if (!snapshot || changed) snapshot = { entries, passages, searches: new Map() };
    snapshot.persisted = persisted;
    return { total: passages.length, updated, removed, persisted };
  }
  function refreshIndex() {
    refreshing ??= refresh().catch(error => {
      snapshot = undefined;
      throw error;
    }).finally(() => { refreshing = undefined; });
    return refreshing;
  }
  async function retrieve(question, { role = 'guest', limit = 4 } = {}) {
    if (typeof question !== 'string' || !question.trim() || !Number.isInteger(limit) || limit < 1) return [];
    if (!snapshot || refreshing) await refreshIndex();
    if (!roles.includes(role)) role = 'guest';
    if (!snapshot.searches.has(role)) {
      const visible = snapshot.passages.filter(({ doc }) => doc.role === 'guest' || doc.role === role);
      snapshot.searches.set(role, buildSearch(visible));
    }
    return snapshot.searches.get(role)(question, limit);
  }
  return { refreshIndex, retrieve };
}

export const { refreshIndex, retrieve } = createIndex({ directory, cache });