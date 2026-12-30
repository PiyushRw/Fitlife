# FitLife journal QA — local preview

Three findings addressed. Scope: customer workout journal and saved coach history, with regression coverage across the application. No production changes.

| Priority | Reproduction | Result after fix |
|---|---|---|
| High — crash | Load a stored workout containing a null entry and valid completed exercises. Progress previously threw a TypeError. | Invalid rows are ignored, valid progress remains; all-invalid records fall back, intentional empty workouts stay empty. |
| Medium — inaccessible history | Save more than a default API page, open Workout → Form Coach history. No navigation was available. | Five summaries per page with older/newer navigation. A failed page request preserves the visible list and provides retry. |
| Medium — missing details | Review a session with incomplete reps and detected cues. Only rep/hold totals were visible. | Expand Session details to review sets, incomplete reps, affected reps and individual cue counts. |

## Verification

- 26 front-end Node tests, 17 backend unit tests, 1 database schema test and 24 database API tests passed. PostgreSQL 16.11 was temporary and bound to loopback only. React lint, TypeScript, production build and git diff whitespace check passed. Build warned about old Browserslist data.
- Eight Chromium smoke suites passed: admin, companion, form-coach, journal-refresh, journal, landing, loading, nutrition. The journal refresh test checks the failed-page/retry path, deferred history fetch, context-sensitive videos and manual session progress at 320, 768 and 1440 CSS pixels. Browser fixtures are not live provider data.
- An additional unmocked Chromium → Express → PostgreSQL check passed at 390px: register, reload authenticated session, inspect private empty history, open/close coach, open profile. No external provider traffic required.
- Real MediaPipe model and WASM ran on synthetic camera frames. Landmark and permission/error fixtures validate logic and cleanup, not accuracy on people. Live Google OAuth, YouTube API, Gemini, hosted Supabase, physical devices and non-Chromium browsers were not verified.
