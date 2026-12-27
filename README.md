# Overcharge

Track your energy drinks and caffeine. Android app and web app.

**[Open the web app](https://daniiielllll.github.io/Overcharge)** · **[Download the Android APK](https://github.com/daniiielllll/Overcharge/releases/latest)**

<table>
  <tr>
    <td align="center"><img src="docs/mockups/today.png" width="210" alt="Today dashboard" /><br><sub><b>Today</b></sub></td>
    <td align="center"><img src="docs/mockups/add-can.png" width="210" alt="Add Can bottom sheet" /><br><sub><b>Add Can</b></sub></td>
    <td align="center"><img src="docs/mockups/collection.png" width="210" alt="Collection" /><br><sub><b>Collection</b></sub></td>
    <td align="center"><img src="docs/mockups/wrapped.png" width="210" alt="Wrapped summary" /><br><sub><b>Wrapped</b></sub></td>
  </tr>
</table>

<!-- Keep your existing GitHub-uploaded MP4 link here (or drag Overcharge-ad-v14.mp4 into the GitHub editor to replace it) -->
Overcharge-ad-github.mp4

<details>
<summary><b>More screens & widgets (11 more mockups)</b></summary>
<br>

<table>
  <tr>
    <td align="center"><img src="docs/mockups/records.png" width="210" alt="Records" /><br><sub><b>Records</b></sub></td>
    <td align="center"><img src="docs/mockups/badges.png" width="210" alt="Badges" /><br><sub><b>Badges</b></sub></td>
    <td align="center"><img src="docs/mockups/friends.png" width="210" alt="Friends" /><br><sub><b>Friends</b></sub></td>
    <td align="center"><img src="docs/mockups/settings.png" width="210" alt="Settings" /><br><sub><b>Settings</b></sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/mockups/backup-restore.png" width="210" alt="Backup and Restore" /><br><sub><b>Backup &amp; Restore</b></sub></td>
    <td align="center"><img src="docs/mockups/barcode-packs.png" width="210" alt="Barcode Packs" /><br><sub><b>Barcode Packs</b></sub></td>
    <td align="center"><img src="docs/mockups/whats-new.png" width="210" alt="What's New" /><br><sub><b>What's New</b></sub></td>
    <td align="center"><img src="docs/mockups/ui-kit.png" width="210" alt="UI Kit components" /><br><sub><b>UI Kit</b> (optional)</sub></td>
  </tr>
</table>

**Android Widgets (4 layouts)**

<table>
  <tr>
    <td align="center"><img src="docs/mockups/widget-1.png" width="210" alt="Widget layout 1" /><br><sub><b>Widget 1 (1×1)</b></sub></td>
    <td align="center"><img src="docs/mockups/widget-2.png" width="210" alt="Widget layout 2" /><br><sub><b>Widget 2</b></sub></td>
    <td align="center"><img src="docs/mockups/widget-3.png" width="210" alt="Widget layout 3" /><br><sub><b>Widget 3</b></sub></td>
    <td align="center"><img src="docs/mockups/widget-4.png" width="210" alt="Widget layout 4" /><br><sub><b>Widget 4</b></sub></td>
  </tr>
</table>

</details>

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

Run the files in `supabase/` in this order: `schema`, `friend_pings_migration`, `push_migration`, `hardening_migration`, `keepalive_migration`, `fixes_migration`, `codes_migration`, `shared_drinks_migration`. `push_migration` runs once only. After rerunning an older file, run `hardening`, `fixes` and `codes` again. Notification setup: `NOTIFICATIONS.md`.
