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
/* What the Wrapped screen and its card cover. */
let span = "month",
  rangeFrom = "",
  rangeTo = "",
  cardShape = "story";
function setSpan(v) {
  span = v;
  view();
}
function wrapped() {
  const range = recapRange(),
    l = range.list,
    d = peakDay(l),
    before = S.log.filter((e) => dayOf(e).startsWith(day(new Date(P.getFullYear(), P.getMonth() - 1, 1)).slice(0, 7))),
    dc = sum(l, "cans") - sum(before, "cans"),
    ds = sum(l, "cost") - sum(before, "cost");
  const versus =
    span != "month" || !before.length
      ? ""
      : `<div class="card">` +
        row("Cans vs last month", dc ? fmt(Math.abs(dc)) + (dc < 0 ? " fewer" : " more") : "same") +
        row("Spending vs last month", money(Math.abs(ds)) + (ds < 0 ? " less" : " more")) +
        "</div>";
  const field = (name, id, value) => `<label>${name}<button type="button" class="datef" onclick="openCal('${id}')"><span>${value ? value.split("-").reverse().join("/") : "dd/mm/yyyy"}</span>${CAL_ICON}</button></label>`;
  const mode = (on, v, n) => `<button class="${on ? "go" : ""}" onclick="setSpan('${v}')">${n}</button>`;
  const cans = sum(l, "cans"),
    flavours = Object.values(group(l.filter((e) => !e.pw), fkey)).sort((a, b) => sum(b, "cans") - sum(a, "cans")),
    top = flavours[0],
    title = span == "month" ? P.toLocaleString(locale(), { month: "long" }) : span == "year" ? P.getFullYear() : "range",
    tile = (n, t) => `<div class="card"><b class="num">${n}</b><small>${t}</small></div>`;
  const summary = !l.length
    ? ""
    : `<div class="card hero wr"><div><small>Your ${title}</small><h1>${fmt(cans)} <i>${word(cans, "can")}</i></h1></div><div class="quad">${tile(Math.round(sum(l, "mg")), "mg caffeine")}${tile(money(sum(l, "cost")), "spent")}${tile(volume(sum(l, "ml")), "drunk")}${tile(flavours.length, word(flavours.length, "flavour"))}</div></div>` +
      (top ? `<div class="card topf">${coverOf(top[0]) ? `<img alt="" src="${esc(coverOf(top[0]))}">` : ""}<mark>Top flavour</mark><br><b>${esc(shortName(top.concat(dbCans().filter((d) => fkey(d) == fkey(top[0])))))}</b><br><small>${plural(sum(top, "cans"), "can")} <span>${"★".repeat(Math.min(5, Math.floor(+S.rate[`${top[0].brand} ${top[0].flavour}`] || 0)))}</span></small></div>` : "");
  return (
    `<div class="two slim">${mode(span != "custom" && span != "century", "month", L("By month", "Pe luni"))}${mode(span == "custom", "custom", L("From–to", "De la–până la"))}</div>` +
    (span == "custom" ? `<div class="two">${field("From", "from", rangeFrom)}${field("To", "to", rangeTo)}</div>` : span == "century" ? "" : picker(span == "year")) +
    summary +
    versus +
    (l.length
      ? `<small class="label">Story formats</small><div class="shapes">${[["story", "9:16 Story"], ["portrait", "4:5 Portrait"], ["square", "1:1 Square"]].map(([v, n]) => `<button class="${v == cardShape ? "go" : ""}" onclick="cardShape='${v}';view()">${n}</button>`).join("")}</div>` +
        `<img class="recap" alt="Recap card" src="${recap(range, cardShape, true)}">`
      : "") +
    `<div class="two slim">${l.length ? `<button onclick="shareWrapped()">Share card</button>` : ""}<button onclick="friendsSheet()">${L("Offline Compare", "Compară offline")}</button></div>` +
    (l.length ? "" : `<p>${range.hint || "Nothing logged here. Pick another month."}</p>`)
  );
}
/* Filter chips show the brand only, even when an edition or flavour was saved in the brand field. */
const FILTER_BRANDS = ["Red Bull", "Monster", "Hell", "Burn", "Rockstar", "Kong", "Prime", "Celsius", "Relentless", "Reign", "NOS"];
function brandName(e) {
  const raw = String(e.brand || "").trim().replace(/\s+/g, " "),
    flat = (t) => fold(t).toLowerCase().replace(/[^a-z0-9]+/g, ""),
    words = raw.split(" "),
    known = FILTER_BRANDS.find((b) => words.some((_, i) => flat(words.slice(0, i + 1).join("")) == flat(b)));
  if (known) return known;
  let name = raw.replace(/\s+(\d+(st|nd|rd|th)\b|anniversary|limited|edition|energy|drink|classic|original|zero|sugar ?free)(\s.*|$)/i, "");
  const f = String(e.flavour || "").trim();
  if (f && name.toLowerCase().endsWith(" " + f.toLowerCase())) name = name.slice(0, -f.length).trim();
  return name.replace(/(^| )\p{Ll}/gu, (c) => c.toUpperCase());
}
const unique = () => Object.values(Object.fromEntries(S.log.map((e) => [key(e), e])));
const picker = (noMonth) => {
  const now = new Date().getFullYear(),
    first = Math.min(now - 1, ...S.log.map((e) => new Date(e.t).getFullYear()));
  let y = "";
  for (let i = now; i >= first; i--) y += `<option ${i == P.getFullYear() ? "selected" : ""}>${i}</option>`;
  return `<div class="two"><select onchange="setM(this.value)">${tab == "Wrapped" ? `<option value="all" ${noMonth ? "selected" : ""}>${L("Whole year", "Tot anul")}</option>` : noMonth ? `<option value="" selected disabled>Month</option>` : ""}${Array.from({ length: 12 }, (_, i) => `<option value="${i}" ${!noMonth && i == P.getMonth() ? "selected" : ""}>${new Date(2000, i, 1).toLocaleString(locale(), { month: "long" })}</option>`).join("")}</select> <select onchange="setY(this.value)">${y}</select></div>`;
};
function setM(m) {
  if (m == "all") return setSpan("year");
  if (tab == "Wrapped" && span != "semester") span = "month";
  P.setMonth(+m);
  view();
}
function setY(y) {
  P.setFullYear(+y);
  view();
}
function stepM(n) {
  P.setMonth(P.getMonth() + n);
  view();
}
function jump(k) {
  const [y, m] = k.split("-").map(Number);
  P = new Date(y, (m || 1) - 1, 1);
  go("Calendar");
  sel = k.length == 10 ? k : "";
  view();
}
/* A rough year-end figure while there are fewer than 14 days of logs. */
function earlyGuess() {
  const now = new Date(),
    y = now.getFullYear(),
    l = S.log.filter((e) => new Date(e.t).getFullYear() == y);
  if (!l.length) return "";
  const first = new Date(Math.min(...l.map((e) => e.t))).setHours(0, 0, 0, 0),
    passed = Math.max(1, Math.ceil((now - first) / 864e5)),
    left = Math.max(0, Math.ceil((new Date(y + 1, 0, 1) - now) / 864e5)),
    at = (k) => Math.round(sum(l, k) * (1 + left / passed));
  return `<h3>≈ ${at("cans")} ${word(at("cans"), "can")}</h3><p>${at("mg")} mg caffeine by 31 December (early estimate)</p>`;
}
/* Short sentences worked out from the log. Each appears only when there is enough data. */
function insights() {
  const now = new Date(),
    back = (n) => day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)),
    between = (from, to) => S.log.filter((e) => dayOf(e) >= back(from) && dayOf(e) <= back(to)),
    change = (a, b) => Math.round((Math.abs(a - b) / b) * 100),
    out = [];
  const mon = (now.getDay() + 6) % 7,
    week = sum(between(mon, 0), "mg"),
    last = sum(between(mon + 7, 7), "mg");
  if (last) out.push(week == last ? "Your caffeine this week matches last week." : `You consumed ${change(week, last)}% ${week > last ? "more" : "less"} caffeine this week than by this day last week.`);
  const spent = {};
  for (const e of S.log) if (e.cost > 0 && !e.pw) spent[e.brand] = (spent[e.brand] || 0) + e.cost;
  const dear = Object.entries(spent).sort((a, b) => b[1] - a[1])[0];
  if (dear) out.push(`You have spent the most on ${esc(dear[0])}.`);
  const hours = (l) => l.reduce((a, e) => a + new Date(e.t).getHours() + new Date(e.t).getMinutes() / 60, 0) / l.length;
  const late = Object.values(group(S.log, (e) => new Date(e.t).getDay()))
    .filter((l) => l.length >= 3)
    .sort((a, b) => hours(b) - hours(a))[0];
  if (late && hours(late) - hours(S.log) >= 1) out.push(`You usually drink caffeine later on ${new Date(late[0].t).toLocaleDateString("en", { weekday: "long" })}s.`);
  // two full 14-day halves, not counting today
  if (S.log.some((e) => dayOf(e) <= back(28))) {
    const a = sum(between(14, 1), "mg"),
      b = sum(between(28, 15), "mg");
    if (b && a != b) out.push(`Your average daily caffeine intake is ${a < b ? "decreasing" : "increasing"}.`);
  }
  return `<div class="card"><b>Smart insights</b>${out.length ? out.map((t) => `<p>${t}</p>`).join("") : "<p><small>Log more drinks to see insights.</small></p>"}</div>`;
}
/* Home stats for this week, this month or everything. Tapping a bar opens that day or month. */
let range = "W";
function setRange(r) {
  range = r;
  view();
}
function recent() {
  const now = new Date(),
    y = now.getFullYear(),
    mo = now.getMonth(),
    mon = (now.getDay() + 6) % 7;
  let keys, labels;
  if (range == "W") {
    keys = [0, 1, 2, 3, 4, 5, 6].map((i) => day(new Date(y, mo, now.getDate() - mon + i)));
    labels = [..."MTWTFSS"];
  } else if (range == "M") {
    keys = Array.from({ length: new Date(y, mo + 1, 0).getDate() }, (_, i) => day(new Date(y, mo, i + 1)));
    labels = keys.map((_, i) => (i % 5 ? "" : i + 1));
  } else {
    const d = Array.from({ length: 12 }, (_, i) => new Date(y, mo - 11 + i, 1));
    keys = d.map((x) => day(x).slice(0, 7));
    labels = d.map((x) => x.toLocaleDateString(locale(), { month: "narrow" }));
  }
  const l = range == "All" ? S.log : S.log.filter((e) => keys.includes(dayOf(e))),
    v = keys.map((k) => sum(S.log.filter((e) => dayOf(e).startsWith(k)), "mg")),
    today = day(now),
    max = Math.max(1, ...v),
    total = sum(l, "mg"),
    cans = sum(l, "cans");
  // days that have passed in the range, so the average is per day
  const first = l.length ? new Date(Math.min(...l.map((e) => e.t))) : now;
  const days = range == "W" ? mon + 1 : range == "M" ? now.getDate() : Math.round((new Date(today) - new Date(day(first))) / 864e5) + 1;
  const avg = total / Math.max(1, days),
    line = range == "All" ? 0 : avg;
  const title = range == "W" ? L("This week", "Săptămâna asta") : range == "M" ? L("This month", "Luna asta") : L("All time", "Total");
  const toggle = ["W", "M", "All"].map((r) => `<button class="${r == range ? "on" : ""}" onclick="setRange('${r}')">${r}</button>`).join("");
  const bars = keys
    .map((k, i) => `<div class="${today.startsWith(k) ? "now" : ""}" onclick="jump('${k}')"><i style="height:${(v[i] / max) * 110}px"></i><em>${labels[i]}</em></div>`)
    .join("");
  const top = Object.values(
    l.filter((e) => !e.pw).reduce((o, e) => {
      const name = e.brand + " " + e.flavour;
      o[name] ??= { name, cans: 0 };
      o[name].cans += e.cans;
      return o;
    }, {}),
  )
    .sort((a, b) => b.cans - a.cans)
    .slice(0, 3);
  return (
    `<div class="card homestats"><div class="shead"><b>${L("Caffeine", "Cofeină")} · ${title}</b><div class="range">${toggle}</div></div>` +
    `<h3>${Math.round(total)} <small>mg</small></h3><small>${fmt(cans)} ${word(cans, "can")} · ${volume(sum(l, "ml"))}</small>` +
    `<div class="chart${range == "M" ? " dense" : ""}">${line ? `<hr style="bottom:${22 + (line / max) * 110}px">` : ""}${bars}</div>` +
    `<div class="r"><span>${L("Daily average", "Medie zilnică")}</span><b>${Math.round(avg)} mg</b></div></div>` +
    ""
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
    .map((e) => {
      const pic = coverOf(e) || (!e.code && shot(e.photo)),
        at = new Date(e.t).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
      return `<div class="item log" onclick="open_(S.log.find(x=>x.t==${e.t}))"><i class="stripe" style="background:hsl(${hue(e.flavour)} 90% 62%)"></i>${pic ? `<img loading="lazy" decoding="async" alt="" src="${esc(pic)}">` : ""}<button class="open"><span>${esc(e.brand)} ${esc(e.flavour)}</span><small>${nice(dayOf(e))}, ${at}${e.ml > 0 ? " · " + Math.round(e.ml) + " ml" : ""}${e.part < 1 ? " · " + e.part * 100 + "%" : ""}${e.tag ? " · " + TAGS[e.tag] : ""}</small></button><span class="end"><b>${Math.round(e.mg)} mg</b><button class="del" onclick="event.stopPropagation();dropLog(${e.t},true)">Delete</button></span></div>`;
    })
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
const link = (label, act, value = "") => `<button class="link" onclick="${act}"><span>${label}</span><small>${value} ›</small></button>`;
const group_ = (name, body) => `<h4>${name}</h4><div class="card list">${body}</div>`;
const openSet = (t) => `setTab='${t}';view();scrollTo(0,0)`;
function settingsView() {
  const general = () =>
    group_("Account", link(L("Account", "Cont"), openSet("Account"))) +
    `<h4>${L("Preferences", "Preferințe")}</h4><div class="card"><label>Language<select onchange="setLanguage(this.value)">${[["","System"],["en","English"],["ro","Română"]].map(([v,n]) => `<option value="${v}" ${(S.lang||"")==v?"selected":""}>${n}</option>`).join("")}</select></label><label>Currency<select onchange="S.cur=this.value;keep()">${["lei", "€", "$", "£", "Ft"].map((c) => `<option ${c == cur() ? "selected" : ""}>${c}</option>`).join("")}</select></label><p><small>This changes the symbol only. Saved prices are not converted.</small></p>${lookSettings("feedback")}${sw("Online barcode lookup", !S.offline, "S.offline=!this.checked;keep()")}<p><small>${L("Only the barcode is sent to Open Food Facts.", "Se trimite doar codul de bare la Open Food Facts.")}</small></p></div>` +
    pushCard() +
    group_("Appearance", link("Theme", openSet("Themes"))) +
    group_("Data", link("Backup and restore", openSet("Backup")) + link("Barcode packs", openSet("Packs"))) +
    group_("About", link("What’s new", openSet("Updates"))) +
    `<p class="foot">Overcharge · v${APP_VERSION}<br>Made with AI by B.C. Daniel</p>`;
  const account = () =>
    accountCard() + (window.App?.hasHealth?.() ? `<div class="card md" id="hc">${healthCard()}</div>` : window.ocWeb ? `<div class="card"><h2>Health Connect</h2><p><small>${L("Health Connect sync only works in the Android app. A browser cannot access it.", "Sincronizarea Health Connect merge doar în aplicația Android. Un browser nu o poate accesa.")}</small></p></div>` : "");
  const backup = () =>
    `<div class="card hero"><small>On this device</small><h1>${S.log.length}</h1><p class="sub">${word(S.log.length, "drink")} saved</p></div><div class="card"><h2>Back up</h2>${autoPanel()}<button class="go wide" onclick="App.export(backupJson())">Export backup (${window.ocWeb ? "JSON" : "ZIP"})</button></div><div class="card"><h2>Restore</h2><button class="wide" onclick="App.restore()">Import</button></div><div class="card"><h2>Spreadsheet</h2><details><summary>${L("Date range", "Interval de date")}</summary>${csvPanel()}</details><button class="wide" onclick="exportCsvRange()">Export CSV</button><p><small>The ${window.ocWeb ? "JSON file" : "ZIP"} is the full backup, photos included. CSV holds the drink history only; leave both dates empty for all of it.</small></p></div>` + row("Drinks and photos stored", storageUsed());
  const packs = () =>
    dbCard() + `<div class="card hero"><small>Barcode packs</small><p class="sub">Share your saved barcodes with friends</p></div><div class="card"><h2>Export pack</h2><button class="go wide" onclick="exportPack()">Export pack</button></div><div class="card"><h2>Import pack</h2><button class="wide" onclick="importPack()">Import pack</button></div>`;
  const themes = () =>
    `<div class="card"><h2>${L("Display", "Afișaj")}</h2>${lookSettings("look")}</div>` + themeList() +
    (window.ocWeb ? "" : `<div class="card"><h2>${L("Widgets", "Widgeturi")}</h2>${lookSettings("widget")}${widgetPreview()}${widgetSettings()}</div>`);
  const pages = { Account: [L("Account", "Cont"), account], Themes: ["Themes", themes], Updates: ["What’s new", updates], Backup: ["Backup and restore", backup], Packs: ["Barcode packs", packs] },
    [title, body] = pages[setTab] || ["Settings", general],
    up = pages[setTab] ? backBtn("Today").replace("go('Today')", openSet("General")) : backBtn("Today");
  return `<div class="sethead">${up}<div><h2>${title}</h2></div></div>` + backupBanner() + body();
}
const healthCard = () => {
  const on = !!App.healthConnected?.();
  return `<h2>Health Connect</h2><button class="wide" ${on ? "disabled" : 'onclick="App.healthConnect()"'}>${on ? "✓ " + L("Connected", "Conectat") : L("Connect Health Connect", "Conectează Health Connect")}</button>`;
};
/* Called by Android on return from the permission screen. */
function healthRefresh() {
  if ($("hc")) $("hc").innerHTML = healthCard();
}
/* Page titles: [title, subtitle, Romanian title, Romanian subtitle]. */
const PAGES = {
  Today: ["Stats", "Your caffeine and cans so far", "Statistici", "Cofeina și dozele de până acum"],
  Records: ["Records", "Personal bests and predictions", "Recorduri", "Recorduri personale și estimări"],
  Wrapped: ["Wrapped", "Monthly and yearly recaps", "Wrapped", "Rezumate lunare și anuale"],
  Collection: ["Collection", "Your logged drinks and flavours", "Colecție", "Băuturile și aromele tale"],
};
const svg = (d) => `<svg class="hi" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
function navBar() {
  const item = (t, label, d) => `<button class="${t == tab ? "on" : ""}" onclick="go('${t}')">${svg(d)}${label}</button>`;
  return (
    item("Today", L("Home", "Acasă"), "M13 2 4 14h6l-1 8 10-13h-7z") +
    item("Records", L("Records", "Recorduri"), "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3") +
    `<button class="scan" aria-label="${L("Add", "Adaugă")}" onpointerdown="hold()" onpointerup="release()" onpointerleave="release()" onpointercancel="release()" oncontextmenu="return false" onclick="if(!held)addMenu();held=false">${svg("M12 5v14M5 12h14")}</button>` +
    item("Wrapped", "Wrapped", "M12 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12M9 14l-2 7 5-3 5 3-2-7") +
    item("Collection", L("Collection", "Colecție"), "M8 3h8l1 3v12l-1 3H8l-1-3V6zM7 6h10M7 18h10")
  );
}
function view() {
  const typed = ["oce", "ocp", "ocs"].map((id) => [id, $(id)?.value]); // a redraw must not clear half-typed sign-in fields
  const screen = form ? "form" : tab,
    TABS = ["Today", "Calendar", "Records", "Wrapped", "Collection"],
    moved = screen != shown,
    dir = TABS.indexOf(screen) < TABS.indexOf(shown) ? "rev" : "fwd";
  shown = screen;
  queueMicrotask(() => form && !$("bk") && $("m").insertAdjacentHTML("afterbegin", `<div id="bk">${backBtn("Today").replace(/onclick="[^"]*"/, 'onclick="back()"')}</div>`));
  document.body.dataset.tab = tab;
  if (tab != "Today") window.repeatSeen = true; // shown only until you first leave Home
  $("n").style.display = form ? "none" : ""; // no tabs while adding
  const today = S.log.filter((e) => dayOf(e) == day(Date.now()));
  applyTheme();
  document.body.classList?.toggle("still", !!S.still);
  document.body.classList?.toggle("sub", tab == "Settings" || tab == "Themes" || tab == "Badges" || tab == "Calendar");
  let h = "";
  if (form) h = form.list ? pwView() : edit();
  else if (tab == "Today") {
    const [run, max] = streaks();
    const mg = Math.round(sum(today, "mg"));
    const cans = sum(today, "cans");
    h =
      `<div class="card hero"><small>Caffeine today</small><div><h1><span>${mg}</span><i>mg</i></h1><p><b>${fmt(cans)}</b> ${word(cans, "can")}<br><b>${volume(sum(today, "ml"))}</b></p></div></div>${recent()}` +
      repeatCard() +
      `<div class="card trio"><div><b>${run}</b><small>day streak · best ${max}</small></div><div><b>${daysOff()}</b><small>${word(daysOff(), "day")} off this month</small></div><div><b>${money(sum(today, "cost"))}</b><small>spent today</small></div></div>` +
      `<h2>Today’s log</h2>${items(today) || "<p>Nothing yet today. Tap Add can to start.</p>"}`;
  } else if (tab == "Badges") h = badgeView();
  else if (tab == "Settings" || tab == "Themes") h = settingsView();
  else if (tab == "Calendar") {
    const d = P,
      m = day(d).slice(0, 8),
      g = group(S.log, (e) => dayOf(e)),
      n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
      max = Math.max(1, ...Object.values(g).map((l) => sum(l, "mg")));
    h =
      `<div class="sethead">${backBtn("Today")}<div><h2>${L("Calendar", "Calendar")}</h2><p>${L("Every day you logged", "Fiecare zi înregistrată")}</p></div></div>` +
      `<input style="width:100%" placeholder="Search brand or flavour" value="${esc(query)}" oninput="find(this.value)"><div id="found">${found()}</div>` +
      picker() +
      (() => {
        const l = S.log.filter((e) => dayOf(e).startsWith(m));
        return `<div class="tiles">${[
          [word(sum(l, "cans"), "can"), fmt(sum(l, "cans"))],
          ["mg caffeine", Math.round(sum(l, "mg"))],
          ["spent", money(sum(l, "cost"))],
        ]
          .map(([n, v]) => `<div class="card"><b>${v}</b>${n}</div>`)
          .join("")}</div>`;
      })() +
      `<div class="heat dow">${["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((x) => `<em>${x}</em>`).join("")}</div><div class="heat">` +
      '<i style="background:none"></i>'.repeat((new Date(d.getFullYear(), d.getMonth(), 1).getDay() + 6) % 7);
    for (let i = 1; i <= n; i++) {
      const k = m + String(i).padStart(2, "0");
      h += `<i class="${k == sel ? "sel" : ""} ${k == day(Date.now()) ? "today" : k > day(Date.now()) ? "future" : g[k] ? "logged" : "blank"}" onclick="dayInfo('${k}')"><b style="opacity:${sum(g[k] || [], "mg") / max}"></b><span>${i}</span></i>`;
    }
    const dl = S.log.filter((e) => dayOf(e) == sel);
    h +=
      "</div>" +
      (sel.startsWith(m)
        ? `<h2>${nice(sel)}</h2>` + (dl.length ? stats(dl) + items(dl) : "<p>Nothing logged this day. Tap another day.</p>")
        : "<p>Tap a day to see its history.</p>");
  } else if (tab == "Records") {
    const p = predict(),
      gate = p.match(/\((\d+) so far/),
      v = valueFinds().low;
    h = `<div class="card"><h2>Prediction for this year</h2>${gate ? earlyGuess() + `<div class="bar"><i style="width:${(gate[1] / 14) * 100}%"></i></div>` : ""}${gate ? `<p><small>${p}</small></p>` : `<h3>${p}</h3><p><small>${L("Estimated total by 31 December", "Total estimat până la 31 decembrie")}</small></p>`}` + (v ? row("Best value", money(v.v * 100) + " per 100 mg") + row("Drink", esc(v.e.brand + " " + v.e.flavour)) : "") + "</div>" + insights();
    for (const [n, len] of [["Daily", 10], ["Monthly", 7], ["Yearly", 4]]) {
      h += `<div class="card board ${n.toLowerCase()}"><h3>${n} high scores</h3>`;
      for (const [name, k] of [["Cans", "cans"], ["Quantity", "ml"], ["Caffeine", "mg"]]) {
        const [when, x] = best(len, k),
          text = k == "cans" ? plural(x, "can") : k == "ml" ? volume(x) : Math.round(x) + " mg";
        h += when ? `<div onclick="jump('${when}')">${row(name, text + " · " + nice(when) + " ›")}</div>` : row(name, "none yet");
      }
      h += "</div>";
    }
  } else if (tab == "Wrapped") h = wrapped();
  else {
    const byFlavour = group(drinks(), fkey),
      all = [...Object.values(byFlavour).map((l) => l.at(-1)), ...Object.values(group(dbCans(), fkey)).map((l) => l.at(-1)).filter((d) => !byFlavour[fkey(d)])],
      names = new Map(all.map((e) => [brandName(e).toUpperCase(), brandName(e)])),
      brands = [...names.keys()].sort();
    if (!brands.includes(brandF)) brandF = "All";
    const c = all.filter((e) => (brandF == "All" || brandName(e).toUpperCase() == brandF));
    if (byRate) c.sort((a, b) => rateOf(b) - rateOf(a));
    h =
      colTab == "try" ? colTabs(c.length) + wishList() : `<h2 class="count"><b>${c.length}</b> ${word(c.length, "unique flavour")} collected</h2><button class="wide" onclick="dbAdd()">${L("Add to collection", "Adaugă în colecție")}</button><input style="width:100%" placeholder="Search collection" value="${esc(colQuery)}" oninput="sift(this.value)">${colTabs(c.length)}${filterBar(brands, names)}<div class="grid">` +
      c.map((e) => (byFlavour[fkey(e)] ? card(byFlavour[fkey(e)]) : savedCard(e))).join("") +
      `<button class="nextcan" onclick="dbAdd()"><i>+</i>${L("Next flavour?", "Următoarea aromă?")}</button></div>`;
  }
  if (!form && !S.log.length && (tab == "Today" || tab == "Records" || (tab == "Collection" && !dbCans().length))) h = empty() + (tab == "Collection" ? `<button class="wide" onclick="dbAdd()">${L("Add to collection", "Adaugă în colecție")}</button>` : "");
  $("m").innerHTML = h;
  if (!form && tab == "Collection" && colTab == "got") sift(colQuery); // a redraw must not drop the search
  if (!form && (tab == "Settings" || tab == "Themes")) segments();
  pushLook();
  checkBadges();
  saveScreen();
  $("a").innerHTML = "";
  $("n").innerHTML = navBar();
  if (!form && PAGES[tab]) {
    const [title, text, titleRo, textRo] = PAGES[tab];
    $("m").insertAdjacentHTML("afterbegin", `<div class="page"><h2>${L(title, titleRo)}</h2><p>${L(text, textRo)}</p></div>`);
  }
  $("m").className = "";
  if (moved) {
    void $("m").offsetWidth;
    $("m").className = dir;
  }
  $("m")
    .querySelectorAll(".heat>i")
    .forEach((e, i) => e.style.setProperty("--d", i));
  if (screen == "Today") countUp(Math.round(sum(today, "mg")), moved);
  for (const [id, v] of typed) if (v && $(id)) $(id).value = v;
}
function countUp(to, moved) {
  const el = $("m").querySelector(".hero h1 span"),
    from = moved ? 0 : mgShown,
    t0 = performance.now();
  mgShown = to;
  if (!el || from == to || S.still || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const step = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / 600));
    el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  step(t0);
}
/* Web keeps photos in IndexedDB; Android paths pass through unchanged. */
const shot = (s) => (window.ocPhoto ? ocPhoto(s) : s) || "";
const APP_VERSION = "5.9";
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
  window.stopFriends?.();
  yes = null;
  $("sheet").innerHTML = "";
}
function ask(m, fn, label = "Yes") {
  sheet(
    `<h2>${esc(m)}</h2><div class="two"><button onclick="shut()">Cancel</button><button class="${/remove|delete|scoate/i.test(label) ? "danger" : "go"}" onclick="okay()">${label}</button></div>`,
  );
  yes = fn;
}
function okay() {
  const f = yes;
  shut();
  f && f();
}
/* The Health Connect question, drawn in the app's theme. Android supplies the words. */
function healthAsk(id, name, mg, title, yesText, noText) {
  $("health")?.remove();
  const d = document.createElement("dialog");
  d.id = "health";
  d.innerHTML = `<small>${esc(title)}</small><p>${esc(name)}</p><b>${esc(mg)}<i>mg</i></b><div><button>${esc(noText)}</button><button class="go">${esc(yesText)}</button></div>`;
  d.querySelectorAll("button").forEach((b, i) => (b.onclick = () => {
    d.remove();
    App.healthAnswer(id, i == 1);
  }));
  d.addEventListener("cancel", () => d.remove()); // left unanswered, so it is asked again later
  document.body.appendChild(d);
  d.showModal();
  document.activeElement?.blur(); // no focus ring on "No"
}
/* A short list of choices in the middle of the screen, above any open sheet. */
function pick(title, choices) {
  $("choose")?.remove();
  const d = document.createElement("dialog");
  d.id = "choose";
  d.innerHTML = `<small>${title}</small>` + choices.map(([html]) => `<button>${html}</button>`).join("");
  d.querySelectorAll("button").forEach((b, i) => (b.onclick = () => {
    d.remove();
    choices[i][1]();
  }));
  d.addEventListener("cancel", () => d.remove());
  document.body.appendChild(d);
  d.showModal();
  document.activeElement?.blur();
}
function repeatCard() {
  const l = [...S.log].reverse().find((e) => !e.pw);
  if (l && !window.repeatTimer) window.repeatTimer = setTimeout(() => {
    window.repeatGone = true;
    document.querySelector(".repeat")?.remove();
  }, 5000);
  return l && !window.repeatGone ? `<button class="repeat" onclick="quickAdd()"><span><small>${L("Repeat last", "Repetă ultima")}</small><b>${esc(l.brand)} ${esc(l.flavour)}</b></span><mark style="white-space:nowrap;flex:none">+ 1</mark></button>` : "";
}
const opt = (act, title, sub, cls = "") => `<button class="opt ${cls}" onclick="${act}"><span><b>${title}</b><small>${sub}</small></span>›</button>`;
function addMenu() {
  sheet(
    openCans().slice(-3).reverse().map((e) => `<button onclick="finishCan(${e.t})">Finish can: ${esc(e.brand)} ${esc(e.flavour)} (${Math.round(leftOf(e) * 100)}%)</button>`).join("") +
      quickRows() +
      `<div class="shead"><h2>Add can</h2><button aria-label="Close" onclick="shut()">✕</button></div>` +
      opt("shut();App.scan('can')", L("Scan", "Scanează"), L("Barcode or label", "Cod de bare sau etichetă"), "go") +
      (window.ocWeb ? opt("snapLabel()", L("Read label", "Citește eticheta"), L("Take a photo", "Fă o poză")) : "") +
      opt("shut();App.gallery()", L("Pick from gallery", "Alege din galerie"), L("Use a saved photo", "Folosește o poză salvată")) +
      opt("shut();pwList()", "Pre-workout", L("Scoops and caffeine", "Măsuri și cofeină")) +
      opt("shut();open_({})", L("Type it in", "Scrie manual"), L("Enter the details yourself", "Introdu detaliile")),
  );
}
let byRate = false,
  query = "";
const ICON = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`,
  FLAME = ICON("M12 2c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 3-6 0 2 1 3 2 3 2-3 0-6 2-10z"),
  MOON = ICON("M14 2a10 10 0 1 0 8 14A8 8 0 0 1 14 2z");
const empty = () =>
  `<div class="card" style="text-align:center;padding:28px"><h2 style="border:0">${L("Scan your first can", "Scanează prima doză")}</h2><button class="go wide" onclick="App.scan('can')">${L("Scan", "Scanează")}</button><button class="wide" onclick="open_({})">${L("Type it in", "Scrie manual")}</button></div>`;
/* Product photos for scanned cans, from Open Food Facts. Each barcode is asked once and remembered. */
const PIC_HOST = "https://images.openfoodfacts.org/",
  picAsked = new Set();
let netPics;
function netCover(code) {
  code = String(code || "");
  if (S.offline || !/^\d{8,14}$/.test(code)) return "";
  try {
    netPics ??= JSON.parse(localStorage.ocPics || "{}");
  } catch (e) {
    netPics = {};
  }
  if (netPics[code] !== undefined) return netPics[code].startsWith(PIC_HOST) ? netPics[code] : "";
  if (!picAsked.has(code)) {
    picAsked.add(code);
    fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=image_front_url`)
      .then((r) => (r.ok ? r.json() : r.status == 404 ? {} : null))
      .then((j) => {
        if (!j) return; // busy or down: try again next launch
        netPics[code] = String(j.product?.image_front_url || "");
        try {
          localStorage.ocPics = JSON.stringify(netPics);
        } catch (e) {}
        if (netPics[code] && tab == "Collection" && !form && !$("sheet").innerHTML) view();
      })
      .catch(() => picAsked.delete(code));
  }
  return "";
}
/* The drawn can stands in if a product photo cannot be loaded, for example offline. */
const artUrl = (e) => "data:image/svg+xml," + encodeURIComponent(canArt(e).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '));
const stars = (v) => `<span class="stars" role="img" aria-label="${v / 2} / 5"><i style="width:${v * 10}%">★★★★★</i>★★★★★</span>`;
/* Five buttons. Tap a star for a full one, again for a half, a third time to clear. */
const starRow = (e) => {
  const v = rateOf(e);
  return `<div class="rate" onclick="event.stopPropagation()" data-n="${esc(nameOf(e))}" data-k="${esc(fkey(e))}"><span>${L("Rate", "Notează")}</span><div>${[1, 2, 3, 4, 5].map((n) => `<button class="${v >= n * 2 ? "full" : v == n * 2 - 1 ? "half" : ""}" aria-label="${n} / 5" onclick="setRate(this,${n})">★</button>`).join("")}</div></div>`;
};
/* Only the card's own stars are updated, so it stays flipped. */
function setRate(button, n) {
  const box = button.closest(".rate"),
    e = [...drinks(), ...dbCans()].reverse().find((x) => fkey(x) == box.dataset.k);
  if (!e) return;
  const was = rateOf(e),
    v = was == n * 2 ? n * 2 - 1 : was == n * 2 - 1 ? 0 : n * 2;
  for (const name of spellings(e)) delete S.rate[name];
  if (v) S.rate[box.dataset.n] = v;
  keep();
  box.querySelectorAll("button").forEach((b, i) => (b.className = v >= (i + 1) * 2 ? "full" : v == i * 2 + 1 ? "half" : ""));
  button.closest(".fc").querySelector(".rt").innerHTML = stars(v);
}
function card(l) {
  const e = l.at(-1),
    priced = l.filter((x) => x.price > 0),
    k = shortName(l.concat(dbCans().filter((d) => fkey(d) == fkey(e)))),
    q = spellings(e).join(" ").toLowerCase(),
    cover = l.map(coverOf).find(Boolean) || "",
    pic = cover || shot([...l].reverse().find((x) => !x.code && shot(x.photo))?.photo) || dbCans().find((d) => fkey(d) == fkey(e))?.pic,
    web = pic ? "" : netCover([...l].reverse().find((x) => x.code)?.code),
    old = priced.slice(0, -1),
    last = priced.at(-1),
    usual = old.length ? sum(old, "price") / old.length : 0,
    diff = usual ? last.price - usual : 0;
  return (
    `<div class="fc" data-q="${esc(q)}" style="--hue:hsl(${canHue(e)} 85% 55%)" onclick="this.classList.toggle('on')"><div><div class="face">${pic ? `<img loading="lazy" decoding="async" alt="" onload="tint(this)" src="${esc(pic)}">` : web ? `<img loading="lazy" alt="" style="object-fit:contain;background:var(--card)" src="${esc(web)}" data-alt="${esc(artUrl(e))}" onerror="this.onerror=null;this.style.background='none';this.src=this.dataset.alt">` : canArt(e)}<div class="cap"><b>${esc(k)}</b><br><small>${plural(sum(l, "cans"), "can")} · <span class="rt">${stars(rateOf(e))}</span></small></div></div><div class="face back">` +
    row("Cans", fmt(sum(l, "cans"))) +
    row("Per can", `${fmt(e.per)} mg · ${e.each} ml${zeroOf(e) ? " · zero sugar" : ""}`) +
    row("Last had", nice(dayOf(l.at(-1)))) +
    row("Price", last ? money(last.price) : "none") +
    row("Trend", Math.abs(diff) < 0.01 ? "steady" : money(Math.abs(diff)) + (diff > 0 ? " dearer" : " cheaper")) +
    `${starRow(e)}<button onclick="event.stopPropagation();renameCan(${e.t})">Rename / merge</button><button data-k="${esc(fkey(e))}" onclick="event.stopPropagation();pickCover(this.dataset.k)">Set cover</button>${cover ? `<button data-k="${esc(fkey(e))}" onclick="event.stopPropagation();removeCover(this.dataset.k)">Remove cover</button>` : ""}</div></div></div>`
  );
}
/* Cans saved to the database only also belong to the collection, with no drink logged. */
const dbCans = () => Object.entries(S.customBarcodes || {}).filter(([, d]) => String(d.pic || "").startsWith("data:image/")).map(([k, d]) => ({ ...d, code: bare(k), slot: k }));
/* The card's line takes the can's colour: from the photo, then the scan's colour count, then the brand. */
const BRAND_HUE = { hell: 355, redbull: 220, monster: 100, burn: 20, rockstar: 48, kongstrong: 30 };
function canHue(e) {
  const h = Object.values(S.customBarcodes || {}).find((d) => d.h && fkey(d) == fkey(e))?.h || [...(S.seen[key(e)] || [])].reverse().map((r) => S.seenMeta?.[r]?.h).find(Boolean);
  if (h) {
    const bins = unhist(h).slice(0, 16),
      top = Math.max(...bins);
    if (top > 0.08) return Math.round((bins.indexOf(top) + 0.5) * 22.5);
  }
  return BRAND_HUE[norm(e.brand)] ?? hue(e.flavour);
}
/* The can's own colour, read only from the pixels canMask keeps. */
function tint(img) {
  const paint = (source) => {
    const w = 64,
      h = 96,
      c = document.createElement("canvas"),
      g = c.getContext("2d");
    c.width = w;
    c.height = h;
    g.drawImage(source, 0, 0, w, h);
    const colour = canColour(g.getImageData(0, 0, w, h).data, w, h);
    if (colour) img.closest(".fc")?.style.setProperty("--hue", colour);
  };
  try {
    /* Android cannot read a file photo back from the page, so the app hands over a small copy. */
    if (img.src.startsWith("file:") && window.App?.thumb) {
      const copy = new Image();
      copy.onload = () => paint(copy);
      copy.src = App.thumb(img.src);
    } else paint(img);
  } catch (e) {
    /* The colour already set stays. */
  }
}
function editSaved(code) {
  const d = S.customBarcodes?.[code];
  if (!d) return;
  const field = (id, label, v, mode = "text") => `<label>${label}<input id="${id}" inputmode="${mode}" value="${esc(v)}"></label>`;
  sheet(
    field("eb", L("Brand", "Marcă"), d.brand) + field("ef", L("Flavour", "Aromă"), d.flavour) + field("ee", "ml", d.each, "numeric") + field("ep", L("mg caffeine per can", "mg cofeină pe doză"), d.per, "numeric") +
      `<button class="go" data-c="${esc(code)}" onclick="saveEdit(this.dataset.c)">${L("Save", "Salvează")}</button><button onclick="shut()">${L("Cancel", "Anulează")}</button>`,
  );
}
function saveEdit(code) {
  const d = S.customBarcodes?.[code],
    to = cleanCode({ code, brand: tidy(val("eb")), flavour: tidy(val("ef")), each: num("ee"), per: num("ep"), zero: d?.zero })?.[1];
  if (!d || !to) return note(L("Add the brand and a size from 50 to 1000 ml.", "Adaugă marca și o mărime între 50 și 1000 ml."));
  const was = d.brand + " " + d.flavour,
    now = to.brand + " " + to.flavour,
    a = fkey(d),
    b = fkey(to);
  if (was != now && S.rate[was]) {
    S.rate[now] ||= S.rate[was];
    delete S.rate[was];
  }
  const cover = coverOf(d);
  if (a != b && cover) {
    S.cover[b] ||= cover;
    delete S.cover[a];
    delete S.cover[oldKey(d)];
  }
  Object.assign(d, to);
  if (S.codes?.[code]) Object.assign(S.codes[code], to);
  keep();
  shut();
  view();
}
function savedCard(e) {
  const k = e.brand + " " + e.flavour;
  return (
    `<div class="fc" data-q="${esc(k.toLowerCase())}" style="--hue:hsl(${canHue(e)} 85% 55%)" onclick="this.classList.toggle('on')"><div><div class="face"><img loading="lazy" decoding="async" alt="" onload="tint(this)" src="${esc(coverOf(e) || e.pic)}"><div class="cap"><b>${esc(k)}</b><br><small>${L("Not had yet", "Încă nebăută")} · <span class="rt">${stars(rateOf(e))}</span></small></div></div><div class="face back">` +
    row("Per can", `${fmt(e.per)} mg · ${e.each} ml${zeroOf(e) ? " · zero sugar" : ""}`) +
    `${starRow(e)}<button data-c="${esc(e.slot)}" onclick="event.stopPropagation();editSaved(this.dataset.c)">${L("Edit", "Editează")}</button><button data-c="${esc(e.slot)}" onclick="event.stopPropagation();dbDel(this.dataset.c)">${L("Delete", "Șterge")}</button></div></div></div>`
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
  if ($("health") || $("choose")) {
    ($("choose") || $("health")).remove();
    return true;
  }
  if ($("sheet").innerHTML) {
    shut();
    return true;
  }
  if (!form && tab == "Settings" && setTab != "General") {
    setTab = "General";
    view();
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
  const l = [...S.log].reverse().find((e) => !e.pw),
    same = (d) => l && fkey(d) == fkey(l) && d.each == l.each;
  menu = [...(l ? [template(l)] : []), ...top3().filter((d) => !same(d))];
  return "";
}
const canArt = (e) =>
  `<svg viewBox="0 0 100 150" aria-hidden="true" style="display:block;width:100%;height:100%;color:hsl(${hue(e.flavour)} 80% 52%)"><rect x="28" y="12" width="44" height="8" rx="3" fill="#bbb"/><rect x="22" y="18" width="56" height="114" rx="12" fill="currentColor"/><rect x="28" y="24" width="7" height="102" rx="3" fill="#fff" opacity=".3"/><path d="M55 40 40 76h11l-6 30 18-40H52z" fill="#fff"/></svg>`;
/* Sort and brand lists slide down under their buttons. No redraw, so the search text stays. */
function filterBar(brands, names) {
  const item = (on, action, text) => `<button class="${on ? "go" : ""}" onclick="${action}">${text}</button>`,
    head = (id, on, text) => `<button class="${on ? "go" : ""}" data-drop="${id}" aria-expanded="false" onclick="drop('${id}')">${text} ▾</button>`;
  return (
    `<div class="brandrow">${head("sort", false, byRate ? L("Sorted by rating", "Sortat după notă") : L("Sorted by", "Sortat după"))}` +
    item(brandF == "All", "brandF='All';view()", L("All", "Toate")) +
    head("brand", brandF != "All", brandF == "All" ? L("Brand", "Marcă") : esc(names.get(brandF) || brandF)) +
    `</div><div class="dropwrap"><div class="drop" id="drop-sort" hidden>${item(!byRate, "byRate=false;view()", L("Date added", "Data adăugării"))}${item(byRate, "byRate=true;view()", L("Rating", "Notă"))}</div>` +
    `<div class="drop" id="drop-brand" hidden>${brands.map((b) => `<button class="${b == brandF ? "go" : ""}" data-b="${esc(b)}" onclick="brandF=this.dataset.b;view()">${esc(names.get(b) || b)}</button>`).join("")}</div></div>`
  );
}
function drop(id) {
  for (const name of ["sort", "brand"]) {
    const list = $("drop-" + name),
      open = name == id && list.hidden;
    list.hidden = !open;
    document.querySelector(`[data-drop="${name}"]`).setAttribute("aria-expanded", open);
  }
}
let colQuery = "";
function sift(v) {
  colQuery = v;
  const q = v.trim().toLowerCase();
  document.querySelectorAll(".fc").forEach((c) => (c.hidden = !c.dataset.q.includes(q)));
}
let colTab = "got";
const colTabs = (n) => `<div class="two">${[["got", `${L("Collected", "Colecție")} (${n})`], ["try", `${L("To try", "De încercat")} (${(S.wish || []).length})`]].map(([k, t]) => `<button class="${colTab == k ? "go" : ""}" onclick="colTab='${k}';view()">${t}</button>`).join("")}</div>`;
const wishName = (w) => (typeof w == "string" ? w : w.name);
const wishList = () =>
  friendPicks() +
  `<div class="card"><h2>+ ${L("Add flavour", "Adaugă aromă")}</h2><input id="wish" placeholder="${L("Name", "Nume")}"><input id="wishNote" placeholder="${L("Brand, store or price (optional)", "Marcă, magazin sau preț (opțional)")}"><button class="go" onclick="addWish()">${L("Add", "Adaugă")}</button></div>` +
  ((S.wish || []).map((w, i) => `<div class="item"><svg width="18" height="30" viewBox="0 0 18 30" aria-hidden="true"><rect x="1" y="1" width="16" height="28" rx="4" fill="hsl(${[...wishName(w)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)} 70% 50%)"/></svg><span style="flex:1">${esc(wishName(w))}${w.note ? `<br><small>${esc(w.note)}</small>` : ""}</span><button onclick="gotWish(${i})">${L("Got it", "L-am luat")}</button><button onclick="S.wish.splice(${i},1);keep();view()">${L("Delete", "Șterge")}</button></div>`).join("") ||
    `<p>${L("Nothing to try yet. Add the next can you spot.", "Nimic de încercat încă. Adaugă următoarea doză pe care o vezi.")}</p><button class="wide" onclick="$('wish').focus()">${L("Add a can", "Adaugă o doză")}</button>`);
function addWish() {
  const w = val("wish"),
    n = val("wishNote");
  if (!w) return;
  (S.wish ??= []).push(n ? { name: w, note: n } : w);
  keep();
  view();
}
function gotWish(i) {
  const w = S.wish[i];
  open_({ flavour: wishName(w) });
  ask(L("Remove it from To try?", "O scoți din De încercat?"), () => {
    S.wish = S.wish.filter((x) => x !== w);
    keep();
  }, L("Remove", "Scoate"));
}
/* Cover photos: chosen by hand, cropped to the card, kept apart from scan photos. */
const coverOf = (e) => (!e.pw && (S.cover?.[fkey(e)] || S.cover?.[oldKey(e)])) || "";
function removeCover(k) {
  for (const e of [...drinks(), ...dbCans()]) if (fkey(e) == k) delete S.cover[oldKey(e)];
  delete S.cover[k];
  keep();
  view();
}
let crop;
function pickCover(k) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = () => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => editCover(k, img);
      img.onerror = () => note("That picture could not be opened.");
      img.src = reader.result;
    };
    if (input.files[0]) reader.readAsDataURL(input.files[0]);
  };
  input.click();
}
function editCover(k, img) {
  crop = { k, img, rot: 0, zoom: 1, x: 0, y: 0 };
  sheet(
    `<p>Drag to move, slide to zoom.</p><canvas id="crop" width="300" height="400" style="display:block;width:100%;max-width:270px;margin:auto;touch-action:none"></canvas><input type="range" aria-label="Zoom" min="1" max="4" step="0.01" value="1" style="width:100%" oninput="crop.zoom=+this.value;drawCover()"><button onclick="crop.rot=(crop.rot+1)%4;crop.x=crop.y=0;drawCover()">Rotate</button><button class="go" onclick="saveCover()">Save cover</button><button onclick="shut()">Cancel</button>`,
  );
  const el = $("crop");
  let last;
  el.onpointerdown = (ev) => {
    last = ev;
    el.setPointerCapture(ev.pointerId);
  };
  el.onpointerup = el.onpointercancel = () => (last = null);
  el.onpointermove = (ev) => {
    if (!last) return;
    const k = 300 / el.clientWidth;
    crop.x += (ev.clientX - last.clientX) * k;
    crop.y += (ev.clientY - last.clientY) * k;
    last = ev;
    drawCover();
  };
  drawCover();
}
function drawCover() {
  const g = $("crop").getContext("2d"),
    { img, rot, zoom } = crop,
    w = rot % 2 ? img.height : img.width,
    h = rot % 2 ? img.width : img.height,
    s = Math.max(300 / w, 400 / h) * zoom,
    limit = (v, max) => Math.max(-max, Math.min(max, v));
  crop.x = limit(crop.x, (w * s - 300) / 2);
  crop.y = limit(crop.y, (h * s - 400) / 2);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, 300, 400);
  g.translate(150 + crop.x, 200 + crop.y);
  g.rotate((rot * Math.PI) / 2);
  g.scale(s, s);
  g.drawImage(img, -img.width / 2, -img.height / 2);
}
function saveCover() {
  (S.cover ??= {})[crop.k] = $("crop").toDataURL("image/jpeg", 0.82);
  keep();
  shut();
  view();
}
