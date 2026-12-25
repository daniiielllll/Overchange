const STARTER = [
  { brand: "Red Bull", flavours: ["Original", "Watermelon", "Tropical"] },
  { brand: "Hell", flavours: ["Classic", "Watermelon", "Apple"] },
  { brand: "Kong Strong", flavours: ["Classic", "Tropical", "Cassis"] },
];
const lines = () => S.lines ?? STARTER.map((x) => ({ ...x, flavours: [...x.flavours] }));
const have = (had, brand, f) => had.has(norm(brand) + "|" + norm(f));
function zeroStreak() {
  const g = group(
      drinks().filter((e) => e.cans),
      (e) => dayOf(e),
    ),
    good = Object.keys(g)
      .filter((d) => g[d].every((e) => zeroOf(e) === true))
      .sort();
  let run = 0,
    best = 0,
    prev;
  for (const d of good) {
    run = prev && Math.round((Date.parse(d) - Date.parse(prev)) / 864e5) == 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return [prev && Math.round((Date.parse(day(Date.now())) - Date.parse(prev)) / 864e5) < 2 ? run : 0, best];
}
function valueFinds() {
  let low = null,
    finds = 0;
  for (const e of drinks()) {
    if (!(e.price > 0 && e.per > 0)) continue;
    const v = e.price / e.per;
    if (!low) low = { v, e };
    else if (v < low.v - 1e-9) {
      low = { v, e };
      finds++;
    }
  }
  return { low, finds };
}
function badgeList() {
  const had = new Set(drinks().map(fkey)),
    n = had.size,
    z = zeroStreak()[1],
    v = valueFinds();
  return [
    ...[10, 25, 50].map((t) => ({
      id: "u" + t,
      name: t + " flavours",
      note: `${Math.min(n, t)}/${t} unique`,
      done: n >= t,
    })),
    ...[3, 7, 30].map((t) => ({
      id: "z" + t,
      name: t + " days zero sugar",
      note: `best ${Math.min(z, t)}/${t}`,
      done: z >= t,
    })),
    { id: "value", name: "Bargain hunter", note: "Beat your best price per mg", done: v.finds > 0 },
    ...lines().map((l) => {
      const k = l.flavours.filter((f) => have(had, l.brand, f)).length;
      return {
        id: "line:" + norm(l.brand),
        name: l.brand + " line",
        note: l.flavours.map((f) => (have(had, l.brand, f) ? "✓ " : "○ ") + f).join(" · "),
        done: !!l.flavours.length && k == l.flavours.length,
      };
    }),
  ];
}
let lastLow = null;
function checkBadges() {
  if (bad) return;
  const first = !S.badges;
  S.badges ??= {};
  const fresh = badgeList().filter((b) => b.done && !S.badges[b.id]),
    v = valueFinds(),
    low = v.low?.v ?? null;
  const better = lastLow != null && low != null && low < lastLow - 1e-9 && v.low.e.t > Date.now() - 864e5;
  lastLow = low;
  for (const b of fresh) S.badges[b.id] = Date.now();
  if (first || fresh.length) keep();
  if (first) return;
  const msg = [...fresh.map((b) => "Badge unlocked: " + b.name), ...(better ? ["New best price per mg"] : [])].join(
    " · ",
  );
  if (msg) cheer(msg);
}
function badgeView() {
  const l = badgeList(),
    v = valueFinds().low;
  return (
    backBtn("Today") +
    "<h2>Badges</h2>" +
    l
      .map((b) => {
        const on = b.done || S.badges?.[b.id];
        return `<div class="item badge ${on ? "got" : ""}"><span style="flex:1"><b>${esc(b.name)}</b><br><small>${esc(b.note)}</small></span><b>${on ? "Unlocked" : "Locked"}</b></div>`;
      })
      .join("") +
    (v
      ? `<div class="card">${row("Best value", (v.v * 100).toFixed(2) + " " + cur() + " per 100 mg") + row("Drink", esc(v.e.brand + " " + v.e.flavour))}</div>`
      : "") +
    `<h2>Brand lines</h2><p><small>Set which flavours make a line complete. Leave flavours empty to remove a line.</small></p><label>Brand<input id="lb"></label><label>Flavours, separated by commas<input id="lf"></label><p><button class="go" onclick="saveLine()">Save line</button></p>` +
    lines()
      .map((x, i) => `<button onclick="editLine(${i})">Edit ${esc(x.brand)}</button>`)
      .join("")
  );
}
function editLine(i) {
  const l = lines()[i];
  $("lb").value = l.brand;
  $("lf").value = l.flavours.join(", ");
}
function saveLine() {
  const brand = val("lb"),
    flavours = val("lf")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  if (!brand) return note("Type the brand.");
  S.lines = lines().filter((x) => norm(x.brand) != norm(brand));
  if (flavours.length) S.lines.push({ brand, flavours });
  else delete S.badges?.["line:" + norm(brand)];
  keep();
  view();
}
