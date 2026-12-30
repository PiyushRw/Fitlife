import { useEffect, useMemo, useSyncExternalStore } from 'react';
import ApiService from '../utils/api';
import { localDay, readSession, writeSession } from './journalSession';
import { heldByOtherTab } from './journalCache';

const endpoint = '/api/v1/workouts/journal';
const empty = () => ({ day:localDay(), exercises:[], history:[], restUntil:null, restSeconds:60 });
let latest;
let tabCounter = 0;

function store(owner, token) {
  const key = `fitlife-training-sync:${owner}`;
  const tabId = `${Date.now().toString(36)}-${++tabCounter}-${Math.random().toString(36).slice(2)}`;
  const local = readSession(owner);
  const readMeta = () => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  let meta = readMeta();
  let revision = meta?.revision ?? 0;
  let dirty = !!local && (meta?.dirty ?? true);
  let state = { session:local || empty(), status:owner ? 'loading' : 'guest', volatile:false };
  const listeners = new Set();
  let busy = false;
  let timer;
  const publish = changes => {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  };
  function cache(session, ownEdit = false) {
    if (!owner) return false;
    // Edits from this tab win locally; acknowledgements and server loads leave
    // another tab's unsaved draft intact so it can save or report a conflict.
    if (!ownEdit && heldByOtherTab(readMeta(), tabId)) return true;
    if (!writeSession(owner,session)) return false;
    try { localStorage.setItem(key, JSON.stringify({revision,dirty,tab:tabId})); return true; }
    catch { return false; }
  }
  function sameLogin() { return token && token === ApiService.getToken(); }
  async function sync(load = false, discard = false) {
    if (busy || !owner || !sameLogin()) return;
    busy = true;
    const snapshot = state.session;
    try {
      if (load) {
        const {data} = await ApiService.makeRequest(endpoint);
        if (!sameLogin()) return;
        if (!Number.isSafeInteger(data?.revision) || !(data.journal === null || Array.isArray(data.journal?.exercises))) throw new Error('Invalid journal');
        if (!dirty || (discard && snapshot === state.session)) {
          revision = data.revision;
          dirty = false;
          const session = data.journal || empty();
          publish({session,volatile:!cache(session),status:'saved'});
          return;
        }
        if (revision !== data.revision) {
          if (JSON.stringify(data.journal) !== JSON.stringify(state.session)) {
            publish({status:'conflict'});
            return;
          }
          revision = data.revision;
          dirty = false;
          publish({status:'saved', volatile:!cache(state.session)});
        }
      }
      while (dirty && sameLogin()) {
        const journal = state.session;
        publish({status:'saving'});
        const {data} = await ApiService.makeRequest(endpoint,{method:'PUT',body:{revision,journal}});
        if (!sameLogin()) return;
        if (data?.revision !== revision + 1) throw new Error('Invalid revision');
        revision = data.revision;
        dirty = journal !== state.session;
        publish({status:dirty ? 'saving' : 'saved',volatile:!cache(state.session)});
      }
    } catch (error) { publish({status:error.status === 409 ? 'conflict' : 'offline'}); }
    finally { busy = false; }
  }
  function change(session) {
    if (state.session === session) return;
    dirty = true;
    const blocked = ['offline','conflict'].includes(state.status);
    publish({ session, volatile:!cache(session, true), status:owner && !blocked ? 'saving' : state.status });
    clearTimeout(timer);
    if (owner && !blocked) timer = setTimeout(() => sync(),250);
  }
  return { owner,token,change,sync, get:()=>state, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
}

export function useJournal(owner) {
  const token = owner && ApiService.getToken();
  const journal = useMemo(() => {
    if (!owner) return store(null,null);
    if (latest?.owner !== owner || latest.token !== token) latest = store(owner,token);
    return latest;
  },[owner,token]);
  const state = useSyncExternalStore(journal.subscribe,journal.get);
  useEffect(() => {
    const refresh = () => journal.sync(true);
    refresh();
    window.addEventListener('online',refresh);
    return () => window.removeEventListener('online',refresh);
  },[journal]);
  return { ...state, ...journal };
}
