/* Rename a can, or merge it into another one. One keep() call, so one database transaction. */
const tidy = (s) => s.trim().replace(/\s+/g, " ");
function renameCan(t) {
  const e = S.log.find((x) => x.t == t);
  if (!e) return;
  const others = Object.values(group(drinks(), fkey)).map((l) => l.at(-1)).filter((x) => fkey(x) != fkey(e));
  sheet(
    `<p><b>Rename or merge</b></p><label>Brand<input id="rb" value="${esc(e.brand)}"></label><label>Flavour<input id="rf" value="${esc(e.flavour)}"></label>` +
      `<label>Or merge into<select onchange="pickCan(+this.value)"><option value="">Choose a can</option>${others.map((x) => `<option value="${x.t}">${esc(x.brand + " " + x.flavour)}</option>`).join("")}</select></label>` +
      `<button class="go" onclick="applyRename(${t})">Save</button><button onclick="shut()">Cancel</button>`,
  );
}
function pickCan(t) {
  const x = S.log.find((e) => e.t == t);
  if (!x) return;
  $("rb").value = x.brand;
  $("rf").value = x.flavour;
}
function applyRename(t, sure) {
  const from = S.log.find((x) => x.t == t),
    to = sure || { brand: tidy($("rb").value), flavour: tidy($("rf").value) };
  if (!from || !to.brand) return note("Add the brand.");
  const a = fkey(from),
    b = fkey(to),
    hit = (e) => !e.pw && (fkey(e) == a || fkey(e) == b);
  if (!sure && a != b && drinks().some((e) => fkey(e) == b))
    return ask(`Merge into ${to.brand} ${to.flavour}?`, () => applyRename(t, to), "Merge");
  const was = { brand: from.brand, flavour: from.flavour },
    prev = JSON.stringify(S),
    name = to.brand + " " + to.flavour,
    old = new Set(S.log.filter(hit).map((e) => e.brand + " " + e.flavour));
  const rating = S.rate[name] || [...old].map((k) => S.rate[k]).find(Boolean);
  for (const k of old) delete S.rate[k];
  if (rating) S.rate[name] = rating;
  const cover = coverOf(to) || S.log.filter(hit).map(coverOf).find(Boolean);
  if (cover) {
    for (const e of S.log.filter(hit)) delete S.cover[oldKey(e)];
    delete S.cover[a];
    S.cover[b] = cover;
  }
  for (const e of S.log) if (hit(e)) Object.assign(e, to);
  for (const c of [...Object.values(S.codes || {}), ...Object.values(S.customBarcodes || {})]) if ([a, b].includes(fkey(c))) Object.assign(c, to);
  for (const k of Object.keys(S.seen)) {
    const p = k.split("|"),
      i = p.length == 4 ? 1 : 0;
    if ((i && p[0] != "0") || ![a, b].includes(fkey({ brand: p[i], flavour: p[i + 1] || "" }))) continue;
    p[i] = to.brand.toLowerCase();
    p[i + 1] = to.flavour.toLowerCase();
    const n = p.join("|");
    if (n == k) continue;
    S.seen[n] = [...(S.seen[n] || []), ...S.seen[k]].reduce(addRef, []);
    delete S.seen[k];
  }
  pruneMeta();
  shut();
  const open = form?.t == t ? form : null;
  if (open)
    Object.assign(open, to, { count: val("cans") ? num("cans") : open.count, each: val("each") ? num("each") : open.each, per: val("per") ? num("per") : open.per, price: val("price") ? num("price") : open.price, zero: readZero(), when: val("date") });
  keep();
  view();
  offerUndo("Renamed to " + name, prev);
  const undo = $("undo")?.onclick;
  if (open && undo)
    $("undo").onclick = () => {
      Object.assign(open, was);
      undo();
    };
}
