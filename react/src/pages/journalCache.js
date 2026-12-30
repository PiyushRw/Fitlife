// Shared cache coordination for training journals open in more than one tab.
// A tab may replace the cached session with its own edit, but an acknowledgement
// or server load must never overwrite another tab's unsaved draft.
export function heldByOtherTab(existing, tabId) {
  return Boolean(existing?.dirty && existing.tab && existing.tab !== tabId);
}
