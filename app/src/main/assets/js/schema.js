/* Schema v2, shared by Android and web. It only ADDS fields: everything v5.1 wrote is kept.
   The old names stay the source of truth; the v2 names below them are rebuilt from those on every save.

   id, createdAt, updatedAt (ms), deletedAt (only in S.tombstones)
   entryType      "can" | "custom_pour" | "preworkout"
   canInstanceId  shared by the parts of one physical can; defaults to id
   portionPct     from part          volumeMl    from ml
   caffeineMg     from mg            price       price of a full can (cost = money for this entry)
   isZeroSugar    from zero, absent when unknown
   sugarGrams, kcal   optional, absent until known
   nutritionSource    "legacy" | "manual" | "database" | "quick_log"
   brandKey, flavourKey   normalised names for grouping */
const SCHEMA_VERSION = 2;
const DERIVED = ["updatedAt", "entryType", "portionPct", "volumeMl", "caffeineMg", "isZeroSugar", "brandKey", "flavourKey"];
/* 128-bit string hash written as a UUID: the same old entry gets the same id on every device. */
function uuidFrom(text) {
  let h = [1779033703, 3144134277, 1013904242, 2773480762];
  const mul = [597399067, 2869860233, 951274213, 2716044179];
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h = h.map((_, n) => h[(n + 1) % 4] ^ Math.imul(h[n] ^ k, mul[n]));
  }
  const x = h.map((v, n) => (Math.imul(v ^ (v >>> 17), mul[(n + 2) % 4]) >>> 0).toString(16).padStart(8, "0")).join("");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-8${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20)}`;
}
const randomId = () => globalThis.crypto?.randomUUID?.() ?? uuidFrom(`${Date.now()}:${Math.random()}:${Math.random()}`);
const legacyId = (e, n = 0) => uuidFrom(JSON.stringify([e.t, e.pw ? 1 : 0, e.brand, e.flavour, e.each, n]));
const plain = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const words = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/* "Hell Energy" and "Hell 20th Anniversary" are brand hell; the edition moves into the flavour key. */
function keysOf(brand, flavour) {
  const w = words(brand);
  const known = BRANDS.map(words)
    .sort((a, b) => b.length - a.length)
    .find((k) => k.every((x, i) => w[i] === x));
  const base = known || w.filter((x, i) => i == 0 || !["energy", "drink"].includes(x));
  const edition = known ? w.slice(known.length).filter((x) => !["energy", "drink"].includes(x)) : [];
  return { brandKey: base.join(""), flavourKey: edition.join("") + words(flavour).join("") };
}
/* Fills in v2 fields. fresh = created just now; otherwise it is an older entry being migrated. */
function upgradeEntry(e, fresh = false) {
  e.id ||= fresh ? randomId() : legacyId(e);
  e.createdAt ||= fresh ? Date.now() : e.t;
  e.updatedAt ||= e.createdAt;
  e.canInstanceId ||= e.id;
  e.nutritionSource ||= fresh ? "manual" : "legacy";
  e.entryType = e.entryType === "custom_pour" ? "custom_pour" : e.pw ? "preworkout" : "can";
  e.portionPct = Math.round((e.part ?? 1) * 100);
  e.volumeMl = +e.ml || 0;
  e.caffeineMg = +e.mg || 0;
  e.price ??= 0;
  if (typeof e.zero == "boolean") e.isZeroSugar = e.zero;
  else delete e.isZeroSugar;
  Object.assign(e, keysOf(e.brand, e.flavour));
  return e;
}
/* What the user can actually change, for deciding whether updatedAt moves. */
const sourceOf = (e) => JSON.stringify(Object.keys(e).filter((k) => !DERIVED.includes(k) && e[k] !== undefined).sort().map((k) => [k, e[k]]));

/* id -> the entry as last saved. Drives updatedAt and tombstones. */
let known = new Map();
const remember = (log) => (known = new Map(log.filter((e) => e.id).map((e) => [e.id, JSON.stringify(e)])));
/* Keeps a deleted entry (without its photo) so a later merge does not bring it back. */
function bury(e) {
  S.tombstones = [...(S.tombstones || []).filter((x) => x.id !== e.id), { ...e, photo: "", deletedAt: Date.now() }];
}
/* Call before writing. replacing = a restore swapped the whole history, which is not a deletion. */
function stamp(replacing) {
  const live = new Set();
  for (const e of S.log) {
    if (live.has(e.id)) e.id = e.canInstanceId = undefined; // a copy must not share its original's identity
    upgradeEntry(e, !e.id);
    const before = known.get(e.id);
    if (before && sourceOf(JSON.parse(before)) !== sourceOf(e)) e.updatedAt = Date.now();
    live.add(e.id);
  }
  if (!replacing) for (const [id, json] of known) if (!live.has(id)) bury(JSON.parse(json));
  if (S.tombstones) S.tombstones = S.tombstones.filter((x) => !live.has(x.id));
  S.schema = SCHEMA_VERSION;
}
