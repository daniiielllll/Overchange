const sum = (l, k) => l.reduce((a, e) => a + e[k], 0);
const stats = (l) =>
  row("Cans", fmt(sum(l, "cans"))) +
  row("Quantity", volume(sum(l, "ml"))) +
  row("Caffeine", Math.round(sum(l, "mg")) + " mg") +
  row("Spent", money(sum(l, "cost")));
const group = (l, f) => l.reduce((o, e) => ((o[f(e)] ??= []).push(e), o), {});
const topOf = (l, f) =>
  Object.entries(
    group(
      l.filter((e) => !e.pw),
      f,
    ),
  ).sort((a, b) => sum(b[1], "cans") - sum(a[1], "cans"))[0]?.[0] || "none yet";
const hue = (s) => [...String(s)].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % 360;
function streaks() {
  const d = [...new Set(S.log.filter((e) => e.cans).map((e) => dayOf(e)))].sort();
  let run = 0,
    best = 0,
    prev;
  for (const x of d) {
    run = prev && Math.round((Date.parse(x) - Date.parse(prev)) / 864e5) == 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = x;
  }
  const gap = prev ? Math.round((Date.parse(day(Date.now())) - Date.parse(prev)) / 864e5) : 9;
  return [gap < 2 ? run : 0, best];
}
function best(len, k) {
  const g = group(S.log, (e) => dayOf(e).slice(0, len));
  let r = ["", 0];
  for (const p in g) {
    const v = sum(g[p], k);
    if (v > r[1]) r = [p, v];
  }
  return r;
}
function predict() {
  const now = Date.now(),
    y = new Date().getFullYear(),
    l = S.log.filter((e) => new Date(e.t).getFullYear() == y);
  if (!l.length) return "Log a drink to see it";
  const days = (a) => Math.max(1, Math.ceil((now - a) / 864e5)),
    jan = new Date(y, 0, 1).getTime(),
    first = S.log.some((e) => e.t < jan) ? jan : new Date(Math.min(...l.map((e) => e.t))).setHours(0, 0, 0, 0),
    month = now - 30 * 864e5;
  const all = sum(l, "cans") / days(first),
    recent =
      sum(
        l.filter((e) => e.t > month),
        "cans",
      ) / days(Math.max(first, month)),
    left = (new Date(y + 1, 0, 1) - now) / 864e5;
  const p = (r) => Math.round(sum(l, "cans") + r * left);
  if (days(first) < 14) return `Needs 14 days of logs (${days(first)} so far)`;
  const lo = p(Math.min(all, recent)),
    hi = p(Math.max(all, recent));
  return plural(p(0.6 * recent + 0.4 * all), "can") + (lo == hi ? "" : ` (${lo} to ${hi})`);
}
const key = (e) => [e.pw, e.brand, e.flavour, e.each].join("|").toLowerCase();
const pack = (a) => btoa(String.fromCharCode(...a.map((x) => x & 255)));
const unpack = (o) => (typeof o == "string" ? Array.from(atob(o), (c) => (c.charCodeAt(0) << 24) >> 24) : o);
const sim = (a, b) => {
  if (a.length !== b.length) return 0;
  let d = 0,
    x = 0,
    y = 0;
  a.forEach((v, i) => {
    d += v * b[i];
    x += v * v;
    y += b[i] * b[i];
  });
  return d / Math.sqrt(x * y || 1);
};
function weekMg() {
  const now = new Date(),
    mon = (now.getDay() + 6) % 7;
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const d = new Date();
    d.setDate(d.getDate() - mon + i);
    const k = day(d);
    return sum(
      S.log.filter((e) => dayOf(e) == k),
      "mg",
    );
  });
}
function daysOff() {
  if (!S.log.length) return 0;
  const has = new Set(S.log.filter((e) => e.mg > 0).map((e) => dayOf(e))),
    first = dayOf(S.log[0]),
    now = new Date();
  let n = 0;
  for (let i = 1; i < now.getDate(); i++) {
    const k = day(new Date(now.getFullYear(), now.getMonth(), i));
    if (k > first && !has.has(k)) n++;
  }
  return n;
}
const fmt = (n) => +(+n).toFixed(2);
/* One key per flavour, however the barcode database spelled it: "Monster, Juiced Energy Drink, Bad Apple"
   is "Monster Bad Apple". Only filler words are ignored, so editions and zero sugar stay separate. */
