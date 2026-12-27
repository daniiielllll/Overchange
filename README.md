# Overcharge
Energy drink tracker: Android APK and web app.

- Shared screen code: `app/src/main/assets/`. Edit it only there.
- Web-only files: `docs/`. To run the web app locally: `sh tools/sync-web.sh`
- Tests: `node tests/smoke.mjs && node tests/regress.mjs`

## Database
Run in `supabase/`, in this order: `schema`, `friend_pings_migration`, `push_migration`, `hardening_migration`, `keepalive_migration`, `fixes_migration`, `codes_migration`, `shared_drinks_migration`.
`push_migration` runs once only. After rerunning an older file, run `hardening`, `fixes` and `codes` again.
Notification setup: `NOTIFICATIONS.md`.
