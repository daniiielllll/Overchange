/* Stage 9: recap ranges and units, friend snapshots. */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";
import zlib from "node:zlib";

const el = {};
const App = {
  compress: (t) => zlib.deflateSync(t, { level: 9 }).toString("base64url"),
  decompress: (t) => zlib.inflateSync(Buffer.from(t, "base64url")).toString(),
};
const c = { App, L: (en) => en, window: {}, localStorage: {}, btoa, atob, TextEncoder, document: { getElementById: (i) => (el[i] ??= { value: "", textContent: "", innerHTML: "" }) }, setTimeout: () => 0, clearTimeout() {} };
vm.createContext(c);
for (const f of ["calc", "schema", "store", "views", "form", "scan", "recent", "habits", "backup", "social"]) vm.runInContext(fs.readFileSync(new URL(`../app/src/main/assets/js/${f}.js`, import.meta.url), "utf8"), c);
const run = (s) => vm.runInContext(s, c);
const get = (s) => JSON.parse(run(`JSON.stringify(${s})`));
let shown = "", said = "";
Object.assign(c, { view() {}, shut() {}, note: (m) => (said = m), sheet: (h) => (shown = h), locale: () => "en-GB", tr: (s) => s });

assert.equal(run("caffeine(80)"), "80 mg");
assert.equal(run("caffeine(999)"), "999 mg");
assert.equal(run("caffeine(1000)"), "1 g");
assert.equal(run('S = { log: [], cur: "€" }; money(3)'), "€3.00");

c.log = Array.from({ length: 101 }, (_, i) => ({ t: new Date(2026, 0, 1 + i, 12).getTime(), brand: i % 2 ? "Hell" : "Monster", flavour: "F" + (i % 3), mg: 80, ml: 250, cans: 1, cost: 4, pw: 0 }));
run("S = { log: log, rate: {}, seen: {} }; normalize(); keep(); P = new Date(2026, 1, 1)");
const range = (s) => get(`(span = "${s}", recapRange())`);
assert.equal(range("month").list.length, 28);
assert.equal(range("semester").to, "2026-06-30");
assert.equal(range("century").list.length, 100);
run('rangeFrom = "2026-01-03"; rangeTo = "2026-01-04"');
assert.equal(range("custom").list.length, 2);
const chart = (a, b) => get(`buckets([], "${a}", "${b}")`);
assert.deepEqual([chart("2026-02-01", "2026-02-28").values.length, chart("2026-02-01", "2026-02-28").ticks[0].label], [28, "1 Feb"]);
assert.equal(chart("2026-01-01", "2026-06-30").by, "WEEK");
assert.equal(chart("2026-01-01", "2026-12-31").ticks.length, 12);
assert.equal(chart("2020-01-01", "2026-12-31").by, "YEAR");

/* snapshot round trip, saving and comparing */
run('S.me = { id: "me", name: "Me" }');
const mine = get("buildFriendSnapshot()");
assert.equal(mine.flavours.length, 6);
c.theirs = { ...mine, friendId: "friend-1", nickname: "<b>Ana</b>", brands: [["hell", "Hell"], ["burn", "Burn"]], flavours: [mine.flavours[0], ["burn", "x", "Burn X", 2]], flavourCount: 2 };
run("friend(friendCode(theirs))");
assert.equal(get("S.friends").length, 1);
assert.ok(shown.includes("&#60;b&#62;Ana") && !shown.includes("<b>Ana"));
const d = get("compareSnapshots(buildFriendSnapshot(), theirs)");
assert.deepEqual([d.shared.length, d.onlyMine.length, d.onlyTheirs, d.brandPct], [1, 5, ["Burn X"], 33]);
run('renameFriend("friend-1", "Ana"); theirs.lastUpdated += 5; friend(friendCode(theirs))');
assert.deepEqual([get("S.friends").length, run("S.friends[0].nickname")], [1, "Ana"]);
run("friend(friendCode(buildFriendSnapshot()))");
assert.equal(said, "That is your own code.");
run('friend("OCF2:junk")');
assert.equal(said, "That is not an Overcharge code.");
run('friend("VOLTLOG1:" + JSON.stringify({ c: 1, f: ["A B"] }))');
assert.ok(shown.includes("To try"), "the basic code still works");

/* a big collection still fits the QR code */
c.big = { ...mine, flavours: Array.from({ length: 400 }, (_, i) => ["brand" + i, "f" + i, "Brand " + Math.random().toString(36).slice(2), 1]), flavourCount: 400 };
assert.ok(run("friendCode(big)").length <= 1200);
console.log("social tests passed");
