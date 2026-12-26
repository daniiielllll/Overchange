window.onerror = (m) => {
  document.getElementById("msg").textContent = "Something went wrong: " + m;
};
let S = { log: [], rate: {} },
  bad = false,
  tab = "Today",
  form = null,
  P = new Date();
P.setDate(1);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const day = (t) => {
  const d = new Date(t);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
const row = (a, b) => `<div class="r"><span>${a}</span><b>${b}</b></div>`;
let whole = false;
function wholeYear() {
  whole = true;
  view();
}
function wrapped() {
  const len = whole ? 4 : 7,
    l = S.log.filter((e) => dayOf(e).startsWith(day(P).slice(0, len))),
    d = peakDay(l),
    y = P.getFullYear();
  const before = S.log.filter((e) => dayOf(e).startsWith(day(new Date(y, P.getMonth() - 1, 1)).slice(0, 7))),
    dc = sum(l, "cans") - sum(before, "cans"),
    ds = sum(l, "cost") - sum(before, "cost");
  const versus =
    whole || !before.length
      ? ""
      : `<div class="card">` +
        row("Cans vs last month", dc ? fmt(Math.abs(dc)) + (dc < 0 ? " fewer" : " more") : "same") +
        row("Spending vs last month", Math.abs(ds).toFixed(2) + " " + cur() + (ds < 0 ? " less" : " more")) +
        "</div>";
  const tile = (n, v) => `<div class="card"><b>${v}</b>${n}</div>`,
    name = whole ? y : P.toLocaleString("en", { month: "long" }) + " " + y;
  return (
    picker(whole) +
    ` <button class="${whole ? "go" : ""}" onclick="wholeYear()">Whole year</button></p>` +
    `<div class="card hero">${name}<h1>${fmt(sum(l, "cans"))}</h1>cans</div>` +
    versus +
    (l.length
      ? `<img class="recap" alt="Recap card" src="${recap(l)}"><button class="go" onclick="shareWrapped()">Share card</button>`
      : "") +
    '<button onclick="compare()">Compare with a friend</button>' +
    (l.length
      ? `<div class="tiles">${tile("litres quantity", (sum(l, "ml") / 1000).toFixed(2)) + tile("mg caffeine", Math.round(sum(l, "mg"))) + tile(cur() + " spent", sum(l, "cost").toFixed(2))}</div><div class="card">` +
        row("Top brand", esc(topOf(l, (e) => e.brand))) +
        row("Top flavour", esc(topOf(l, (e) => e.flavour))) +
        row("Biggest day", d[0] + ", " + Math.round(sum(d[1], "mg")) + " mg") +
        "</div>"
      : "<p>Nothing logged here. Pick another month.</p>")
  );
}
const unique = () => Object.values(Object.fromEntries(S.log.map((e) => [key(e), e])));
const picker = (noMonth) => {
  const now = new Date().getFullYear(),
    first = Math.min(now - 1, ...S.log.map((e) => new Date(e.t).getFullYear()));
  let y = "";
  for (let i = now; i >= first; i--) y += `<option ${i == P.getFullYear() ? "selected" : ""}>${i}</option>`;
  return `<p><select onchange="setM(this.value)">${noMonth ? `<option value="" selected disabled>Month</option>` : ""}${Array.from({ length: 12 }, (_, i) => `<option value="${i}" ${!noMonth && i == P.getMonth() ? "selected" : ""}>${new Date(2000, i, 1).toLocaleString("en", { month: "long" })}</option>`).join("")}</select> <select onchange="setY(this.value)">${y}</select>`;
};
function setM(m) {
  if (tab == "Wrapped") whole = false;
  P.setMonth(+m);
  view();
}
function setY(y) {
  P.setFullYear(+y);
  view();
}
function recent() {
  const mon = (new Date().getDay() + 6) % 7,
    v = weekMg(),
    max = Math.max(1, ...v);
  return (
    '<div class="card">This week<div class="week">' +
    v
      .map(
        (x, i) =>
          `<div class="${x ? "has" : ""} ${i == mon ? "now" : ""}"><i style="height:${(x / max) * 68}px"></i>${"MTWTFSS"[i]}</div>`,
      )
      .join("") +
    "</div></div>"
  );
}
const backBtn = (t) => `<button class="backbtn" aria-label="Back" onclick="go('${t}')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7"/></svg></button>`;
function offerUndo(m, prev) {
  clearTimeout(timer);
  $("msg").innerHTML = esc(m) + '<button id="undo">Undo</button>';
  $("undo") &&
    ($("undo").onclick = () => {
      S = JSON.parse(prev);
      keep();
      $("msg").textContent = "";
      view();
    });
  timer = setTimeout(() => ($("msg").textContent = ""), 6000);
}
let held = false,
  press;
function hold() {
  held = false;
  press = setTimeout(() => {
    held = true;
    quickAdd();
  }, 550);
}
function release() {
  clearTimeout(press);
}
function quickAdd() {
  const l = [...S.log].reverse().find((e) => !e.pw);
  if (!l) return addMenu();
  const prev = JSON.stringify(S);
  const e = entry(l, freeTime(Date.now()));
  S.log.push(e);
  keep();
  view();
  offerUndo("Added " + l.brand + " " + l.flavour, prev);
  logged();
}
function go(t) {
  tab = t;
  sel = "";
  closeForm();
}
let shown = "",
  mgShown = 0,
  sel = "",
  brandF = "All";
const cur = () => S.cur || "lei";
const items = (l) =>
  [...l]
    .reverse()
    .map(
      (e) =>
        `<div class="item"><i class="stripe" style="background:hsl(${hue(e.flavour)} 90% 62%)"></i>${shot(e.photo) ? `<img loading="lazy" decoding="async" alt="" src="${esc(shot(e.photo))}">` : ""}<span style="flex:1">${esc(e.brand)} ${esc(e.flavour)}<br><small>${dayOf(e)}, ${Math.round(e.mg)} mg caffeine${e.part < 1 ? ", " + e.part * 100 + "%" : ""}${e.tag ? ", " + TAGS[e.tag] : ""}</small></span><button onclick="open_(S.log.find(x=>x.t==${e.t}))">Edit</button></div>`,
    )
    .join("");
/* Settings show their choices as buttons, because the system pop-up list ignores the theme. */
function segments() {
  $("m").querySelectorAll("select").forEach((s) => {
    const box = document.createElement("div");
    box.className = "seg";
    [...s.options].forEach((o) => {
      const b = document.createElement("button");
      b.textContent = o.text;
      b.className = o.selected ? "go" : "";
      b.onclick = () => {
        s.value = o.value;
        [...box.children].forEach((x) => (x.className = x == b ? "go" : ""));
        s.dispatchEvent(new Event("change"));
      };
      box.appendChild(b);
    });
    s.hidden = true;
    s.parentElement.after(box);
  });
}
/* Settings, split into three tabs. */
let setTab = "General";
function settingsView() {
  const tabs = `<div class="chips tabs">${["General", "Themes", "Updates"].map((t) => `<button class="${t == setTab ? "go" : ""}" onclick="setTab='${t}';view()">${t}</button>`).join("")}</div>`;
  const general = () =>
    widgetSettings() +
    `<label>Currency<select onchange="S.cur=this.value;keep()">${["lei", "€", "$", "£", "Ft"].map((c) => `<option ${c == cur() ? "selected" : ""}>${c}</option>`).join("")}</select></label><p><small>This changes the symbol only. Saved prices are not converted.</small></p>${lookSettings("feedback")}<label>Online barcode lookup<select onchange="S.offline=this.value=='Off';keep()"><option>On</option><option ${S.offline ? "selected" : ""}>Off</option></select></label><p><small>Your saved cans and a built-in list are checked first, without internet. With this on, other barcodes are looked up on Open Food Facts (ODbL). Only the barcode is sent, and the answer is kept on this phone for up to a week.</small></p><h2>Backup</h2>${autoPanel()}<button onclick="App.export(JSON.stringify(S))">Export backup (${window.ocWeb ? "JSON" : "ZIP"})</button><button onclick="App.exportCsv(toCsv())">Export CSV</button><button onclick="App.restore()">Import</button><p><small>The ${window.ocWeb ? "JSON file" : "ZIP"} is the full backup, photos included. CSV holds the drink history only.</small></p>`;
  const themes = () =>
    `${lookSettings("look")}<label>Animations<select onchange="S.still=this.value=='Off';keep();view()"><option>On</option><option ${S.still ? "selected" : ""}>Off</option></select></label>` + themeList();
  const updates = () => {
    const web = !!window.ocWeb,
      ver = (n, text) => `<p><b>Version ${n}</b><br>${text}</p>`,
      features = [
        "Live barcode scanner",
        !web && "Label matching",
        !web && "Haul mode: log several cans at once",
        "Pre-workout logging",
        "Occasion tags",
        "Partial cans and Undo",
        "Flip cards in Collection",
        "History search",
        "Month comparison and price trend",
        "Badges, recap cards and offline friend compare",
        "AMOLED black and accent colours",
        "Pop-fizz sound",
        !web && "Widgets and Quick Settings tiles",
        !web && "App shortcuts (hold the app icon)",
        web ? "JSON and CSV backup, ZIP import" : "ZIP and CSV backup",
      ].filter(Boolean);
    return (
      row("Current version", APP_VERSION) +
      row("Drinks and photos stored", storageUsed()) +
      (web ? "" : `<h2>Quick Settings tiles</h2><p><small>Edit your Quick Settings and drag in Repeat last and Scan can.</small></p>`) +
      "<h2>Features</h2>" +
      features.map((x) => row(x, "")).join("") +
      "<h2>What’s new</h2>" +
      ver("5.2", "Safer import that checks the file and asks first. Android ZIP backups open on web and iPhone, with photos. Online barcode lookup on web and iPhone, and more built-in barcodes.") +
      ver("5.1", "Different vibration patterns for different kinds of buttons.") +
      `<details><summary>Older versions</summary>${ver("5.0", "Small fixes to the pop-up pickers.")}${ver("4.9", "Themed pop-up pickers, whole-year recap, new friend compare and recap cards.")}<p><b>Version 4.5</b><br>Settings are split into General, Themes and Updates.</p><p><b>Version 4.4</b><br>Two Quick Settings tiles: Repeat last and Scan can. Better scanning and friend codes on iPhone.</p><p><b>Version 4.3</b><br>Widgets always show three quick-log buttons, with a cleaner layout. A built-in barcode list works offline.</p><p><b>Version 4.2</b><br>Fresher look and widgets, widget previews, swipe to dismiss Undo, and fewer interruptions.</p><p><b>Version 4.1</b><br>Voltlog is now Overcharge. Fixes for scanning during a backup, haul mode, widget Undo and label reading.</p><p><b>Version 4.0</b><br>Barcode check digits, faster rescans of saved cans, compressed friend-compare codes that fit more flavours, ZIP backups with photos, Undo for widget and tile logs, app shortcuts, haul mode, pinch and auto zoom, and weekly auto-backup.</p><p><b>Version 3.3</b><br>Safer database storage, three widget sizes and styles that follow your theme, occasion tags, AMOLED black, accent colours, pop-fizz and haptics.<br><br><b>Version 3.2</b><br>Live scanner with barcode lookup, 25/50/100% logging, one-tap widget and tiles, badges, CSV, new recap card and friend compare.<br><br><b>Version 3.1</b><br>Themed widget and app icon, flip cards, Undo, hold Add can to repeat, history search, month comparison and price trend.<br><br><b>Version 3.0</b><br>Themes moved into Settings, calmer corners and cleaner Collection buttons.<br><br><b>Version 2.9</b><br>Barcode scanning, home screen widget, Wrapped images, days off, flavour details and monthly calendar totals.</p></details>`
    );
  };
  return `<div class="sethead">${backBtn("Today")}<div><h2>Settings</h2><small>Made with AI by B.C. Daniel</small></div></div>` + tabs + (setTab == "Themes" ? themes() : setTab == "Updates" ? updates() : general());
}
function view() {
  const screen = form ? "form" : tab,
    TABS = ["Today", "Calendar", "Records", "Wrapped", "Collection"],
    moved = screen != shown,
    dir = TABS.indexOf(screen) < TABS.indexOf(shown) ? "rev" : "fwd";
  shown = screen;
  const today = S.log.filter((e) => dayOf(e) == day(Date.now()));
  applyTheme();
  document.body.classList?.toggle("still", !!S.still);
  document.body.classList?.toggle("sub", tab == "Settings" || tab == "Themes" || tab == "Badges");
  let h = "";
  if (form) h = form.list ? pwView() : edit();
  else if (tab == "Today") {
    const [run, max] = streaks();
    const mg = Math.round(sum(today, "mg"));
    h =
      `<div class="card hero"><small>Caffeine today</small><h1>${mg} mg</h1><div class="stats"><div><b>${fmt(sum(today, "cans"))}</b><small>cans</small></div><div><b>${sum(today, "ml")} ml</b><small>quantity</small></div></div></div><div class="card">${FLAME} <b>${run} day streak</b> · best ${max}<br>${MOON} <b>${daysOff()}</b> days off this month</div>${recent()}` +
      `<div class="card">${row("Spent today", sum(today, "cost").toFixed(2) + " " + cur())}</div>`;
  } else if (tab == "Badges") h = badgeView();
  else if (tab == "Settings" || tab == "Themes") h = settingsView();
  else if (tab == "Calendar") {
    const d = P,
      m = day(d).slice(0, 8),
      g = group(S.log, (e) => dayOf(e)),
      n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
      max = Math.max(1, ...Object.values(g).map((l) => sum(l, "mg")));
    h =
      `<input style="width:100%" placeholder="Search brand or flavour" value="${esc(query)}" oninput="find(this.value)"><div id="found">${found()}</div>` +
      picker() +
      `<h2>${P.toLocaleString("en", { month: "long", year: "numeric" })}</h2>` +
      (() => {
        const l = S.log.filter((e) => dayOf(e).startsWith(m));
        return `<div class="tiles">${[
          ["cans", fmt(sum(l, "cans"))],
          ["mg caffeine", Math.round(sum(l, "mg"))],
          [cur() + " spent", sum(l, "cost").toFixed(2)],
        ]
          .map(([n, v]) => `<div class="card"><b>${v}</b>${n}</div>`)
          .join("")}</div>`;
      })() +
      `<div class="heat" style="margin-top:10px">` +
      '<i style="background:none"></i>'.repeat((new Date(d.getFullYear(), d.getMonth(), 1).getDay() + 6) % 7);
    for (let i = 1; i <= n; i++) {
      const k = m + String(i).padStart(2, "0");
      h += `<i class="${k == sel ? "sel" : ""}" onclick="dayInfo('${k}')"><b style="opacity:${sum(g[k] || [], "mg") / max}"></b><span>${i}</span></i>`;
    }
    const dl = S.log.filter((e) => dayOf(e) == sel);
    h +=
      "</div>" +
      (sel.startsWith(m)
        ? `<h2>${sel}</h2>` + (dl.length ? stats(dl) + items(dl) : "<p>Nothing logged this day.</p>")
        : "<p>Tap a day to see its history.</p>");
  } else if (tab == "Records") {
    h = "<h2>Prediction for this year</h2><p>" + predict();
    for (const [n, len] of [
      ["Daily", 10],
      ["Monthly", 7],
      ["Yearly", 4],
    ])
      h +=
        `<h2>${n} highscores</h2>` +
        row("Cans", best(len, "cans")) +
        row("Quantity", best(len, "ml")) +
        row("Caffeine", best(len, "mg"));
  } else if (tab == "Wrapped") h = wrapped();
  else {
    const byFlavour = group(drinks(), fkey),
      all = Object.values(byFlavour).map((l) => l.at(-1)),
      brands = [...new Set(all.map((e) => e.brand.trim().toUpperCase()))].sort();
    if (!brands.includes(brandF)) brandF = "All";
    const rate = (e) => +S.rate[e.brand + " " + e.flavour] || 0,
      c = all.filter((e) => brandF == "All" || e.brand.trim().toUpperCase() == brandF);
    if (byRate) c.sort((a, b) => rate(b) - rate(a));
    h =
      `<h2>${c.length} flavours collected</h2><button onclick="byRate=!byRate;view()">${byRate ? "Sorted by rating" : "Sort by rating"}</button><div class="chips">${["All", ...brands].map((b) => `<button class="${b == brandF ? "go" : ""}" data-b="${esc(b)}" onclick="brandF=this.dataset.b;view()">${esc(b)}</button>`).join("")}</div><div class="grid">` +
      c.map((e) => card(byFlavour[fkey(e)])).join("") +
      "</div>";
  }
  if (!form && !S.log.length && (tab == "Today" || tab == "Records" || tab == "Collection")) h = empty();
  $("m").innerHTML = h;
  if (!form && (tab == "Settings" || tab == "Themes")) segments();
  pushLook();
  checkBadges();
  saveScreen();
  $("a").innerHTML =
    !form && tab == "Today"
      ? `<button class="go" onpointerdown="hold()" onpointerup="release()" onpointerleave="release()" onpointercancel="release()" oncontextmenu="return false" onclick="if(!held)addMenu()">Add can</button><button onclick="pwList()">Pre-workout</button>`
      : "";
  $("n").innerHTML = TABS.map((t) => `<button class="${t == tab ? "on" : ""}" onclick="go('${t}')">${t}</button>`).join(
    "",
  );
  $("n").style.setProperty("--i", Math.max(0, TABS.indexOf(tab)));
  $("n").style.setProperty("--o", TABS.includes(tab) ? 1 : 0);
  $("m").className = "";
  if (moved) {
    void $("m").offsetWidth;
    $("m").className = dir;
  }
  $("m")
    .querySelectorAll(".heat>i")
    .forEach((e, i) => e.style.setProperty("--d", i));
  if (screen == "Today") countUp(Math.round(sum(today, "mg")), moved);
}
function countUp(to, moved) {
  const el = $("m").querySelector("h1"),
    from = moved ? 0 : mgShown,
    t0 = performance.now();
  mgShown = to;
  if (!el || from == to || S.still || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const step = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / 600));
    el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)) + " mg";
    if (k < 1) requestAnimationFrame(step);
  };
  step(t0);
}
/* Web keeps photos in IndexedDB; Android paths pass through unchanged. */
const shot = (s) => (window.ocPhoto ? ocPhoto(s) : s) || "";
const APP_VERSION = "5.2";
/* Android reports file sizes; the web adds its saved history and photo blobs. */
function storageUsed() {
  const bytes = window.App?.storage
    ? +App.storage()
    : new Blob([window.localStorage?.cc || ""]).size + (window.ocPhotoBytes?.() || 0);
  return bytes < 1048576 ? Math.ceil(bytes / 1024) + " KB" : (bytes / 1048576).toFixed(1) + " MB";
}
let yes = null;
function sheet(h) {
  $("sheet").innerHTML = "<div>" + h + "</div>";
}
function shut() {
  yes = null;
  $("sheet").innerHTML = "";
}
function ask(m, fn, label = "Yes") {
  sheet(
    `<p>${esc(m)}</p><button class="go" onclick="okay()">${label}</button><button onclick="shut()">Cancel</button>`,
  );
  yes = fn;
}
function okay() {
  const f = yes;
  shut();
  f && f();
}
function addMenu() {
  sheet(
    quickRows() +
      `<button class="go" onclick="shut();App.scan('can')">Scan barcode or label</button><button onclick="shut();App.gallery()">Pick from gallery</button><button onclick="shut();open_({})">Type it in</button><button onclick="shut()">Cancel</button>`,
  );
}
let byRate = false,
  query = "";