const nameWords = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const useful = (w, monster) => w.filter((x) => x != "energy" && x != "drink" && !(monster && x == "juiced"));
function fkey(e) {
  const b = nameWords(e.brand),
    monster = b[0] == "monster",
    all = useful(b.concat(nameWords(e.flavour)), monster),
    two = (all[0] || "") + (all[1] || ""),
    cut = two == "redbull" || two == "kongstrong" ? 2 : ["monster", "hell", "burn", "rockstar"].includes(all[0]) ? 1 : useful(b, monster).length;
  return all.slice(0, cut).join("") + "|" + all.slice(cut).join("");
}
/* The key used up to v5.9, still needed to find covers saved under it. */
const oldKey = (e) => norm(e.brand) + "|" + norm(e.flavour);
const nameOf = (e) => e.brand + " " + e.flavour;
/* The shortest spelling of a flavour is the one shown. */
const shortName = (l) => l.map(nameOf).reduce((a, b) => (b.length < a.length ? b : a));
/* Every saved spelling of this flavour. Ratings are stored by name, 1 to 10: one point is half a star. */
const spellings = (e) => [...new Set([e, ...drinks(), ...Object.values(S.customBarcodes || {})].filter((x) => x === e || fkey(x) == fkey(e)).map(nameOf))];
const rateOf = (e) => spellings(e).map((n) => +S.rate?.[n]).find(Boolean) || 0;
const zeroOf = (e) => e.zero ?? (diet(e.flavour) ? true : null);
const drinks = () => S.log.filter((e) => !e.pw);
const flavourCount = () => new Set(drinks().map(fkey)).size;
const template = (e) => ({
  brand: e.brand,
  flavour: e.flavour,
  each: e.each,
  per: e.per,
  price: e.price || 0,
  zero: zeroOf(e),
  code: e.code,
});
function entry(d, t, part = 1) {
  return {
    ...template(d),
    nutritionSource: "quick_log",
    t,
    d: day(t),
    pw: 0,
    photo: "",
    part,
    count: 1,
    cans: part,
    ml: d.each * part,
    mg: d.per * part,
    cost: d.price || 0,
    scoops: 0,
    g: 0,
    grams: 0,
  };
}
const freeTime = (t) => {
  while (S.log.some((x) => x.t == t)) t++;
  return t;
};
function top3() {
  const since = Date.now() - 90 * 864e5,
    g = Object.values(group(drinks(), fkey));
  const n = (l) => l.filter((e) => e.t > since).length;
  return g
    .sort((a, b) => n(b) - n(a) || b.length - a.length || b.at(-1).t - a.at(-1).t)
    .slice(0, 3)
    .map((l) => template(l.at(-1)));
}
const peakDay = (l) => Object.entries(group(l, dayOf)).sort((a, b) => sum(b[1], "mg") - sum(a[1], "mg"))[0];
/* Keeps up to 8 different views of a can: skips near-copies, then drops the older of the closest pair. */
function addRef(refs, v) {
  const a = unpack(v);
  if (refs.some((r) => sim(a, unpack(r)) > 0.96)) return refs;
  const out = [...refs, v];
  while (out.length > 8) {
    let top = -2,
      drop = 0;
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const s = sim(unpack(out[i]), unpack(out[j]));
        if (s > top) [top, drop] = [s, i];
      }
    out.splice(drop, 1);
  }
  return out;
}
/* 1 for pixels that look like the can, 0 for background and hand. The colours at the photo's edges
   are taken as background, and only the patch joined to the middle is kept. LabelReader.kt does the same. */
