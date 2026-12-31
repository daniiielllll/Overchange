import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";

const root = new URL("../app/src/main/", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const dir = "assets/js/";

/* Every App.x the page calls must exist on the Android side. */
const bridge = new Set([...read("java/com/daniel/cancount/Bridge.kt").matchAll(/@JavascriptInterface fun (\w+)/g)].map((m) => m[1]));
for (const f of fs.readdirSync(new URL(dir, root)))
  for (const m of read(dir + f).matchAll(/\bApp(?:\?)?\.(\w+)/g)) assert.ok(bridge.has(m[1]), `${f}: App.${m[1]} missing`);

const el = {}, notes = [], cheers = [];
const App = { save() {}, load: () => "" };
const c = { App, window: { App }, btoa, atob, document: { getElementById: (i) => (el[i] ??= { value: "", textContent: "", innerHTML: "" }) }, setTimeout: () => 0, clearTimeout() {} };
vm.createContext(c);
for (const f of ["calc", "schema", "store", "views", "form", "rename", "scan", "habits", "backup"]) vm.runInContext(read(dir + f + ".js"), c);
const run = (s) => vm.runInContext(s, c);
Object.assign(c, {
  
  note: (m) => notes.push(m), cheer: (m) => cheers.push(m),
  view() {}, shut() {}, scrollTo() {}, closeForm() {}, offerUndo() {}, ask: (m, fn) => fn(),
});
const set = (o) => { for (const k in o) c.document.getElementById(k).value = String(o[k]); };

/* A cleared date must not move an old drink. */
run('S = { log: [{ t: 1000, d: "1970-01-01", brand: "A", flavour: "B", mg: 80, ml: 250, cans: 1, cost: 0 }], seen: {}, rate: {} }; form = { ...S.log[0], d0: "1970-01-01T00:00" }');
set({ brand: "A", flavour: "B", cans: 1, per: 80, each: 250, date: "" });
run("store()");
assert.equal(run("S.log[0].t"), 1000);
assert.match(notes.at(-1), /valid date/);

/* Renaming from the edit form keeps the count a number. */
set({ rb: "C", rf: "D", cans: "2", date: "1970-01-01T00:00" });
run("applyRename(1000)");
assert.strictEqual(run("form.count"), 2);

/* Haul mode logs without nagging about drinks close together. */
run('form = null; S = { log: [], seen: {}, rate: {}, codes: { 1: { brand: "A", flavour: "B", each: 250, per: 80 }, 2: { brand: "C", flavour: "D", each: 250, per: 0 } } }');
run('S.log.push({ t: Date.now() - 6e5, mg: 80, cans: 1, brand: "X", flavour: "Y" }); batchLogged(JSON.stringify([{ code: "1", count: 1 }, { code: "2", count: 1 }]))');
assert.equal(cheers.length, 0);

/* Text where a number belongs is neutralised. */
run('S = { log: [{ t: 1, d: "x", each: "<img>", per: "80" }], cur: "<b>" }; normalize()');
assert.strictEqual(run("S.log[0].each"), 0);
assert.strictEqual(run("S.log[0].per"), 80);
assert.strictEqual(run("S.cur"), undefined);

/* After a failed load nothing is written. */
assert.throws(() => run("loadState()"));
assert.strictEqual(run("keep()"), false);

/* An imported backup cannot smuggle HTML through number or time fields. */
run('S = { log: [{ t: 1, d: "2020-01-01", brand: "A", each: ["<img>"], per: {}, guess: "<img>" }], pins: [null, { each: ["<img>"] }], customBarcodes: { 1: { each: "<img>" } }, nightFrom: "<img>" }; normalize()');
assert.doesNotMatch(run("JSON.stringify(S)"), /<img>/);

console.log("regression tests passed");
await import("./migrate.mjs");
await import("./logging.mjs");
await import("./merge.mjs");
await import("./social.mjs");
await import("./transfer.mjs");
await import("./schema.mjs");
