const baseUrl = 'https://www.googleapis.com/youtube/v3/';
const idPattern = /^[A-Za-z0-9_-]{11}$/;
const maxVideos = 5;
const maxResponseBytes = 64 * 1024;
const maxCachedQueries = 128;
const maxConcurrent = 4;
const maxDailySearches = 80;
const dayMs = 24 * 60 * 60 * 1000;
const validId = value => typeof value === 'string' && value.length === 11 && idPattern.test(value);
const label = value => typeof value === 'string' && value.length <= 240 ? value.trim() : '';

async function getItems(fetcher, key, path, params, kind, signal) {
  const url = new URL(path, baseUrl);
  url.search = new URLSearchParams(params).toString();
  const response = await fetcher(url, { headers: { 'X-Goog-Api-Key': key }, redirect: 'error', signal });
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxResponseBytes) {
    void response.body?.cancel().catch(() => {});
    throw new Error('Unavailable YouTube response');
  }
  const chunks = [];
  const reader = response.body.getReader();
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxResponseBytes) throw new Error('Oversized YouTube response');
      chunks.push(value);
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const data = JSON.parse(Buffer.concat(chunks, size).toString('utf8'));
  if (data?.kind !== kind || !Array.isArray(data.items)) throw new Error('Invalid YouTube response');
  return data.items.slice(0, maxVideos);
}

async function findVideos(fetcher, key, query) {
  const signal = AbortSignal.timeout(3000); // One shared deadline across both requests and their bodies.
  const matches = await getItems(fetcher, key, 'search', {
    part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'strict',
    maxResults: String(maxVideos), q: query, fields: 'kind,items(id(kind,videoId))',
  }, 'youtube#searchListResponse', signal);
  const ids = [...new Set(matches.filter(item => item?.id?.kind === 'youtube#video' && validId(item.id.videoId))
    .map(item => item.id.videoId))];
  if (!ids.length) return [];
  const details = await getItems(fetcher, key, 'videos', {
    part: 'snippet,status', id: ids.join(','),
    fields: 'kind,items(kind,id,snippet(title,channelTitle),status(privacyStatus,uploadStatus,embeddable))',
  }, 'youtube#videoListResponse', signal);
  const verified = new Map();
  for (const item of details) {
    if (item?.kind !== 'youtube#video' || !ids.includes(item.id) || item.status?.privacyStatus !== 'public' ||
        item.status.uploadStatus !== 'processed' || item.status.embeddable !== true) continue;
    const title = label(item.snippet?.title);
    const channel = label(item.snippet?.channelTitle);
    if (title && channel) verified.set(item.id, { id: item.id, title, channel });
  }
  return ids.filter(id => verified.has(id)).map(id => verified.get(id));
}

export function createVideoSearch({ key = process.env.YOUTUBE_API_KEY, fetch: fetcher = globalThis.fetch } = {}) {
  const apiKey = key?.trim();
  const cache = new Map();
  const pending = new Map();
  const searches = [];

  return async query => {
    const target = new URL('https://www.youtube.com/results');
    target.searchParams.set('search_query', query);
    const fallback = { videos: [], searchUrl: target.href };
    if (!apiKey) return fallback;
    const now = Date.now();
    const cached = cache.get(query);
    if (cached?.until > now) return cached.data;
    if (pending.has(query)) return pending.get(query);
    while (searches.length && searches[0] <= now - dayMs) searches.shift();
    if (pending.size >= maxConcurrent || searches.length >= maxDailySearches) return fallback;
    searches.push(now);
    const lookup = findVideos(fetcher, apiKey, query).catch(() => []).then(videos => {
      const data = { videos, searchUrl: fallback.searchUrl };
      cache.delete(query);
      if (cache.size >= maxCachedQueries) cache.delete(cache.keys().next().value);
      cache.set(query, { data, until: Date.now() + (videos.length ? 15 * 60_000 : 60_000) });
      return data;
    }).finally(() => pending.delete(query));
    pending.set(query, lookup);
    return lookup;
  };
}