function canMask(px, w, h) {
  const n = w * h,
    bin = new Uint8Array(n),
    mid = Array(64).fill(0),
    edge = Array(64).fill(0);
  let mids = 0,
    edges = 0;
  for (let i = 0; i < n; i++) {
    const x = (i % w) / w,
      y = Math.floor(i / w) / h,
      k = (px[i * 4] >> 6) * 16 + (px[i * 4 + 1] >> 6) * 4 + (px[i * 4 + 2] >> 6);
    bin[i] = k;
    if (x > 0.38 && x < 0.62 && y > 0.3 && y < 0.75) mid[k]++, mids++;
    else if (x < 0.18 || x > 0.82 || y < 0.1) edge[k]++, edges++;
  }
  const skin = (i) => {
    const [r, g, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]],
      d = r - Math.min(g, b);
    return r > 90 && r > g && g >= b && d > 0.2 * r && d < 0.62 * r && (g - b) < 0.7 * d;
  };
  const fits = (i) => {
    const x = (i % w) / w;
    return x > 0.15 && x < 0.85 && !skin(i) && mid[bin[i]] / (mids || 1) > 0.6 * (edge[bin[i]] / (edges || 1));
  };
  const mask = new Uint8Array(n),
    todo = [];
  const add = (i) => {
    if (i >= 0 && i < n && !mask[i] && fits(i)) (mask[i] = 1), todo.push(i);
  };
  for (let y = Math.floor(h * 0.3); y < h * 0.75; y++) for (let x = Math.floor(w * 0.42); x < w * 0.58; x++) add(y * w + x);
  while (todo.length) {
    const i = todo.pop();
    if (i % w) add(i - 1);
    if (i % w < w - 1) add(i + 1);
    add(i - w);
    add(i + w);
  }
  /* Too little found: fall back to the middle of the photo. */
  if (mask.reduce((a, b) => a + b, 0) < n * 0.04)
    for (let i = 0; i < n; i++) {
      const x = (i % w) / w,
        y = Math.floor(i / w) / h;
      mask[i] = x > 0.35 && x < 0.65 && y > 0.25 && y < 0.8 ? 1 : 0;
    }
  return mask;
}
/* A CSS colour for the can: its strongest hue, or silver when the can is mostly white, black or grey. */
function canColour(px, w, h) {
  const mask = canMask(px, w, h),
    bins = Array(24).fill(0);
  let used = 0,
    strong = 0;
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    used++;
    const [r, g, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]],
      max = Math.max(r, g, b),
      d = max - Math.min(r, g, b);
    if (max < 60 || d / max < 0.45) continue;
    const hue = max == r ? ((g - b) / d + 6) % 6 : max == g ? (b - r) / d + 2 : (r - g) / d + 4;
    bins[Math.floor(hue * 4) % 24] += d / 255;
    strong++;
  }
  if (!used) return "";
  if (strong < used * 0.12) return "hsl(0 0% 72%)";
  return `hsl(${bins.indexOf(Math.max(...bins)) * 15 + 7} 85% 55%)`;
}
const unhist = (s) => Array.from(atob(s), (c) => c.charCodeAt(0) / 255);
const overlap = (a, b) => a.reduce((t, x, i) => t + Math.min(x, b[i]), 0);
/* refs are the stored strings; q = { crop, full, h }. Cropped references win once a can has any. */
function canScore(refs, q, meta) {
  const cropped = refs.filter((r) => meta[r]?.crop);
  const scores = (cropped.length ? cropped : refs)
    .map((r) => {
      const m = meta[r],
        v = unpack(r);
      if (!m?.crop) return sim(q.full || q.crop, v);
      const e = sim(q.crop, v);
      return m.h && q.h ? 0.62 * e + 0.38 * overlap(unhist(q.h), unhist(m.h)) : e;
    })
    .sort((a, b) => b - a);
  return Math.max(0, scores.length > 1 ? 0.75 * scores[0] + 0.25 * scores[1] : scores[0] || 0);
}
/* Drops reference details that no can uses any more. */
function pruneMeta() {
  const used = new Set(Object.values(S.seen).flat());
  for (const k in S.seenMeta) if (!used.has(k)) delete S.seenMeta[k];
}
/* Shared formatting: money, volume, plurals, dates. */
const money = (n, c = S.cur || "lei") => {
  const v = (+n || 0).toFixed(c == "Ft" ? 0 : 2);
  return c == "lei" || c == "Ft" ? v + " " + c : c + v;
};
const volume = (ml) => (ml < 1000 ? Math.round(ml) + " ml" : +(ml / 1000).toFixed(2) + " L");
const word = (n, one, many = one + "s") => (+n == 1 ? one : many);
const plural = (n, one, many) => fmt(n) + " " + word(n, one, many);
const nice = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  if (!m) return k;
  const o = d ? { day: "numeric", month: "short" } : { month: "short", year: "numeric" };
  if (d && y != new Date().getFullYear()) o.year = "numeric";
  return new Date(y, m - 1, d || 1).toLocaleDateString(typeof locale == "function" ? locale() : "en-GB", o);
};
