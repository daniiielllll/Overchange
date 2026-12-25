import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";

const el = {};
const App = { save() {}, load: () => JSON.stringify({ migrated: true, log: [], meta: {} }), compress: (t) => t, decompress: (t) => t };
const c = { App, window: { App }, $: (i) => (el[i] ??= {}), note() {}, view() {}, sheet() {}, timer: 0, clearTimeout, btoa, atob, TextEncoder, bad: false, form: null, day: () => "d" };
vm.createContext(c);
for (const f of ["calc", "scan", "store", "social"])
  vm.runInContext(fs.readFileSync(new URL(`../app/src/main/assets/js/${f}.js`, import.meta.url), "utf8"), c);
const run = (s) => vm.runInContext(s, c);

assert.equal(run('caffeineOf("high caffeine content (32 mg/100 ml). taurine 400 mg/100 ml")'), 32);
assert.equal(run('addRef([pack([1, 0])], pack([1, 0])).length'), 1);
run('var S = { log: [{ t: 1, brand: "A", flavour: "B" }], seen: {}, rate: {} }; normalize(); keep(); saved(1, ""); reload()');
assert.equal(run("S.log.length"), 1, "a failed write survives reload");
assert.ok(run('myCode().startsWith("VOLTLOG2:") && myCode(true).startsWith("VOLTLOG1:")'));
console.log("smoke tests passed");
Object.assign(c, { esc: (x) => x, offerUndo() {}, logged() {}, stackedWith() {}, menuTag: "gym" });
vm.runInContext(fs.readFileSync(new URL("../app/src/main/assets/js/backup.js", import.meta.url), "utf8"), c);
run('S = { log: [], seen: {}, rate: {}, codes: { 96385074: { brand: "A", flavour: "B", each: 500, per: 160, price: 7 } } }; batchLogged(JSON.stringify([{ code: "96385074", count: 3 }, { code: "4006381333931", count: 1 }]))');
assert.deepEqual(JSON.parse(run("JSON.stringify([S.log[0].cans, S.log[0].mg, S.log[0].cost, S.log[0].tag, unknown.length])")), [3, 480, 21, "gym", 1]);
console.log("haul test passed");
assert.equal(run('caffeineOf("niacin (vit. b3) 16 mg/100 ml")'), 0);
assert.equal(run('caffeineOf("pantothenic acid 20 mg/100 ml. 32 mg/100 ml")'), 32);
c.unique = () => [];
for (const [label, ml] of [["0,50 l", 500], ["0.250 l", 250], ["0.330 l", 330]]) {
  c.open_ = (x) => (c.opened = x);
  c.S.codes = {};
  run(`finishScan("${label}", "", "", "", null)`);
  assert.equal(c.opened.each, ml, label);
}
console.log("label tests passed");