const ICON = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`,
  FLAME = ICON("M12 2c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 3-6 0 2 1 3 2 3 2-3 0-6 2-10z"),
  MOON = ICON("M14 2a10 10 0 1 0 8 14A8 8 0 0 1 14 2z");
const empty = () =>
  '<div class="card" style="text-align:center;padding:28px"><h2 style="border:0">Nothing logged yet</h2><button class="go" onclick="addMenu()">Add your first can</button></div>';
function card(l) {
  const e = l.at(-1),
    priced = l.filter((x) => x.price > 0),
    k = e.brand + " " + e.flavour,
    pic = shot([...l].reverse().find((x) => shot(x.photo))?.photo),
    old = priced.slice(0, -1),
    last = priced.at(-1),
    usual = old.length ? sum(old, "price") / old.length : 0,
    diff = usual ? last.price - usual : 0;
  return (
    `<div class="fc" style="--hue:hsl(${hue(e.flavour)} 90% 62%)" onclick="this.classList.toggle('on')"><div><div class="face">${pic ? `<img loading="lazy" decoding="async" alt="" src="${esc(pic)}">` : ""}<div class="cap"><b>${esc(k)}</b><br><small>${S.rate[k] ? esc(S.rate[k]) + "/10" : "not rated"}</small></div></div><div class="face back">` +
    row("Cans", fmt(sum(l, "cans"))) +
    row("Last had", dayOf(l.at(-1))) +
    row("Price", last ? last.price.toFixed(2) + " " + cur() : "none") +
    row("Trend", Math.abs(diff) < 0.01 ? "steady" : Math.abs(diff).toFixed(2) + (diff > 0 ? " dearer" : " cheaper")) +
    `<select data-k="${esc(k)}" onclick="event.stopPropagation()" onchange="S.rate[this.dataset.k]=this.value;keep();this.closest('.fc').querySelector('.cap small').textContent=this.value?this.value+'/10':'not rated'"><option value="">Rate</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<option ${S.rate[k] == i ? "selected" : ""}>${i}</option>`).join("")}</select><button onclick="event.stopPropagation();renameCan(${e.t})">Rename / merge</button></div></div></div>`
  );
}
function found() {
  const q = query.trim().toLowerCase();
  if (!q) return "";
  const l = S.log.filter((e) => (e.brand + " " + e.flavour).toLowerCase().includes(q));
  return l.length
    ? `<p>${l.length} found</p>` + items(l.slice(-20)).replace(/ mg caffeine<\/small>/g, " mg caffeine</small>")
    : "<p>No matches.</p>";
}
function find(v) {
  query = v;
  $("found").innerHTML = found();
}
function dayInfo(k) {
  sel = sel == k ? "" : k;
  view();
}
let timer;
function note(m) {
  $("msg").textContent = m;
  clearTimeout(timer);
  timer = setTimeout(() => ($("msg").textContent = ""), m == "Scanning…" ? 20000 : 2000);
}
function busy() {
  note("Scanning…");
}
function back() {
  if (window.closePicker?.()) return true;
  if ($("sheet").innerHTML) {
    shut();
    return true;
  }
  if (form || tab != "Today") {
    go(!form && tab == "Themes" ? "Settings" : "Today");
    return true;
  }
  return false;
}
function logPart(d, part) {
  const prev = JSON.stringify(S),
    e = entry(d, freeTime(Date.now()), part);
  S.log.push(e);
  S.log.sort((a, b) => a.t - b.t);
  keep();
  view();
  offerUndo(`Added ${part * 100}% of ${d.brand} ${d.flavour}`, prev);
  logged();
}
let menu = [];
function quickRows() {
  menu = top3();
  return menu
    .map(
      (d, i) =>
        `<div class="quick"><span>${esc(d.brand)} ${esc(d.flavour)}<br><small>${d.each} ml</small></span>${[0.25, 0.5, 1].map((p) => `<button onclick="shut();logPart(menu[${i}],${p})">${p * 100}%</button>`).join("")}</div>`,
    )
    .join("");
}
