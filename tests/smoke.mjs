import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";

const el = {};
const App = { save() {}, load: () => JSON.stringify({ migrated: true, log: [], meta: {} }), compress: (t) => t, decompress: (t) => t };
const c = { App, window: { App }, $: (i) => (el[i] ??= {}), note() {}, view() {}, sheet() {}, timer: 0, clearTimeout, btoa, atob, TextEncoder, bad: false, form: null, day: () => "d" };
vm.createContext(c);
for (const f of ["calc", "scan", "schema", "store", "social"])
  vm.runInContext(fs.readFileSync(new URL(`../app/src/main/assets/js/${f}.js`, import.meta.url), "utf8"), c);
const run = (s) => vm.runInContext(s, c);

assert.equal(run('caffeineOf("high caffeine content (32 mg/100 ml). taurine 400 mg/100 ml")'), 32);
assert.equal(run('addRef([pack([1, 0])], pack([1, 0])).length'), 1);
run('var S = { log: [{ t: 1, brand: "A", flavour: "B" }], seen: {}, rate: {} }; normalize(); keep(); saved(1, ""); reload()');
assert.equal(run("S.log.length"), 1, "a failed write survives reload");
assert.ok(run('myCode().startsWith("VOLTLOG2:") && myCode(true).startsWith("VOLTLOG1:")'));
console.log("smoke tests passed");
Object.assign(c, { esc: (x) => x, offerUndo() {}, logged() {}, cheer() {} });
vm.runInContext(fs.readFileSync(new URL("../app/src/main/assets/js/backup.js", import.meta.url), "utf8"), c);
run('S = { log: [], seen: {}, rate: {}, codes: { 96385074: { brand: "A", flavour: "B", each: 500, per: 160, price: 7 } } }; batchLogged(JSON.stringify([{ code: "96385074", count: 3 }, { code: "4006381333931", count: 1 }]))');
assert.deepEqual(JSON.parse(run("JSON.stringify([S.log[0].cans, S.log[0].mg, S.log[0].cost, unknown.length])")), [3, 480, 21, 1]);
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

/* Catalog: every entry is usable and has a correct check digit. */
const catalog = fs.readFileSync(new URL("../app/src/main/assets/catalog.json", import.meta.url), "utf8");
for (const [code, x] of Object.entries(JSON.parse(catalog).codes)) {
  const sum = [...code.slice(0, -1)].reverse().reduce((t, d, i) => t + d * (i % 2 ? 1 : 3), 0);
  assert.equal((10 - (sum % 10)) % 10, +code.at(-1), code);
  assert.deepStrictEqual(JSON.parse(run(`JSON.stringify(keysOf(${JSON.stringify(x.brand)}, ${JSON.stringify(x.flavour)}))`)), { brandKey: x.brandKey, flavourKey: x.flavourKey }, code);
  assert.ok(x.brand && x.each >= 50 && x.each <= 1000 && x.per > 0 && x.per <= 500, code);
}

/* Order: saved code, built-in list, then online. */
let asked = 0;
App.catalog = () => catalog;
run("listed = undefined"); // drop the empty list cached by the tests above
App.lookup = () => asked++;
Object.assign(c, { open_: (x) => (c.opened = x), fill() {}, sum: run("sum") });
run('S = { log: [], seen: {}, rate: {}, codes: {} }; scanned("", "", "", "611269991000", "1", "{}")');
assert.equal(c.opened.cat, 1);
assert.equal(run("Object.keys(S.codes).length"), 0, "the built-in list is not copied into saved codes");
run('S.codes["9002490100070"] = { brand: "Mine", flavour: "X", each: 250, per: 80 }; scanned("", "", "", "9002490100070", "1", "{}")');
assert.equal(c.opened.brand, "Mine");
run('scanned("", "", "", "4006381333931", "1", "{}")');
assert.equal(asked, 1);
run('S.offline = true; scanned("", "", "", "4006381333931", "1", "{}")');
assert.equal(asked, 1, "no request when online lookup is off");

/* A haul logs listed cans too. */
run('batchLogged(JSON.stringify([{ code: "5999884034469", count: 2 }, { code: "90162602", count: 1 }]))');
assert.equal(run('S.log.reduce((t, x) => t + x.cans, 0)'), 3);

/* Online answers: varied fields, and junk. */
const parse = (product) => run(`parseProduct(${JSON.stringify(JSON.stringify({ product }))})`);
for (const nutriments of [{ caffeine_100g: 0.032 }, { caffeine_100ml: "32" }, { caffeine_serving: 0.08 }])
  assert.equal(parse({ brands: "Hell", quantity: "250 ml", serving_size: "250 ml", nutriments }).per, 80, JSON.stringify(nutriments));
assert.equal(parse({ product_name_hu: "Hell Classic", quantity: "250 ml" }).flavour, "Classic");
assert.equal(parse({ brands: "Hell", quantity: "250 ml", nutriments: { caffeine_100g: 9 } }).per, 23);
assert.equal(parse({ brands: "Hell", quantity: "250 ml", nutriments: { caffeine_100g: "abc" } }).per, "");
for (const bad of ["", "<html>", "null", "{}", '{"status":0}']) assert.equal(run(`parseProduct(${JSON.stringify(bad)})`), null);

/* An imported date cannot carry HTML. */
run('S = { log: [{ t: 1, d: "<img src=x>" }] }; normalize()');
assert.doesNotMatch(run("S.log[0].d"), /</);
console.log("lookup tests passed");
