/* v5.1 backups must migrate to schema v2 without losing or changing a single field. */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";

const root = new URL("../", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), "utf8");
function app() {
  const el = {};
  const c = { window: {}, localStorage: {}, btoa, atob, document: { getElementById: (i) => (el[i] ??= { value: "", textContent: "", innerHTML: "" }) }, setTimeout: () => 0, clearTimeout() {} };
  vm.createContext(c);
  for (const f of ["calc", "schema", "store", "views", "form", "rename", "scan", "habits", "backup"]) vm.runInContext(read(`app/src/main/assets/js/${f}.js`), c);
  Object.assign(c, { note() {}, cheer() {}, view() {}, go() {}, shut() {}, scrollTo() {}, closeForm() {}, offerUndo() {}, logged() {}, ask: (m, fn) => fn() });
  return { c, run: (s) => vm.runInContext(s, c), state: () => JSON.parse(vm.runInContext("JSON.stringify(S)", c)) };
}
/* Every original value must still be there. Text numbers may become numbers, and `seen` is repacked. */
function contains(now, before, path) {
  if (before && typeof before == "object") {
    assert.ok(now && typeof now == "object", path + " lost");
    for (const k of Object.keys(before)) contains(now[k], before[k], `${path}.${k}`);
  } else if (typeof before == "string" && typeof now == "number") assert.equal(now, +before, path);
  else assert.strictEqual(now, before, path);
}
const ids = {};
for (const name of fs.readdirSync(new URL("test-fixtures/", root)).filter((f) => f.endsWith(".json"))) {
  const original = JSON.parse(read("test-fixtures/" + name));
  const a = app();
  a.c.localStorage.cc = JSON.stringify(original);
  a.run("loadState()");
  const migrated = a.state();
  assert.equal(migrated.log.length, original.log.length, name);
  contains(migrated, original, name);
  for (const e of migrated.log)
    for (const k of ["id", "createdAt", "updatedAt", "entryType", "canInstanceId", "portionPct", "volumeMl", "caffeineMg", "price", "nutritionSource", "brandKey", "flavourKey"])
      assert.notStrictEqual(e[k], undefined, `${name}: ${k}`);
  assert.equal(new Set(migrated.log.map((e) => e.id)).size, migrated.log.length, "unique ids");
  // a second start changes nothing
  a.run("loadState()");
  assert.deepStrictEqual(a.state(), migrated, "idempotent");
  for (const e of migrated.log) {
    const same = `${e.t}|${e.brand}|${e.flavour}`;
    if (ids[same]) assert.equal(e.id, ids[same], "same id from either backup");
    ids[same] = e.id;
  }
}

/* Edit keeps identity, delete leaves a tombstone, undo removes it, restore is not a deletion. */
const a = app();
a.c.localStorage.cc = read("test-fixtures/android-v5.1.json");
a.run("loadState()");
const first = a.state().log[0];
a.run("S.log[0].brand = 'Hell Energy'; keep()");
let e = a.state().log[0];
assert.equal(e.id, first.id);
assert.ok(e.updatedAt > first.updatedAt, "edit moves updatedAt");
assert.equal(e.brandKey, "hell");
const before = a.run("JSON.stringify(S)");
a.run("S.log.shift(); keep()");
assert.equal(a.state().tombstones[0].id, first.id);
a.c.prev = before;
a.run("S = JSON.parse(prev); keep()");
assert.equal(a.state().tombstones?.length ?? 0, 0, "undo removes the tombstone");
a.run("S.log.push({ ...S.log[0], t: S.log[0].t + 1 }); keep()");
assert.equal(new Set(a.state().log.map((x) => x.id)).size, a.state().log.length, "a copy gets its own id");
a.c.backup = JSON.stringify({ log: [{ t: 5, brand: "A", flavour: "B", mg: 1, ml: 1, cans: 1, cost: 0 }] });
a.run("restore(backup)");
assert.equal(a.state().tombstones?.length ?? 0, 0);
assert.deepStrictEqual(a.run("JSON.stringify(keysOf('Hell 20th Anniversary', 'Classic'))"), '{"brandKey":"hell","flavourKey":"20thanniversaryclassic"}');
console.log("migration tests passed");
