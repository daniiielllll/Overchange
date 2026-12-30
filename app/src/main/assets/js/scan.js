function useSug(i) {
  const e = form.sug[i];
  form = {
    ...e,
    code: form.code,
    tag: form.tag,
    hit: 0,
    db: 0,
    cat: 0,
    read: false,
    t: 0,
    photo: form.photo,
    raw: form.raw,
    vec: form.vec,
    live: form.live,
    extra: form.extra,
    count: form.count || 1,
    part: 1,
    guess: 0,
    sug: [],
  };
  view();
}
const BRANDS = [
  "Red Bull",
  "Monster",
  "Hell",
  "Kong Strong",
  "Rockstar",
  "Burn",
  "Prime",
  "Celsius",
  "Reign",
  "Relentless",
  "Effect",
  "28 Black",
  "Ghost",
  "Tiger",
  "Battery",
  "Shark",
  "Nocco",
];
const FLAVOURS = [
  "ultra white",
  "ultra paradise",
  "mango loco",
  "pipeline punch",
  "pineapple",
  "mango",
  "watermelon",
  "peach",
  "apple",
  "blueberry",
  "berry",
  "tropical",
  "cassis",
  "mojito",
  "cherry",
  "grape",
  "coconut",
  "lemon",
  "original",
  "classic",
  "sugarfree",
  "sugar free",
  "zero",
];
const fold = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const diet = (t) => /zero|sugar[ -]?free|no sugar|ultra|fara zahar|cukormentes|zuckerfrei/.test(fold(t));
const STOP = new Set(["energy", "drink", "the", "and", "with", "of", "de", "cu", "si"]);
const tokens = (t) => fold(t).split(/[^a-z0-9]+/).filter(Boolean);
/* Every can the app has heard of: shared and built-in barcodes, plus your own saved ones. */
const heardOf = () => [...Object.values(catalog()), ...Object.values(S.codes || {}), ...Object.values(S.customBarcodes || {})].filter((c) => c && typeof c.brand == "string");
/* Logged and database-only cans, scored against a photo's fingerprint. */
function lookAlikes(vec, extra) {
  const q = { ...extra, crop: vec },
    stored = Object.values(S.customBarcodes || {});
  const saved = stored.filter((d) => d.vec && !S.log.some((e) => !e.pw && fkey(e) == fkey(d)));
  return [...unique().filter((e) => !e.pw), ...saved].map((e) => {
    const refs = [...(S.seen[key(e)] || S.seen[e.brand + "|" + e.flavour] || [])],
      meta = { ...S.seenMeta };
    for (const d of stored)
      if (d.vec && fkey(d) == fkey(e)) {
        refs.push(d.vec);
        meta[d.vec] = { crop: 1, h: d.h };
      }
    return { e, n: vec ? canScore(refs, q, meta) : 0 };
  });
}
function findFlavour(s) {
  const words = tokens(s);
  let top = "",
    score = 0,
    count = 0;
  for (const f of new Set([...drinks().map((e) => e.flavour), ...heardOf().map((c) => String(c.flavour || "")), ...FLAVOURS])) {
    const t = tokens(f).filter((x) => !STOP.has(x));
    const n = t.filter((x) => words.includes(x) || (x.length >= 5 && words.some((w) => oneOff(w, x)))).length;
    const r = t.length ? n / t.length : 0;
    if (r >= 0.6 && (r > score || (r == score && n > count))) [top, score, count] = [f, r, n];
  }
  return top;
}
const KEYWORD = /caffeine|cofein|cafein|koffein/;
const OTHER = /(?:vitamin\w*(?:\s*b\d+)?|niacin\w*|riboflavin\w*|panto(?:th?)en\w*|taurin\w*|sodium|sodiu|natrium|salt|sare)/;
function caffeineOf(text) {
  const s = fold(text).replace(/,/g, ".");
  const before = (m, n) => s.slice(Math.max(0, m.index - n), m.index);
  const nums = [...s.matchAll(/\b([1-5]\d)\s*mg\s*(?:\/|per)\s*100/g)].filter((m) => {
    const parts = before(m, 30).split(OTHER),
      tail = parts.at(-1);
    return !(parts.length > 1 && /^\D{0,15}$/.test(tail.replace(/\bb\d{1,2}\b/g, "")) && !KEYWORD.test(tail));
  });
  const direct = nums.find((m) => {
    const parts = before(m, 48).split(KEYWORD),
      gap = parts.at(-1);
    return parts.length > 1 && gap.length <= 38 && !OTHER.test(gap);
  });
  const hit = direct || nums.find((m) => KEYWORD.test(before(m, 150))) || nums[0];
  if (hit) return +hit[1];
  const pc = s.match(/(?:caffeine|cofein|cafein|koffein)\D{0,16}0\.0(\d{1,2})\s*%/);
  return pc ? Math.round(+("0.0" + pc[1]) * 1000) : 0;
}
const has = (s, w) => new RegExp("\\b" + w + "\\b").test(s);
const norm = (t) =>
  String(t)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] == b[i]) i++;
  const x = a.length >= b.length ? 1 : 0,
    y = b.length >= a.length ? 1 : 0;
  return a.slice(i + x) == b.slice(i + y);
}
function findBrand(s) {
  const known = [...new Set([...S.log.filter((e) => !e.pw), ...heardOf()].map((e) => e.brand))].filter(
      (b) => norm(b).length > 2 && !BRANDS.some((x) => norm(x) == norm(b)),
    ),
    all0 = BRANDS.concat(known);
  const exact = all0.find((b) => has(s, fold(b).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  if (exact) return exact;
  if (has(s, "kong")) return "Kong Strong";
  const w = s.split(/[^a-z0-9]+/).filter(Boolean),
    all = w.concat(w.slice(1).map((x, i) => w[i] + x));
  return (
    all0.find((b) => {
      const n = norm(fold(b));
      return all.some((x) => x == n || (n.length > 5 && oneOff(x, n)));
    }) || ""
  );
}
/* Built-in barcodes, read once from the app's assets. Never copied into S.codes. */
let listed;
function catalog() {
  if (!listed)
    try {
      listed = JSON.parse(window.App?.catalog?.() || "{}").codes || {};
    } catch (e) {
      listed = {};
    }
  return listed;
}
/* UPC-A and its EAN-13 form (leading zero) are the same product. */
const variants = (c) => (c.length == 12 ? [c, "0" + c] : c.length == 13 && c[0] == "0" ? [c, c.slice(1)] : [c]);
const ownCan = (code) => variants(code).map((c) => S.codes?.[c] || S.customBarcodes?.[c]).find(Boolean);
/* One barcode can belong to several cans (limited editions reuse them). Extra ones are saved as "code#2", "code#3"... */
const bare = (k) => String(k).split("#")[0];
const slotsOf = (code) => Object.keys(S.customBarcodes || {}).filter((k) => variants(code).includes(bare(k)));
let sharedCans = () => []; // what other people listed on this barcode; cloud.js fills it in
/* Your own come last, so they win over the shared copy of the same can. */
const editions = (code) => [...new Map([...variants(code).flatMap(sharedCans), ...slotsOf(code).map((k) => S.customBarcodes[k])].map((d) => [fkey(d), d])).values()];
const knownCan = (code) => ownCan(code) || listedCan(code);
function addEdition(code, can) {
  S.customBarcodes ??= {};
  const have = slotsOf(code).find((k) => fkey(S.customBarcodes[k]) == fkey(can));
  if (have) return have;
  let k = code;
  for (let n = 2; S.customBarcodes[k]; n++) k = code + "#" + n;
  S.customBarcodes[k] = { brand: can.brand, flavour: can.flavour, each: can.each, per: can.per, zero: can.zero ?? null };
  return k;
}
function sameCode(was, done) {
  pick(esc(L("This barcode is already", "Codul este deja folosit de") + ` ${was.brand} ${was.flavour}`), [
    [L("Keep both", "Păstrează ambele"), () => done("both")],
    [L("Same can, new name", "Aceeași doză, nume nou"), () => done("one")],
  ]);
}
function pickEdition(cans, code, photo, vec) {
  const start = (d, extra) => {
    open_({ brand: d.brand, flavour: d.flavour, each: d.each, per: d.per, zero: d.zero, t: 0, photo, count: 1, part: 1, code, vec, ...extra });
    fill(); // price from earlier logs of the same drink
  };
  pick(L("Which can is it?", "Ce doză e?"), [
    ...cans.map((d) => {
      const pic = d.pic || coverOf(d);
      return [`${pic ? `<img alt="" src="${esc(pic)}">` : ""}<span>${esc(d.brand)} ${esc(d.flavour)}</span>`, () => start(d, { hit: 1 })];
    }),
    [L("Another one", "Alta"), () => start(cans[0], { flavour: "" })],
  ]);
}
function listedCan(code) {
  const x = variants(code).map((c) => (Object.hasOwn(catalog(), c) ? catalog()[c] : null)).find(Boolean);
  if (!x || typeof x.brand != "string" || !(x.each >= 50 && x.each <= 1000) || !(x.per > 0 && x.per <= 500)) return null;
  return { brand: x.brand, flavour: String(x.flavour || ""), each: +x.each, per: +x.per, zero: typeof x.zero == "boolean" ? x.zero : null };
}
function scanned(text, photo, v, code, live, extra) {
  liveShot = !!live;
  shotExtra = extra ? JSON.parse(extra) : {};
  $("msg").textContent = "";
  if (typeof dbScan != "undefined" && dbScan) {
    dbScan = false;
    if ($("dbc")) {
      $("dbc").value = code || "";
      return dbFill("", "");
    }
  }
  S.codes ??= {};
  waiting = null;
  if (pending && pending.code != code) pending = null;
  const cans = code ? editions(code) : [];
  if (cans.length > 1) return pickEdition(cans, code, photo, v ? JSON.parse(v) : null);
  const own = code && ownCan(code);
  if (own) return open_({ ...own, t: 0, photo, count: 1, part: 1, code, hit: 1, vec: v ? JSON.parse(v) : null });
  const built = code && listedCan(code);
  if (built) {
    open_({ ...built, t: 0, photo, count: 1, part: 1, code, cat: 1, vec: v ? JSON.parse(v) : null });
    return fill(); // price from earlier logs of the same drink
  }
  if (code && !S.offline && window.App?.lookup) {
    waiting = { text, photo, v, code };
    clearTimeout(timer);
    $("msg").innerHTML = 'Scanning…<button onclick="skipLookup()">Skip</button>';
    return App.lookup(code);
  }
  finishScan(text, photo, v, code, null);
}
function finishScan(text, photo, v, code, db) {
  const s = fold(text).replace(/,/g, "."),
    vec = v ? JSON.parse(v) : null;
  const brand = findBrand(s),
    flavour = findFlavour(s);
  const serving = "(?<!(?:\\bper|\\bpro|\\bpe|\\/)\\s*)\\b";
  const sizes = [
      ...[...s.matchAll(new RegExp(serving + "(250|330|355|400|473|500)\\s*ml", "g"))].map((m) => +m[1]),
      ...[...s.matchAll(new RegExp(serving + "(0\\.(?:250?|330?|355|473|50{0,2}))\\s*l\\b", "g"))].map((m) => Math.round(m[1] * 1000)),
    ],
    each = sizes.length ? Math.max(...sizes) : 0;
  const r = caffeineOf(s);
  if (db && (db.brand || db.flavour)) {
    open_({
      code,
      db: 1,
      photo,
      vec,
      r: db.r || r,
      brand: db.brand || brand,
      flavour: db.flavour || flavour,
      each: db.each || each || "",
      per: db.per || "",
      zero: db.zero,
      count: 1,
      part: 1,
    });
    fill();
    return;
  }
  const counts = group(S.log, key),
    uses = (e) => counts[key(e)]?.length || 0;
  const fits = (e) => !!flavour && norm(fold(e.flavour)).includes(norm(fold(flavour)));
  const list = lookAlikes(vec, shotExtra)
    .map(({ e, n }) => {
      const hint = (brand && norm(brand) == norm(e.brand) ? 0.05 : 0) + (each && each == e.each ? 0.02 : 0);
      return { e, n, score: n + hint + (fits(e) ? 0.05 : 0) - (diet(s) != diet(e.flavour) ? 0.03 : 0) };
    })
    .sort((a, b) => b.score - a.score || uses(b.e) - uses(a.e));
  const x = list[0],
    rival = x && list.find((y) => norm(y.e.brand + y.e.flavour) != norm(x.e.brand + x.e.flavour));
  const looks = x && x.n > 0.77 && (!rival || x.score - rival.score > 0.04) && (!flavour || fits(x.e));
  const label = brand && list.filter((a) => fits(a.e) && norm(a.e.brand) == norm(brand));
  const read = !looks && label && label.length == 1 ? label[0] : null,
    hit = looks ? x : read;
  if (hit)
    return open_({
      ...template(hit.e),
      code,
      t: 0,
      photo,
      count: 1,
      part: 1,
      raw: s,
      vec,
      guess: looks ? Math.round(x.n * 100) : 0,
      read: !!read,
      sug: list
        .filter((a) => a != hit)
        .slice(0, 2)
        .map((a) => a.e),
    });
  open_({
    code,
    r,
    photo,
    brand,
    flavour,
    each: each || "",
    per: r && each ? Math.round((r * each) / 100) : "",
    count: 1,
    part: 1,
    raw: s,
    vec,
    sug: list.slice(0, 3).map((a) => a.e),
  });
}
/* Open Food Facts stores grams, but some entries were typed in mg; the two ranges cannot overlap. */
const asMg = (v) => {
  const x = parseFloat(String(v ?? "").replace(",", "."));
  return !(x > 0) ? 0 : x >= 5 ? x : x * 1000;
};
/* mg per 100 ml from whichever nutriment is filled in; 0 when none is believable. */
function caffeine100(p) {
  const n = p.nutriments || {},
    size = parseFloat(p.serving_quantity) || parseFloat(String(p.serving_size || "").match(/([\d.]+)\s*ml/i)?.[1]) || 0,
    serving = size >= 50 && size <= 1000 ? (asMg(n.caffeine_serving) * 100) / size : 0;
  const found = [asMg(n.caffeine_100ml), asMg(n.caffeine_100g), serving].find((c) => c >= 5 && c <= 60);
  return found ? Math.round(found * 10) / 10 : 0;
}
function parseProduct(body) {
  try {
    const j = JSON.parse(body),
      p = j.product;
    if (!p || j.status === 0) return null;
    const rawBrand = String(p.brands || "")
        .split(",")[0]
        .trim(),
      name = String(
        ["", "_en", "_ro", "_hu", "_de"].map((l) => p["product_name" + l]).concat(p.generic_name).find((x) => String(x || "").trim()) || "",
      ).trim();
    const brand = findBrand(fold(rawBrand + " " + name)) || rawBrand;
    let flavour = name;
    for (const w of [rawBrand, brand, "energy drink", "energy"])
      if (w) flavour = flavour.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ");
    flavour = flavour
      .replace(/\d+([.,]\d+)?\s*(ml|cl|l)\b/gi, " ")
      .replace(/\s+/g, " ")
      .replace(/^[\s\-–,]+|[\s\-–,]+$/g, "");
    const m = String(p.quantity || "")
      .toLowerCase()
      .replace(",", ".")
      .match(/([\d.]+)\s*(ml|cl|l)\b/);
    let each = m ? Math.round(+m[1] * { ml: 1, cl: 10, l: 1000 }[m[2]]) : Math.round(+p.product_quantity || 0);
    if (!(each >= 50 && each <= 1000)) each = "";
    const r =
        caffeine100(p) ||
        ["_en", "_ro", "_hu", "_de", ""].map((l) => caffeineOf(p["ingredients_text" + l] || "")).find((c) => c >= 5 && c <= 60) ||
        0,
      s = p.nutriments?.sugars_100ml ?? p.nutriments?.sugars_100g;
    return {
      brand,
      flavour,
      each,
      r,
      per: r && each ? Math.round((r * each) / 100) : "",
      zero: s != null && s !== "" && Number.isFinite(+s) ? +s <= 0.5 : diet(name) ? true : null,
    };
  } catch (e) {
    return null;
  }
}
let waiting = null,
  liveShot = false,
  shotExtra = {};
function skipLookup() {
  if (waiting) looked(waiting.code, "");
}
function looked(code, body) {
  if (!waiting || waiting.code != code) return;
  const w = waiting;
  waiting = null;
  $("msg").textContent = "";
  finishScan(w.text, w.photo, w.v, code, parseProduct(body));
}
/* Haul mode: every known can is logged in one save; unknown barcodes are listed. */
let unknown = [],
  pending = null; // { code, count }: applies only to the form for that barcode
function batchLogged(json) {
  S.codes ??= {};
  const items = JSON.parse(json),
    canFor = (code) => ownCan(code) || listedCan(code),
    sure = (i) => canFor(i.code) && editions(i.code).length < 2, // a shared barcode has to be asked about
    known = items.filter(sure);
  unknown = items.filter((i) => !sure(i));
  if (known.length) {
    const prev = JSON.stringify(S);
    const batch = [];
    let e;
    for (const { code, count } of known) {
      const d = canFor(code);
      e = { ...entry({ ...d, code }, freeTime(Date.now())), count, cans: count, ml: d.each * count, mg: d.per * count, cost: (d.price || 0) * count };
      S.log.push(e);
      batch.push(e);
    }
    S.log.sort((a, b) => a.t - b.t);
    keep();
    view();
    const total = sum(known, "count");
    offerUndo("Logged " + total + (total == 1 ? " can" : " cans"), prev);
    logged();
  }
  showUnknown();
}
function showUnknown() {
  if (!unknown.length) return;
  sheet(
    "<p>Add these one by one:</p>" +
      unknown.map((u, i) => `<button onclick="addUnknown(${i})">${esc(u.code)} × ${u.count}</button>`).join("") +
      '<button onclick="unknown=[];shut()">Skip the rest</button>',
  );
}
function addUnknown(i) {
  const [u] = unknown.splice(i, 1);
  shut();
  pending = { code: u.code, count: u.count };
  scanned("", "", "", u.code, "1", "{}");
}
