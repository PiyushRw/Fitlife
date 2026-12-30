import test from 'node:test';
import assert from 'node:assert/strict';
import * as journal from '../src/pages/journalSession.js';
import { readSession, sessionProgress, writeSession } from '../src/pages/journalSession.js';
import { heldByOtherTab } from '../src/pages/journalCache.js';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
} });
const row = { id: 'first', name: 'Squat', sets: 2, reps: 8, completed: true, weight: 0 };
test('a shared cache write leaves another tab\'s unsaved draft alone', () => {
  assert.equal(heldByOtherTab({ dirty: true, tab: 'b' }, 'a'), true);
  assert.equal(heldByOtherTab({ dirty: true, tab: 'a' }, 'a'), false);
  assert.equal(heldByOtherTab({ dirty: false, tab: 'b' }, 'a'), false);
  assert.equal(heldByOtherTab({ dirty: true }, 'a'), false);
  assert.equal(heldByOtherTab(null, 'a'), false);
});
test('a damaged exercise does not break the journal or hide valid progress', () => {
  writeSession('a', { day: 'today', exercises: [null, row, { ...row, name: {} }, { ...row, id: 'bad', weight: {} }], restUntil: 'invalid' });
  const session = readSession('a', 'today');
  assert.deepEqual(sessionProgress(session), { total: 1, completed: 1 });
  assert.deepEqual(session.exercises[0].logs, Array(2).fill({ reps: 8, weight: 0 }));
  assert.equal(session.restUntil, null);
  assert.equal(readSession('b', 'today'), null);
  assert.equal(readSession('a', 'tomorrow'), null);
});
test('an intentionally empty workout stays empty; unusable records fall back', () => {
  writeSession('b', { day: 'today', exercises: [] });
  assert.deepEqual(readSession('b', 'today').exercises, []);
  writeSession('b', { day: 'today', exercises: [null] });
  assert.equal(readSession('b', 'today'), null);
});

const draft = { day: 'today', exercises: [{ id: 'lift', name: 'Squat', sets: 2, reps: 8, logs: [] }], history: [], restSeconds: 90 };
test('logging actual sets starts rest, survives reload and supports undo', () => {
  const first = journal.logSet(draft, 7, 32.5, 1000);
  assert.equal(first.restUntil, 91000);
  writeSession('lift', first);
  const saved = readSession('lift');
  assert.deepEqual(sessionProgress(saved), { total: 1, completed: 0 });
  assert.deepEqual(journal.setProgress(saved), { total: 2, completed: 1 });
  assert.equal(saved.exercises[0].completed, false);
  assert.deepEqual(saved.exercises[0].logs, [{ reps: 7, weight: 32.5, at:1000, source:'manual' }]);
  const last = journal.logSet(saved, 6, 30, 92000);
  assert.equal(last.restUntil, null);
  assert.equal(last.exercises[0].completed, true);
  assert.equal(journal.logSet(last, 1, 1), last);
  const undone = journal.undoSet(last);
  assert.equal(undone.restUntil, null);
  assert.deepEqual(undone.exercises, first.exercises);
  assert.equal(journal.logSet(draft, 0, 1), draft);
});
test('finishing saves only logged work and clears the active workout atomically', () => {
  const first = journal.logSet(draft, 8, 0, 1000);
  const finished = journal.finishSession(first, 25000);
  writeSession('history', finished);
  const saved = readSession('history');
  assert.deepEqual(saved.exercises, []);
  assert.deepEqual(saved.history[0].exercises, first.exercises);
  assert.equal(saved.restUntil, null);
  assert.equal(journal.finishSession(saved), saved);
  assert.equal(readSession('other'), null);
});