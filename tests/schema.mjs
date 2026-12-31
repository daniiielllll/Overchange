/* The database rejects a friend snapshot with a field it does not list. */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";

const c = { window: {}, btoa, atob, localStorage: { getItem: () => null }, document: { addEventListener() {}, getElementById: () => ({}) }, addEventListener() {}, setTimeout: () => 0, clearTimeout() {} };
vm.createContext(c);
vm.runInContext("var catalog = () => ({})", c);
for (const f of ["calc", "schema", "store", "views", "scan", "backup", "cloud", "social"]) vm.runInContext(fs.readFileSync(new URL(`../app/src/main/assets/js/${f}.js`, import.meta.url), "utf8"), c);
const sent = vm.runInContext('S = { log: [], me: { id: "a", name: "" } }; Object.keys(buildFriendSnapshot())', c);

for (const file of ["schema.sql", "snapshot_fields_migration.sql"]) {
  const sql = fs.readFileSync(new URL(`../supabase/${file}`, import.meta.url), "utf8");
  const list = sql.match(/payload - array\[('v'[^\]]*)\]/)[1];
  const allowed = [...list.matchAll(/'(\w+)'/g)].map((m) => m[1]);
  for (const k of sent) assert.ok(allowed.includes(k), `${file} rejects snapshot field "${k}"`);
}
console.log("schema tests passed");
