/* 8B: date-range export and deduplicating CSV merge. */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";

const el = {};
const c = { window: {}, localStorage: {}, btoa, atob, document: { getElementById: (i) => (el[i] ??= { value: "", textContent: "", innerHTML: "" }) }, setTimeout: () => 0, clearTimeout() {} };
vm.createContext(c);
for (const f of ["calc", "schema", "store", "views", "form", "scan", "recent", "habits", "backup"]) vm.runInContext(fs.readFileSync(new URL(`../app/src/main/assets/js/${f}.js`, import.meta.url), "utf8"), c);
const run = (s) => vm.runInContext(s, c);
let said = "";
Object.assign(c, { view() {}, shut() {}, go() {}, note() {}, sheet: (h) => (said = h.match(/<p>(.*?)<\/p>/)[1]), ask: (m, fn) => { said = m; c.commit = fn; } });
const load = (csv) => { said = ""; c.commit = null; c.csv = csv; run("importCsv(csv)"); return said; };
const size = () => run("S.log.length");

c.base = new Date(2026, 4, 10, 12).getTime();
const drink = (over) => ({ brand: "Hell", flavour: "Classic", mg: 80, ml: 250, cans: 1, count: 1, part: 1, per: 80, each: 250, price: 4, cost: 4, pw: 0, ...over });
c.log = [drink({ t: c.base }), drink({ t: c.base + 1 }), drink({ t: c.base + 864e5, brand: "Monster" }), drink({ t: c.base + 2 * 864e5, pw: 1, scoops: 1, count: 0, cans: 0 })];
run('S = { log: log, rate: {}, seen: {} }; normalize(); keep()');
const all = run("toCsv()");
assert.equal(load(all), "+0 new, 4 skipped");
assert.equal(c.commit, null);

/* older files have no id column: two identical real cans still match one each */
const old = all.split("\r\n").map((l) => l.slice(0, l.lastIndexOf(","))).join("\r\n");
assert.equal(load(old), "+0 new, 4 skipped");

/* the date range includes both ends */
assert.equal(run('toCsv("2026-05-11", "2026-05-12")').split("\r\n").length, 3);
assert.equal(run('toCsv("2026-05-11", "2026-05-11")').split("\r\n").length, 2);

/* a fresh install gets everything, then nothing */
run("S = { log: [], rate: {}, seen: {} }; known = new Map()");
assert.equal(load(old), "+4 new, 0 skipped");
assert.equal(size(), 0, "dry run changes nothing");
c.commit();
assert.equal(size(), 4);
assert.equal(load(old), "+0 new, 4 skipped");

/* a minute either way matches; more, another brand or another portion does not */
const row = (t, brand = "Hell", pct = 100) => `time,brand,flavour,cans,portion_pct,mg_per_can\n${new Date(t).toISOString()},${brand},Classic,1,${pct},80`;
run("S = { log: [], rate: {}, seen: {} }; known = new Map()");
load(row(c.base)); c.commit();
assert.equal(load(row(c.base + 60000)), "+0 new, 1 skipped");
assert.equal(load(row(c.base - 60000)), "+0 new, 1 skipped");
assert.equal(load(row(c.base + 60001)), "+1 new, 0 skipped");
assert.equal(load(row(c.base, "Monster")), "+1 new, 0 skipped");
assert.equal(load(row(c.base, "Hell", 50)), "+1 new, 0 skipped");

/* a deleted drink stays deleted */
const before = run("toCsv()");
run("S.log = []; keep()");
assert.equal(load(before), "+0 new, 1 skipped (1 deleted earlier)");
console.log("merge tests passed");
