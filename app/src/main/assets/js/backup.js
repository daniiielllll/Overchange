/* Checks a whole backup in memory. Throws unless every part the app reads has the right type. */
function checkBackup(text) {
  const x = JSON.parse(String(text).replace(/^\uFEFF/, ""));
  const obj = (v) => !!v && typeof v == "object" && !Array.isArray(v);
  const num = (v) => typeof v == "number" && Number.isFinite(v);
  const need = (ok) => {
    if (!ok) throw new Error("not a backup");
  };
  need(obj(x) && Array.isArray(x.log) && x.log.length);
  for (const e of x.log) {
    need(obj(e) && typeof e.brand == "string" && e.t > 0 && !isNaN(new Date(+e.t)));
    need(["mg", "ml", "cans", "cost"].every((k) => num(e[k]) && e[k] >= 0));
    need(["flavour", "photo", "img", "id"].every((k) => e[k] == null || typeof e[k] == "string"));
  }
  // missing or wrong-shaped extras are dropped, as before
  for (const k of ["seen", "seenMeta", "rate", "codes", "badges", "cover", "customBarcodes", "me", "custom"]) if (!obj(x[k])) delete x[k];
  for (const k of ["pre", "tombstones", "pins", "friends", "wish"]) if (!Array.isArray(x[k])) delete x[k];
  for (const k in x.seen) if (!Array.isArray(x.seen[k])) delete x.seen[k];
  for (const k of ["codes", "customBarcodes", "seenMeta"]) for (const n in x[k]) if (!obj(x[k][n])) delete x[k][n];
  for (const k of ["pre", "tombstones", "friends"]) if (x[k]) x[k] = x[k].filter(obj);
  if (x.wish) x.wish = x.wish.filter((w) => typeof w == "string" || (obj(w) && typeof w.name == "string"));
  const flavours = new Set(x.log.map((e) => (e.brand + "|" + (e.flavour || "")).trim().toLowerCase()));
  return { x, entries: x.log.length, flavours: flavours.size };
}
/* Swaps the history. If it cannot be saved, the old one stays. */
function applyBackup(x) {
  const old = S;
  try {
    lastLow = null;
    x.seen ??= {};
    x.rate ??= {};
    x.codes ??= {};
    x.pre ??= [];
    const times = new Set();
    x.log.forEach((e) => {
      e.t = +e.t;
      while (times.has(e.t)) e.t++; // the database keys drinks by time
      times.add(e.t);
      e.flavour = String(e.flavour || "");
    });
    S = x;
    normalize();
    needMark = true;
    replacing = true;
    if (!keep()) throw new Error("save failed");
    go("Today");
    return true;
  } catch (e) {
    S = old;
    replacing = needMark = false;
    note("Could not restore. Your history was not changed.");
    return false;
  }
}
/* prepare: optional web step that stores photos after the user confirms. */
function restore(d, prepare, warning = "") {
  let b;
  try {
    b = checkBackup(d);
  } catch (e) {
    return note("That file is not an Overcharge, Voltlog or Energy Max backup.");
  }
  const n = (c, one, many) => c + " " + (c == 1 ? one : many);
  ask(
    `Found ${n(b.entries, "entry", "entries")}, ${n(b.flavours, "flavour", "flavours")} — replace current ${S.log.length}?${warning && " " + warning}`,
    () => (prepare ? prepare(b.x) : applyBackup(b.x)),
    "Replace",
  );
}
const backupJson = () => JSON.stringify({ ...S, friends: (S.friends || []).filter((f) => !String(f.friendId).startsWith(CLOUD_PRE)) });
const COLS = [
  "time",
  "type",
  "brand",
  "flavour",
  "cans",
  "portion_pct",
  "ml_per_can",
  "mg_per_can",
  "price",
  "zero_sugar",
  "scoop_g",
  "grams_used",
  "total_ml",
  "total_mg",
  "total_cost",
  "occasion",
  "day",
  "id",
];
const cell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",;\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const inRange = (from, to) => S.log.filter((e) => (!from || dayOf(e) >= from) && (!to || dayOf(e) <= to));
function toCsv(from = "", to = "") {
  return [
    COLS.join(","),
    ...inRange(from, to).map((e) => {
      const z = zeroOf(e);
      return [
        new Date(e.t).toISOString(),
        isCustom(e) ? "custom" : e.pw ? "pre-workout" : "drink",
        e.brand,
        e.flavour,
        e.pw ? e.scoops : (e.count ?? e.cans),
        (e.part ?? 1) * 100,
        e.each,
        e.per,
        e.price,
        z == null ? "" : z ? "yes" : "no",
        e.g,
        e.grams,
        e.ml,
        e.mg,
        e.cost,
        e.tag || "",
        dayOf(e),
        e.id,
      ]
        .map(cell)
        .join(",");
    }),
  ].join("\r\n");
}
function parseCsv(text) {
  text = String(text).replace(/^\uFEFF/, "");
  const head = text.split(/\r?\n/)[0],
    sep = head.split(";").length > head.split(",").length ? ";" : ",";
  const rows = [];
  let r = [],
    f = "",
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c == '"') {
        if (text[i + 1] == '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c == '"' && !f) q = true;
    else if (c == sep) {
      r.push(f);
      f = "";
    } else if (c == "\n") {
      r.push(f);
      rows.push(r);
      r = [];
      f = "";
    } else if (c != "\r") f += c;
  }
  if (f || r.length) {
    r.push(f);
    rows.push(r);
  }
  return rows;
}
/* CSV date range; empty means no limit. */
let csvFrom = "",
  csvTo = "";
