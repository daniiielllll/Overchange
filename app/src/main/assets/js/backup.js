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
    need(["mg", "ml", "cans", "cost"].every((k) => num(e[k])));
    need(["flavour", "photo", "img", "id"].every((k) => e[k] == null || typeof e[k] == "string"));
  }
  // missing or wrong-shaped extras are dropped, as before
  for (const k of ["seen", "seenMeta", "rate", "codes", "badges", "cover"]) if (!obj(x[k])) delete x[k];
  for (const k of ["pre", "tombstones", "pins"]) if (!Array.isArray(x[k])) delete x[k];
  for (const k in x.seen) if (!Array.isArray(x.seen[k])) delete x.seen[k];
  for (const k of ["codes", "seenMeta"]) for (const n in x[k]) if (!obj(x[k][n])) delete x[k][n];
  for (const k of ["pre", "tombstones"]) if (x[k]) x[k] = x[k].filter(obj);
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
function restore(d, prepare) {
  let b;
  try {
    b = checkBackup(d);
  } catch (e) {
    return note("That file is not an Overcharge, Voltlog or Energy Max backup.");
  }
  const n = (c, one, many) => c + " " + (c == 1 ? one : many);
  ask(
    `Found ${n(b.entries, "entry", "entries")}, ${n(b.flavours, "flavour", "flavours")} — replace current ${S.log.length}?`,
    () => (prepare ? prepare(b.x) : applyBackup(b.x)),
    "Replace",
  );
}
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
];
const cell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",;\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
function toCsv() {
  return [
    COLS.join(","),
    ...S.log.map((e) => {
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
      ]
        .map(cell)
        .join(",");
    }),
  ].join("\r\n");
}
function parseCsv(text) {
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
function importCsv(text) {
  try {
    const [h, ...rows] = parseCsv(text);
    if (!["time", "brand", "cans", "mg_per_can"].every((k) => h.includes(k))) throw 0;
    const add = [],
      seen = new Set(S.log.map((e) => e.t + "|" + fkey(e)));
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
      if (!seen.has(t + "|" + fkey(e))) {
        seen.add(t + "|" + fkey(e));
        add.push(e);
      }
    }
    if (!add.length) return note("Nothing new in that CSV.");
    ask(
      `Add ${plural(add.length, "entry", "entries")} from the CSV?`,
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
function autoPanel() {
  if (window.ocWeb || !window.App?.autoBackup) return "";
  const a = JSON.parse(App.autoBackup());
  return `<p><button class="${a.on ? "go" : ""}" ${a.on || a.folder ? "" : "disabled"} onclick="App.autoToggle(${!a.on});view()">Weekly auto-backup: ${a.on ? "On" : "Off"}</button><button onclick="App.chooseFolder()">Choose folder</button><button onclick="App.backupNow()">Back up now</button><br><small>${esc(a.status || (a.folder ? "No backup yet" : "No folder chosen"))}</small></p>`;
}
function autoStatus() {
  if (tab == "Settings" && !form) view();
}
