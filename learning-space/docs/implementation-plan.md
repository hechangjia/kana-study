# Learning Space implementation plan — 2026-12-08

## Design and scope
Add a self-contained /space/ app to the existing static kana site. Keep kana and drill unchanged except navigation links. Use vanilla TypeScript, Vite and native IndexedDB: no runtime UI dependency, remote API, tracking, login or fake history. Quiet warm-white/ink interface, muted category accents, tabular clock, main workspace + task column. Responsive stack and dark/system themes.

Models: LearningPlan, Category, TaskTemplate, DailyTask, StudySession (timestamp intervals), ActiveTimer, UserPreferences. One versioned IndexedDB state record, every mutation inside a readwrite transaction; re-read before mutation to serialize cross-tab writes. Timer accumulation uses real timestamps and paused intervals; countdown caps at its deadline. Finish is idempotent by timer id. Day statistics split intervals at local midnight. Checkbox state never fabricates study sessions.

Sources remain in learning-space/, build is published to space/ by an explicit scoped publishing script. Service worker scope space/ only. Existing site assets must remain unchanged. JSON import validates every field and cross-reference before replacement; active imported timers become paused; previous state retained as backup. No personal records committed.

## Tasks
- [x] Core: write failing tests for pause/resume/countdown/idempotency/midnight/aggregation/import; implement domain and model.
- [x] Storage: IndexedDB transactional actions, revision broadcasting, initial templates, persistence errors.
- [x] UI: dashboard, digital clock/stopwatch/countdown, tasks, plan/template/category editing, recurrence, markdown paste, focus and shortcuts.
- [x] Statistics: actual/planned donut, date/plan/category filters, yearly activity, streaks, daily history and editable sessions.
- [x] Settings: themes, language, clock/week/goal/heat thresholds, sound and requested notifications, JSON/CSV, safe clear/backup.
- [x] Delivery: scoped PWA/offline, strict typecheck, tests, production build, desktop/mobile/browser QA, existing kana regression.
- [x] Publish: inspect diff, commit, fast-forward main, push, verify Pages and live URLs.

## Acceptance and honest limitations
Test persistence, two-tab contention, refresh/close recovery, long-away warning, cross-midnight allocation, duplicate finishing, editing charts, keyboard/focus and mobile overflow. OS notifications cannot be guaranteed while browser is closed; count completion is reconciled on reopening. Imported/restored data stays local; browser data clearing is destructive. Only real sessions drive actual charts. No native pronunciation or kanji assets are part of this dashboard request.
