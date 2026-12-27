/* The What’s new screen. */
const updates = () => {
  const web = !!window.ocWeb,
    ver = (n, text) => `<div class="card ver"><b>Version ${n}</b>${n == APP_VERSION ? " <mark>Latest</mark>" : ""}<p>${text}</p></div>`;
  return (
    '<div class="timeline">' +
    ver("5.9", "Shared drink list: switch it on in Account so barcodes you save show up for everyone. Move your drinks to another device with Send and Receive. Database only now lives under Barcode packs in Settings. Fixed a crash when closing the drink form while typing.") +
    ver("5.8", web ? "Version alignment with Android. No Wear OS app." : "New 1×1 widget with today’s caffeine and cans. Repeat last now offers Undo in a silent notification. No Wear OS app.") +
    ver("5.7", "Optional Online Friends on Supabase Free, with email or Google sign-in. Your drinks still work fully offline.") +
    ver("5.6", "Scheduled, verified backups with a warning when one fails. CSV date range and safer merging. Story and square recap cards, semester, 100th can and date ranges, and saved friends.") +
    ver("5.5", "Label reading, barcode packs and Romanian.") +
    ver("5.4", "Auto light and dark, night mode, your own colours and theme codes. Clearer theme previews.") +
    ver("5.3", "Finish a shared can, log custom drinks in ml and mg, and fix or delete recent logs.") +
    ver("5.2", "Safer import that checks the file and asks first. Android ZIP backups open on web and iPhone, with photos. Online barcode lookup on web and iPhone, and more built-in barcodes.") +
    ver("5.1", "Different vibration patterns for different kinds of buttons.") +
    `<details><summary>Older versions</summary>${ver("5.0", "Small fixes to the pop-up pickers.")}${ver("4.9", "Themed pop-up pickers, whole-year recap, new friend compare and recap cards.")}<p><b>Version 4.5</b><br>Settings are split into General, Themes and Updates.</p><p><b>Version 4.4</b><br>Two Quick Settings tiles: Repeat last and Scan can. Better scanning and friend codes on iPhone.</p><p><b>Version 4.3</b><br>Widgets always show three quick-log buttons, with a cleaner layout. A built-in barcode list works offline.</p><p><b>Version 4.2</b><br>Fresher look and widgets, widget previews, swipe to dismiss Undo, and fewer interruptions.</p><p><b>Version 4.1</b><br>Voltlog is now Overcharge. Fixes for scanning during a backup, haul mode, widget Undo and label reading.</p><p><b>Version 4.0</b><br>Barcode check digits, faster rescans of saved cans, compressed friend-compare codes that fit more flavours, ZIP backups with photos, Undo for widget and tile logs, app shortcuts, haul mode, pinch and auto zoom, and weekly auto-backup.</p><p><b>Version 3.3</b><br>Safer database storage, three widget sizes and styles that follow your theme, occasion tags, AMOLED black, accent colours, pop-fizz and haptics.<br><br><b>Version 3.2</b><br>Live scanner with barcode lookup, 25/50/100% logging, one-tap widget and tiles, badges, CSV, new recap card and friend compare.<br><br><b>Version 3.1</b><br>Themed widget and app icon, flip cards, Undo, hold Add can to repeat, history search, month comparison and price trend.<br><br><b>Version 3.0</b><br>Themes moved into Settings, calmer corners and cleaner Collection buttons.<br><br><b>Version 2.9</b><br>Barcode scanning, home screen widget, Wrapped images, days off, flavour details and monthly calendar totals.</p></details></div>` +
    (web ? "" : `<h4>Quick Settings tiles</h4><p><small>Edit your Quick Settings and drag in Repeat last and Scan can.</small></p>`)
  );
};