const csvPanel = () =>
  `<label>CSV from<input type="date" value="${esc(csvFrom)}" onchange="csvFrom=this.value"></label><label>CSV to<input type="date" value="${esc(csvTo)}" onchange="csvTo=this.value"></label>`;
function exportCsvRange() {
  if (csvFrom && csvTo && csvFrom > csvTo) return note("The start date is after the end date.");
  if (!inRange(csvFrom, csvTo).length) return note("No drinks in those dates.");
  App.exportCsv(toCsv(csvFrom, csvTo));
}
/* brandKey is part of the match so two brands with the same flavour name stay apart. */
const sigOf = (e) => {
  const k = keysOf(e.brand, e.flavour);
  return [k.brandKey, k.flavourKey, Math.round((e.part ?? 1) * 100), e.entryType == "custom_pour" ? "custom_pour" : e.pw ? "preworkout" : "can"].join("|");
};
/* Dry run: decides what CSV rows would add. Nothing is changed. */
function planMerge(rows) {
  const byId = new Map(S.log.map((e) => [e.id, e])),
    gone = new Set((S.tombstones || []).map((e) => e.id)),
    free = new Set(S.log),
    ids = new Set(),
    rest = [];
  let skipped = 0,
    deleted = 0;
  // 1. same id
  for (const e of rows) {
    if (e.id) {
      const repeat = ids.has(e.id);
      ids.add(e.id);
      if (repeat || byId.has(e.id) || gone.has(e.id)) {
        free.delete(byId.get(e.id));
        if (!repeat && gone.has(e.id)) deleted++;
        skipped++;
        continue;
      }
    }
    rest.push(e);
  }
  // 2. same drink within a minute: closest first, and each saved drink absorbs only one row
  const near = group([...free], sigOf),
    pairs = [],
    matched = new Set();
  for (const e of rest)
    for (const o of near[sigOf(e)] || []) if (Math.abs(o.t - e.t) <= 60000) pairs.push([Math.abs(o.t - e.t), e, o]);
  for (const [, e, o] of pairs.sort((a, b) => a[0] - b[0]))
    if (!matched.has(e) && free.has(o)) {
      matched.add(e);
      free.delete(o);
      skipped++;
    }
  // 3. identical rows without an id are one drink listed twice
  const seen = new Set(),
    add = [];
  for (const e of rest) {
    if (matched.has(e)) continue;
    const k = e.t + "|" + sigOf(e);
    if (!e.id && seen.has(k)) skipped++;
    else {
      seen.add(k);
      add.push(e);
    }
  }
  return { add, skipped, deleted };
}
function importCsv(text) {
  try {
    const [h, ...rows] = parseCsv(text);
    if (!["time", "brand", "cans", "mg_per_can"].every((k) => h.includes(k))) throw 0;
    const read = [];
    for (const r of rows) {
      if (r.length < 2) continue;
      const o = Object.fromEntries(h.map((k, i) => [k, (r[i] ?? "").replace(/^'(?=[=+\-@\t\r])/, "")])),
        n = (k) => Math.max(0, parseFloat(String(o[k] || "").replace(",", ".")) || 0);
      const t = Date.parse(o.time),
        custom = o.type == "custom",
        pw = custom || o.type == "pre-workout" ? 1 : 0,
        q = n("cans"),
        part = pw ? 1 : n("portion_pct") / 100 || 1;
      if (!(t > 0) || !o.brand || (!q && !custom)) throw 0;
      const e = {
        t,
        d: /^\d{4}-\d\d-\d\d$/.test(o.day) ? o.day : day(t),
        tag: TAGS[o.occasion] ? o.occasion : "",
        pw,
        photo: "",
        brand: o.brand,
        flavour: o.flavour || "",
        per: n("mg_per_can"),
        each: pw ? 0 : n("ml_per_can"),
        price: n("price"),
        zero: o.zero_sugar == "yes" ? true : o.zero_sugar == "no" ? false : null,
        part,
        count: pw ? 0 : q,
        scoops: pw ? q : 0,
        g: n("scoop_g"),
        grams: n("grams_used"),
        cans: pw ? 0 : q * part,
        ml: pw ? 0 : q * part * n("ml_per_can"),
        mg: q * part * n("mg_per_can"),
        cost: o.total_cost ? n("total_cost") : pw ? 0 : q * n("price"),
      };
      if (custom) Object.assign(e, { entryType: "custom_pour", per: n("total_mg"), mg: n("total_mg"), each: n("total_ml"), ml: n("total_ml") });
      if (/^[\w-]{1,64}$/.test(o.id || "")) e.id = e.canInstanceId = o.id;
      read.push(e);
    }
    const { add, skipped, deleted } = planMerge(read),
      summary = `+${add.length} new, ${skipped} skipped` + (deleted ? ` (${deleted} deleted earlier)` : "");
    if (!add.length) return sheet(`<p>${summary}</p><button onclick="shut()">Close</button>`);
    ask(
      summary,
      () => {
        for (const e of add) {
          e.t = freeTime(e.t);
          S.log.push(e);
        }
        S.log.sort((a, b) => a.t - b.t);
        keep();
        go("Today");
      },
      "Add",
    );
  } catch (e) {
    note("That CSV could not be read. Nothing was changed.");
  }
}
const autoState = () => (window.ocWeb || !window.App?.autoBackup ? null : JSON.parse(App.autoBackup()));
function backupBanner() {
  const a = autoState();
  if (!a?.warning) return "";
  return `<div class="warn" role="alert"><b>${a.warning == "failed" ? "The last backup failed." : "A backup is overdue."}</b><br><small>${esc(a.detail || "No backup yet")}</small>${a.folder ? `<br><button onclick="App.backupNow()">Back up now</button>` : ""}</div>`;
}
function autoPanel() {
  const a = autoState();
  if (!a) return "";
  if (!a.folder) return `<p><button onclick="App.chooseFolder()">Choose folder</button><br><small>Pick a folder to schedule backups.</small></p>`;
  const options = (list, now) => list.map(([v, n]) => `<option value="${v}" ${v == now ? "selected" : ""}>${n}</option>`).join("");
  return `<label>Backup schedule<select onchange="App.autoSchedule(this.value);view()">${options([["off", "Off"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"]], a.every)}</select></label><label>Keep last N backups<select onchange="App.autoKeep(+this.value);view()">${options([1, 3, 5, 10, 30].map((n) => [n, n]), a.keep)}</select></label><p><button onclick="App.chooseFolder()">Choose folder</button><button onclick="App.backupNow()">Back up now</button><br><small>${esc(a.status || "No backup yet")}</small><br><small>Old backups are removed only after a new one passes its check.</small></p>`;
}
function autoStatus() {
  if (tab == "Settings" && !form) view();
}
