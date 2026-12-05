# FitLife Training Journal

The public page is a journal cover: one existing training photograph, a sign-in action, and an index that explains what visitors can do. The application borrows the journal’s ruled rows and matching navigation, not its physical form. Workouts start at the session log; Nutrition starts with loggable meals and today’s actual intake. Tools for exercise discovery, food photos, plan generation, and history are secondary to those tasks.

- **Color:** `journal.css` owns the graphite ground, slate surfaces, readable muted copy and line/control colors. Lime marks primary actions, selected navigation, focus and progress, not decoration. Errors keep a distinct red treatment and explicit text.
- **Typography:** local Barlow Condensed 700 for display headings; system text for labels, forms and dense reading. Use tabular figures for nutrition quantities. The Barlow Latin WOFF2 is from Google Fonts; its OFL is alongside it. The cover uses the repository’s existing `workout-hero.webp`.
- **Layout:** at desktop widths the work area has a narrow schedule/workout/nutrition rail. On phones it becomes a horizontal row with text labels; panels and forms stack in reading order. Keep sections and action groups flexible rather than imposing fixed heights.
- **Interaction:** 44px navigation and primary controls, visible focus, native dialog focus containment/return, stable status regions, labelled form fields and explicit loading/empty/error states. The layout does not rely on reveal animation. Default workout rows are examples, not claimed history; completion reflects only entries marked done in this session.

The Companion uses a history rail and a separate conversation panel; on phones the history stacks above the conversation. Quick chat uses the same message log and composer in a native dialog. Failed requests leave the draft in place, and clearing history requires confirmation.
