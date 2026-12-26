# Stage 0A: file and bug map (commit 6cccee5)

## Folders
| Area | Path |
|---|---|
| Shared screen code (edit here, copy to web) | app/src/main/assets/ (js/, app.css, catalog.json) |
| Web app (GitHub Pages) | docs/ : same js/css/catalog, plus index.html, sw.js, manifest.json, js/web-shim.js, vendor/ |
| Android native | app/src/main/java/com/daniel/cancount/ |
| Database | data/Db.kt (tables), data/Repo.kt (all reads and writes) |
| Pure logic with unit tests | calc/ and app/src/test/ |
| JS tests, backup samples | tests/, test-fixtures/ |

## "overchange" (the app's shown name is Overcharge)
- `.github/workflows/pages.yml:1`
- `docs/sw.js:1`
- `docs/js/web-shim.js:1`
- `docs/js/web-shim.js:6`
- `docs/js/web-shim.js:7`
- `docs/js/web-shim.js:32`
- `docs/js/web-shim.js:394`
- `docs/js/web-shim.js:400`
- `docs/js/web-shim.js:403`

Do not rename the two `overchange_web_*` storage keys or the `overchange-auto-` style prefixes without reading the old names too, or saved settings and backup pruning break.

## Version
- "4.5": only the What's new text, js/views.js line 185 (app and docs).
- Real version: app/build.gradle.kts, versionName 5.1, versionCode 31. The What's new list is behind.

## The 13 built-in barcodes (app and docs catalog.json, all check digits valid)
- 9002490100070: Red Bull Original, 250 ml
- 90162602: Red Bull Original, 250 ml
- 0611269991000: Red Bull Original, 250 ml
- 90162800: Red Bull Sugarfree, 250 ml
- 90415425: Red Bull Zero, 250 ml
- 90446535: Red Bull Peach, 250 ml
- 5060335635228: Monster Original, 500 ml
- 5060517882976: Monster Pipeline Punch, 500 ml
- 5060639122899: Monster Pacific Punch, 500 ml
- 7090042481625: Monster Ultra White, 500 ml
- 5060896621869: Monster Ultra Watermelon, 500 ml
- 5999884034469: Hell Classic, 250 ml
- 5999884034445: Hell Sugarfree, 250 ml

## Brand grouping (why "Hell 20th Anniversary" can split from "Hell")
No code mentions that edition. The split comes from grouping on the saved brand text:
- js/views.js 254-259: Collection chips and filter use brand.trim().toUpperCase().
- js/views.js 50: "Top brand" uses the raw brand.
- js/calc.js 58 and 99: key() and fkey() use the whole brand text.
- js/badges.js 11 and 66: their own matching rules.
- js/scan.js 106-135: norm() and findBrand(), used by scanning only.
Schema v2 now stores brandKey "hell" for these. The screens do not use it yet, so the split is still visible.

## Bugs found
1. **Data loss risk:** web Import (js/web-shim.js, restore) overwrites all history with whatever file is picked: no check, no confirm.
2. Brand split above.
3. What's new stops at 4.5 while the app is 5.1.
4. Web "Copy my code" (web-shim.js, about line 310) builds friend codes separately from js/social.js.
5. build-workflow-copy.txt and tiles-manifest-snippet.xml look like leftovers.

## Stages 1-11
The stage list was not provided, so there is no per-stage checklist yet. Send it and this map becomes one.

# Stage 0B: schema v2
Fields are documented at the top of js/schema.js. Migration is additive and runs on first start; Room stays at version 1 because entries are stored as JSON.
- Pre-workouts have entryType "preworkout", a third value beyond can and custom_pour.
- price stays the price of a full can; cost stays the money for that entry.
- Deleted entries go to state.tombstones with deletedAt. Nothing merges backups yet.
- CSV does not carry ids yet.
- test-fixtures/ were generated from the v5.1 code. They are not exports from a real phone.
