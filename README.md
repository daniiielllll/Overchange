# Overcharge

Track your energy drinks and caffeine. Android app and web app.

**[Open the web app](https://daniiielllll.github.io/Overcharge/)** · **[Download the Android APK](https://github.com/daniiielllll/Overcharge/releases/latest)**

<p>
  <img src="screenshots/today.png" width="24%" alt="Today: caffeine and this week">
  <img src="screenshots/collection.png" width="24%" alt="Collection of flavours">
  <img src="screenshots/calendar.png" width="24%" alt="Calendar of cans">
  <img src="screenshots/wrapped.png" width="24%" alt="Monthly Wrapped recap">
</p>

https://github.com/user-attachments/assets/48ba82ad-78b0-4881-8417-96dc359d5179

## Features
- Log a whole can, half or a quarter, with Undo
- Scan barcodes and labels; on Android, also widgets and Quick Settings tiles
- Collect and rate flavours, earn badges, see monthly recaps
- Works offline; an account is optional, for friends, pings and moving drinks between devices
- Backups, themes, English and Romanian

## Install
- **Android:** download the APK from the latest release and open it.
- **iPhone:** open the web app in Safari, then Share → Add to Home Screen.

## Development
- Shared screen code is in `app/src/main/assets/`. Edit it only there.
- Web-only files are in `docs/`. To copy the shared code into the web app: `sh tools/sync-web.sh`
- Tests: `node tests/smoke.mjs && node tests/regress.mjs`

### Database
Run the files in `supabase/` in this order: `schema`, `friend_pings_migration`, `push_migration`, `hardening_migration`, `keepalive_migration`, `fixes_migration`, `codes_migration`, `shared_drinks_migration`.
`push_migration` runs once only. After rerunning an older file, run `hardening`, `fixes` and `codes` again.
Notification setup: `NOTIFICATIONS.md`.
