# FitLife OAuth, Admin and Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. Steps use checkbox syntax for tracking.

**Goal:** Make local sign-in reliable, separate customer and administrative experiences, and retain usable pages during slow loads.

**Architecture:** Keep FitLife JWT and Google PKCE and use the PostgreSQL `is_admin` flag as the source of truth. Preserve route splitting and journal tokens. Shared loading components render route-appropriate placeholders.

**Tech Stack:** Express, PostgreSQL, React, Vite, Supertest, Playwright.

**Spec:** User-approved scope: canonical OAuth origin, separate admin dashboard with account controls, real aggregates and audit, operator-only role assignment, and reusable responsive skeletons.

## Global Constraints

- No hosted writes, secret changes, provider credential logging, migration application outside disposable PostgreSQL, push or deploy.
- Preserve OAuth state, nonce, PKCE, and existing customer routes. Authorization reads current database state; request data cannot set role.
- Leave preexisting env-template deletions untouched.

## Review Focus

- Loopback origin mismatch must land on the callback cookie host before setting OAuth state.
- Anonymous and customer sessions must not access admin data; operators provision roles outside HTTP.
- Disabling an account must remove access and record a durable audit entry; admins cannot disable admins.
- Slow document/data loads must keep app structure, communicate status accessibly, and respect reduced motion.

## Tasks

- [ ] OAuth: fixture test mismatched loopback host before implementing canonical pre-hop; preserve verified identity tests. Document same-origin dev settings and distinguish callback failure from database outage.
- [ ] RBAC + admin experience: integration-test guest/customer denial, admin summary/control/audit, disabled session, spoofed role ignored. Create PostgreSQL migration for audit, add API gates and admin routing/UI; keep customer profile features.
- [ ] Loading: write browser smoke for delayed route and profile requests, implement shared skeletons with journal CSS; keep route splitting and navigation.
- [ ] Verify: backend suite, disposable PostgreSQL schema and API suites, frontend lint/build and Playwright sweeps. Note any live confirmation that isn't possible.
