# Live Training Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Count observed movement once in active training and keep signed-in workout progress across devices.

**Architecture:** React consumes deltas from cumulative engine counters. One account-owned, revisioned PostgreSQL journal backs the local cache. Saving optional coaching summaries remains separate.

**Tech Stack:** React, MediaPipe, Express, PostgreSQL, Node tests, Playwright.

**Spec:** Approved live progress recommendation in conversation: match six movements, preserve partial work, rest automatically, allow undo, offer unplanned exercises and synchronize Today, Training, history and Progress.

## Global Constraints
No video, pose coordinates or inferred weights in storage. No role changes, hosted writes, commits or deploys. Use disposable loopback database tests.

## Review Focus
Reject writes to other accounts. Do not double-count repeated snapshots. Never let stale writes silently replace new ones. Count qualified seconds rather than plank reps. Keep incomplete movements out of totals.

### Task 1: PostgreSQL training journal
- [ ] Test GET and PUT /api/v1/workouts/journal in backend/test/postgres-journal.test.js: empty journal, active owner, restricted schema, stale write 409, rerun migrations.
- [ ] Add migration and backend/postgres/journal.js, wire app and readiness. GET data = {revision:0,journal:null} initially; PUT {revision,journal} returns new data. Run npm run test:postgres-schema and npm run test:postgres-api on disposable PostgreSQL.

### Task 2: Local journal and live feedback
- [ ] Write react/tests/coach-progress.test.js against actual journalSession.js. Reject duplicate snapshots, count partial reps and holds, switch, cap, undo and rest.
- [ ] Connect FormCoach.jsx to Workout.jsx via a deltas-only callback. Show live target, rest and unplanned add. Do not replay saved summaries. Test with scripted camera in Chromium.

### Task 3: Sync and surfaces
- [ ] Test owner-scoped persistence, unavailable API, conflicts and reload. Add journalSync.js to hydrate and serialize dirty snapshots, preserve offline pending writes and expose conflicts. Show completed work in Daily.jsx. Run production build, frontend unit and smoke suites, and disposable API checks.
