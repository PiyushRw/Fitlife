# FitLife Form Coach and Journal Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development.

**Goal:** Simplify the customer journal and deliver six-movement, local-first camera coaching with automatic recognition, optional manual override, and private session history.

**Architecture:** React/Vite lazy loads a Web Worker with real MediaPipe Pose Landmarker, and a pure temporal JavaScript engine classifies observations then applies exercise-specific form and rep/hold rules. Existing Express/PostgreSQL auth and persistence handle opt-in metric history; recommendations use contextual YouTube search or provider-verified IDs. Gemini is not needed for any core loop.

**Tech Stack:** React, Vite, MediaPipe Tasks Vision, Web Worker/Canvas/getUserMedia/Speech Synthesis, Node/Express/PG and Playwright.

**Spec:** Approved Training Journal redesign and Form Coach scope plus follow-up automatic recognition brief.

## Global constraints

- Work in the existing `feat/customer-preview` checkout and preserve unrelated changes, including env-template deletions. Do not read/alter secrets or write hosted databases, deploy, push or commit.
- Six IDs: `squat`, `push-up`, `bicep-curl`, `lunge`, `shoulder-press`, `plank`. No fabricated scores, numeric confidence probabilities, video IDs, landmark storage, video logging or uploads. Provide calibration and explicit uncertain/idle/transition states. Visible coaching cues are approximate, not medical advice.
- Camera cleanup is mandatory on pause/end/unmount/failure, including late permission resolution. Normal workout logging remains available.

## Workstreams

- [ ] Rule engine: rolling-window recognition behind `createRecognizer`, smoothed view gating and per-exercise FSM/count/hold via `createCoachEngine`; unit tests with landmark fixtures, then real recorded motion where available.
- [ ] Live coach: lazy camera dialog, worker lifecycle, adaptive resolution/cadence, skeletal overlay, statuses and optional voice, metrics and opt-in save; Playwright for permission denial, media cleanup and privacy. Keep actual model initialization separate from deterministic scripted-landmark tests.
- [ ] API/storage: migration `202612060004_form_coach.sql`, owner-scoped history/write and bounded YouTube integration, disposable PostgreSQL validation, optional server-only key. Make contexts available in UI without relying on provider.
- [ ] Journal refresh: Profile, Workout, Nutrition hierarchy/disclosure, simple session flow/rest timer, contextual videos, accessible responsive tests, preserve existing flows and reuse journal tokens.
- [ ] Integration: inspect diffs, run lint and TypeScript/Vite build, native PostgreSQL schema/API tests, exercise-engine and browser suites. Inspect production pages on loopback and distinguish synthetic or recorded input from hands-on camera and hosted checks.
