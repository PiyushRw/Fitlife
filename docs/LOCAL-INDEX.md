# Local FitLife retrieval

From `backend/`, run `node --test test/rag-index.test.js`. To build or update the local cache without starting a server:

```sh
node --input-type=module -e "import { refreshIndex } from './rag/index.js'; console.log(await refreshIndex())"
```

`await retrieve(question, { role: 'guest', limit: 4 })` returns ranked `{ id, title, text, path, role, score }` passages or `[]`. The default role is guest. Pass the authenticated server role, never a request-body role. Members and admins each get guest guides plus their own role only. Unknown roles get guest access. Links are internal navigation targets, not authorization grants. No chat generation, profile lookup, network request, model download, question log or question cache is involved.

## Sources and maintenance

Ship `backend/rag/` and `react/src/wellness/` in their repository-relative locations. The only inputs are reviewed static JSON arrays:

- `routes.json` in the wellness directory: route/function descriptions, string `id`, `title`, `text`, string-array `keywords`, internal `path` and explicit `role` (`guest`, `member`, `admin`). Keep IDs unique and stable. Describe functionality, never user records.
- Optional `senior.json` and `natural.json` there: public articles with the same content fields. Senior links use `/senior-wellness?section=` plus `section` (defaults to `id`); natural links use `/natural-wellness?concern=` plus `id`. Use URL-safe alphanumeric, underscore or hyphen slugs.
- `react/src/wellness/guides.json`: reviewed public-facing summaries of Home, FAQ, Form Coach and journal guides. Update these summaries when their source pages change. FAQ statements are descriptions, not an independent guarantee of billing terms or deployed capabilities.

Do not point this at uploads, profiles, chat history, setup guides, source code, secrets or general documentation directories. The trust boundary is editorial review and read-only deployment of these files; field validation is not a personal-data detector. No directory crawling or execution of page code. Missing wellness files contribute no rows. Invalid records are skipped; malformed files fail refresh and invalidate the in-memory snapshot.

## Local index and scoring

The first query initializes the index. The Guide checks for changes on the first request after 60 seconds. For immediate updates, call `await refreshIndex()` in **each running process** or restart it. Concurrent refresh calls share a promise. The result reports `total`, `updated`, `removed` (chunk counts) and `persisted`. Normalized paragraphs are grouped by sentence up to roughly 720 characters, falling back to word boundaries. A versioned SHA-256 hash covers each passage, its permissions, path and keywords. Only new or changed chunks need new features; deleted chunks disappear on refresh. Bump the feature version in the hash when changing tokenization or concept mapping.

The local account's `~/.cache/fitlife/<source-directory-hash>.json` holds sparse passage features and checksums, not the original answers. Protect it like the guide files. Writes use temporary files and rename. Missing or corrupt entries rebuild; a read-only cache falls back to memory (`persisted: false`). Delete the cache and restart for a cold rebuild.

`embedding.js` implements CPU explicit semantic analysis in JavaScript, not a pretrained neural model. Each accessible passage is a dimension. Role-specific term postings project queries and documents into that space using inverse document frequency and title/keyword/body weights. Shared contexts and a small wellness synonym vocabulary support paraphrases without an external inference service. Dense normalized vectors are derived lazily in memory after filtering; changes to any passage can change the basis. This quadratic vector store suits a small curated site, not a large document archive. Unseen vocabulary without a matching concept cannot be inferred.

Ranking combines cosine similarity (30%), concept coverage (25%), exact token coverage (20%), field prominence (20%) and exact title match (5%). Require at least 40% concept coverage and a score of 0.30, keep the best chunk per link and apply the limit. Scores are relevance signals on a 0–1 scale, not probabilities. Use the empty result for clarification rather than guessing.