/* Each line lists the flavour to show, then the label names that also count for it. */
const LINES = [
  { brand: "Hell", flavours: [["Classic", "original"], ["Strong"], ["Apple"]] },
  {
    brand: "Monster",
    flavours: [["White", "ultra white"], ["Classic", "original", "green"], ["Bad Apple", "juiced bad apple"]],
  },
  { brand: "Red Bull", flavours: [["Original", "classic"], ["Watermelon", "red edition watermelon"], ["Zero"]] },
];
const lineHas = (list, brand, names) =>
  list.some((e) => norm(e.brand).startsWith(norm(brand)) && names.some((n) => norm(n) == norm(e.flavour)));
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
/* Longest run of whole days without a drink, counting the one still going. */
function longestBreak(list) {
  const days = [...new Set(list.map(dayOf))].sort();
  if (!days.length) return 0;
  days.push(day(Date.now()));
  return Math.max(0, ...days.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(days[i])) / 864e5) - 1));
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
  const list = drinks(),
    count = (test) => list.filter(test).length,
    hour = (e) => new Date(e.t).getHours(),
    badge = (id, icon, name, how, have, need) => ({
      id,
      icon,
      name,
      note: need > 1 ? `${how} (${Math.min(have, need)}/${need})` : how,
      done: have >= need,
    });
  return [
    badge("night", "🦉", "Night Owl", "Log a can between midnight and 4 AM", count((e) => hour(e) < 4), 1),
    badge("early", "🌅", "Before the Rooster", "Log a can between 4 and 7 AM", count((e) => hour(e) >= 4 && hour(e) < 7), 1),
    badge("monday", "🗓️", "Monday Survivor", "Log a can on 4 different Mondays", new Set(list.map(dayOf).filter((d) => new Date(d + "T12:00").getDay() == 1)).size, 4),
    badge("brands", "🧭", "Brand Tourist", "Try 5 different brands", new Set(list.map((e) => norm(e.brand).replace(/energy$/, ""))).size, 5),
    badge("lab", "🧪", "Lab Rat", "Try 15 different flavours", new Set(list.map(fkey)).size, 15),
    badge("loyal", "💍", "It's Official", "Log the same flavour 10 times", Math.max(0, ...Object.values(group(list, fkey)).map((l) => l.length)), 10),
    badge("half", "✌️", "Half Measures", "Log 5 cans at 25% or 50%", count((e) => e.part && e.part <= 0.5), 5),
    badge("pocket", "🪙", "Pocket Change", `Log a full can that cost 4 ${cur()} or less`, count((e) => e.price > 0 && e.price <= 4 && (e.part ?? 1) == 1), 1),
    badge("fancy", "🎩", "Fancy Sip", `Log a can that cost 10 ${cur()} or more`, count((e) => e.price >= 10), 1),
    badge("ghost", "👻", "Sugar Ghost", "7 drinking days in a row, all zero sugar", zeroStreak()[1], 7),
    badge("break", "😴", "Who Needs It?", "3 days in a row without a drink", longestBreak(list), 3),
    ...LINES.map((l) => {
      const got = l.flavours.map((names) => lineHas(list, l.brand, names));
      return {
        id: "set:" + norm(l.brand),
        icon: "🏆",
        name: l.brand + " line",
        note: l.flavours.map((names, i) => (got[i] ? "✓ " : "○ ") + names[0]).join(" · "),
        done: got.every(Boolean),
      };
    }),
  ];
}
/* The unlock pop-up. Several unlocks at once share one, so they never stack. */
let partyTimer;
function celebrate(list) {
  buzz("badge");
  document.getElementById("party")?.remove();
  clearTimeout(partyTimer);
  const el = document.createElement("div");
  el.id = "party";
  el.setAttribute("role", "status");
  const confetti = Array.from(
    { length: 36 },
    (_, i) =>
      `<i style="left:${(i * 37) % 100}%;background:${["var(--a)", "#ffd23f", "#ff5d8f", "#4cc9f0"][i % 4]};animation-delay:${(i % 12) * 0.07}s"></i>`,
  ).join("");
  el.innerHTML =
    confetti +
    `<div><small>${list.length > 1 ? list.length + " badges unlocked" : "Badge unlocked"}</small><b class="medal">${list[0].icon}</b><p>${list.map((b) => esc(b.name)).join("<br>")}</p><small>Tap to close</small></div>`;
  el.onclick = () => el.remove();
  document.body.appendChild(el);
  partyTimer = setTimeout(() => el.remove(), 4500);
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
  if (fresh.length) celebrate(fresh);
  if (better) cheer("New best price per mg");
}
function badgeView() {
  const l = badgeList().map((b) => ({ ...b, on: b.done || !!S.badges?.[b.id] })),
    n = l.filter((b) => b.on).length,
    v = valueFinds().low;
  return (
    backBtn("Today") +
    "<h2>Badges</h2>" +
    `<div class="card tally"><b>${n}</b> of ${l.length} unlocked<div class="bar"><i style="width:${(n / l.length) * 100}%"></i></div></div>` +
    l
      .map(
        (b) =>
          `<div class="item badge ${b.on ? "got" : ""}"><span class="icon">${b.icon}</span><span style="flex:1"><b>${esc(b.name)}</b><br><small>${esc(b.note)}</small></span><b>${b.on ? "Unlocked" : "Locked"}</b></div>`,
      )
      .join("") +
    (v
      ? `<div class="card">${row("Best value", (v.v * 100).toFixed(2) + " " + cur() + " per 100 mg") + row("Drink", esc(v.e.brand + " " + v.e.flavour))}</div>`
      : "")
  );
}
