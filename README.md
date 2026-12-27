# Overcharge

Track your energy drinks and caffeine. Android app and web app.

**[Open the web app](https://daniiielllll.github.io/Overcharge)** · **[Download the Android APK](https://github.com/daniiielllll/Overcharge/releases/latest)**

<table>
  <tr>
    <td align="center"><img src="screenshots/today.png" width="210" alt="Today" /><br><sub><b>Today</b></sub></td>
    <td align="center"><img src="screenshots/calendar.png" width="210" alt="Calendar" /><br><sub><b>Calendar</b></sub></td>
    <td align="center"><img src="screenshots/collection.png" width="210" alt="Collection" /><br><sub><b>Collection</b></sub></td>
    <td align="center"><img src="screenshots/wrapped.png" width="210" alt="Wrapped" /><br><sub><b>Wrapped</b></sub></td>
  </tr>
</table>

<!-- Video: drag your MP4 onto this line in the GitHub editor -->

## Features

- Log a whole can, half or a quarter (`25% / 50% / 100%`), custom ml/mg drinks, or finish a shared can — with Undo (including silent-notification Undo on Android)
- Scan barcodes (including haul mode), read labels, and manage built-in or online barcode packs (*Database only* lives under Barcode packs in Settings)
- Android home screen widgets (including the `1×1` caffeine/cans widget) and two Quick Settings tiles (`Repeat last` and `Scan can`)
- Collect and rate flavours, earn badges, check Records and Calendar totals, and export Story or square Wrapped recaps (by month, semester, 100th can, or custom date range)
- Works offline; an optional Supabase account adds friends, pings, shared barcodes (brand, flavour, size & caffeine only — no photos, prices or history), and **Send → Receive** device transfer
- Scheduled, verified ZIP backups with photos (compatible across Android, iPhone and desktop web), CSV export, auto light/dark, night mode, custom theme codes, English and Romanian

## Install

- **Android:** download the APK from the [latest release](https://github.com/daniiielllll/Overcharge/releases/latest) and open it. (No Wear OS app.)
- **iPhone:** open the [web app](https://daniiielllll.github.io/Overcharge) in Safari, then **Share → Add to Home Screen**.
- **Desktop:** open the [web app](https://daniiielllll.github.io/Overcharge) in any modern browser.

## Database

Run the files in `supabase/` in this order: `schema`, `friend_pings_migration`, `push_migration`, `hardening_migration`, `keepalive_migration`, `fixes_migration`, `codes_migration`, `shared_drinks_migration`, `verified_drinks_migration`. `push_migration` runs once only. After rerunning an older file, run `hardening`, `fixes` and `codes` again. Notification setup: `NOTIFICATIONS.md`.
