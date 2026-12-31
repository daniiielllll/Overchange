/* Receiving from another device must keep this device's photos, covers and scan learning. */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";

const el = {};
const c = { window: {}, localStorage: { getItem: () => JSON.stringify({ session: { token: "t", uid: "u", exp: 9e15 } }), setItem() {}, removeItem() {} }, btoa, atob, TextEncoder, document: { addEventListener() {}, getElementById: (i) => (el[i] ??= { value: "", textContent: "", innerHTML: "" }) }, addEventListener() {}, setTimeout: () => 0, clearTimeout() {} };
vm.createContext(c);
vm.runInContext('var catalog = () => ({}); const CLOUD = { url: "https://x.test", key: "k" };', c);
for (const f of ["scan", "calc", "schema", "store", "views", "backup", "cloud"]) vm.runInContext(fs.readFileSync(new URL(`../app/src/main/assets/js/${f}.js`, import.meta.url), "utf8"), c);
const run = (s) => vm.runInContext(s, c);
let asked = "", commit;
Object.assign(c, { view() {}, go() {}, shut() {}, note() {}, lang: () => "en", L: (en) => en, ask: (m, fn) => { asked = m; commit = fn; } });

const drink = (t, over) => ({ t, brand: "Hell", flavour: "Classic", mg: 80, ml: 250, cans: 1, count: 1, part: 1, per: 80, each: 250, price: 4, cost: 4, pw: 0, photo: "", ...over });
c.log = [drink(1000, { photo: "file:///data/1.jpg" })];
run('S = { log, rate: {}, seen: { k: ["AAAA"] }, seenMeta: { AAAA: { ref: "file:///data/ref.jpg" } }, cover: { "hell|classic": "data:image/jpeg;base64,x" } }; normalize(); keep()');

/* what the other device sends: the same drink plus a new one, without pictures */
const sent = JSON.stringify({ log: [run("S.log[0]"), drink(2000, { id: "other" })], rate: {} }, run("noPictures"));
c.fetch = async (url) => ({ ok: true, text: async () => (url.includes("get_transfer") ? JSON.stringify(sent) : "") });
await run("receiveTransfer()");
assert.match(asked, /only on this device/);
commit();

assert.equal(run("S.log.length"), 2);
assert.equal(run("S.log[0].photo"), "file:///data/1.jpg", "photo kept");
assert.equal(run('S.cover["hell|classic"]'), "data:image/jpeg;base64,x", "cover kept");
assert.equal(run("S.seen.k.length"), 1, "scan learning kept");
assert.equal(run("S.seenMeta.AAAA.ref"), "file:///data/ref.jpg", "reference photo kept");
console.log("transfer tests passed");
