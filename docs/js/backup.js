function restore(d) {
  try {
    const x = JSON.parse(d);
    if (
      !Array.isArray(x.log) ||
      x.log.some(
        (e) =>
          !(e.t > 0) || typeof e.brand != "string" || !["mg", "ml", "cans", "cost"].every((k) => Number.isFinite(e[k])),
      )
    )
      throw 0;
    for (const k of ["seen", "seenMeta", "rate", "codes"])
      if (!x[k] || typeof x[k] != "object" || Array.isArray(x[k])) x[k] = {};
    ask(
      "Replace your history with this backup?",
      () => {
        lastLow = null;
        x.seen ??= {};
        x.rate ??= {};
        x.codes ??= {};
        if (!Array.isArray(x.pre)) x.pre = [];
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
        keep();
        go("Today");
      },
      "Replace",
    );
  } catch (e) {
    note("That file is not an Overcharge, Voltlog or Energy Max backup.");
  }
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
        e.pw ? "pre-workout" : "drink",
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
        pw = o.type == "pre-workout" ? 1 : 0,
        q = n("cans"),
        part = pw ? 1 : n("portion_pct") / 100 || 1;
      if (!(t > 0) || !o.brand || !q) throw 0;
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
        cost: pw ? 0 : q * n("price"),
      };
      if (!seen.has(t + "|" + fkey(e))) {
        seen.add(t + "|" + fkey(e));
        add.push(e);
      }
    }
    if (!add.length) return note("Nothing new in that CSV.");
    ask(
      `Add ${add.length} entries from the CSV?`,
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
  if (!window.App?.autoBackup) return "";
  const a = JSON.parse(App.autoBackup());
  return `<p><button class="${a.on ? "go" : ""}" ${a.on || a.folder ? "" : "disabled"} onclick="App.autoToggle(${!a.on});view()">Weekly auto-backup: ${a.on ? "On" : "Off"}</button><button onclick="App.chooseFolder()">Choose folder</button><button onclick="App.backupNow()">Back up now</button><br><small>${esc(a.status || (a.folder ? "No backup yet" : "No folder chosen"))}</small></p>`;
}
function autoStatus() {
  if (tab == "Settings" && !form) view();
}
