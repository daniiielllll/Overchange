/* Each line lists the flavour to show, then the label names that also count for it. */
const LINES = [
  { brand: "Hell", flavours: [["Classic", "original"], ["Strong"], ["Apple"]] },
  {
    brand: "Monster",
    flavours: [["White", "ultra white"], ["Classic", "original", "green"], ["Bad Apple", "juiced bad apple"]],
  },
  { brand: "Red Bull", flavours: [["Original", "classic"], ["Watermelon", "red edition watermelon"], ["Zero"]] },
];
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
/* Exact numeric price parser (supports dot or comma decimals, rejects non-finite/blank). */
function numPrice(e) {
  const raw = typeof e?.price === "string" ? e.price.replace(",", ".").trim() : e?.price;
  if (raw === "" || raw == null || typeof raw === "boolean") return NaN;
  const v = Number(raw);
  return Number.isFinite(v) ? v : NaN;
}
function isFullCan(e) {
  const p = e?.part == null || e?.part === "" ? 1 : Number(e.part);
  return p === 1;
}
/* One spelling per brand and flavour, so "Hell 20th Anniversary" still counts as Hell. */
const KNOWN_BRANDS = { "red bull": "redbull", redbull: "redbull", monster: "monster", hell: "hell", kong: "kong", burn: "burn", rockstar: "rockstar" };
const badgeWords = (t) => fold(String(t ?? "")).replace(/[^a-z0-9]+/g, " ").trim();
function brandKey(b) {
  const w = badgeWords(b) + " ",
    hit = Object.keys(KNOWN_BRANDS).find((k) => w.startsWith(k + " "));
  return hit ? KNOWN_BRANDS[hit] : norm(w.replace(/\b(energy|drink)\b/g, ""));
}
const flavourKey = (f) =>
  norm(badgeWords(f).replace(/\b(\d+(st|nd|rd|th)?|anniversary|aniversar[ae]?|limited|limitat[ae]?|edition|editie)\b/g, ""));
const bfKey = (e) => brandKey(e.brand) + "|" + flavourKey(e.flavour);
const lineHas = (list, brand, names) => {
  const bk = brandKey(brand);
  return list.some((e) => {
    if (brandKey(e.brand) !== bk) return false;
    const fk = flavourKey(e.flavour),
      fw = badgeWords(e.flavour);
    return names.some((n) => {
      if (!diet(n) && diet(e.flavour)) return false;
      const nk = flavourKey(n);
      return (fk && nk && fk === nk) || has(fw, badgeWords(n));
    });
  });
};
const TIERS = ["Bronze", "Silver", "Gold", "Platinum"];
const TIER_COLORS = ["", "#cd7f32", "#c0c7d1", "#eab308", "#67e8f9"];
/* Yearly windows (MM-DD) or fixed date windows (YYYY-MM-DD). Add a row to add a seasonal badge. */
const SEASONS = [
  { id: "spring", icon: "🌱", name: "Spring Fizz", startsAt: "03-01", endsAt: "03-31", need: 5 },
  { id: "summer", icon: "☀️", name: "Summer Charge", startsAt: "06-01", endsAt: "08-31", need: 15 },
  { id: "spooky", icon: "🎃", name: "Spooky Sip", startsAt: "10-25", endsAt: "11-01", need: 1 },
  { id: "winter", icon: "❄️", name: "Winter Charge", startsAt: "12-01", endsAt: "01-06", need: 5 },
];
/* Most drinks logged inside one window; a MM-DD window may run into the next year. */
function seasonCount(list, s) {
  if (s.startsAt.length === 10 && s.endsAt.length === 10)
    return list.filter((e) => {
      const d = dayOf(e);
      return d >= s.startsAt && d <= s.endsAt;
    }).length;
  const years = {};
  for (const e of list) {
    const d = dayOf(e),
      md = d.slice(5),
      wraps = s.startsAt > s.endsAt;
    if (!(wraps ? md >= s.startsAt || md <= s.endsAt : md >= s.startsAt && md <= s.endsAt)) continue;
    const y = +d.slice(0, 4) - (wraps && md <= s.endsAt ? 1 : 0);
    years[y] = (years[y] || 0) + 1;
  }
  return Math.max(0, ...Object.values(years));
}
function longestStreak(list) {
  let run = 0,
    best = 0,
    prev;
  for (const d of [...new Set(list.map(dayOf))].sort()) {
    run = prev && Math.round((Date.parse(d) - Date.parse(prev)) / 864e5) == 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}
/* Lines for brands that are not listed, once three distinct flavours of one are logged. */
function autoLines(list) {
  const listed = new Set(LINES.map((l) => brandKey(l.brand)));
  return Object.entries(group(list, (e) => brandKey(e.brand))).flatMap(([k, l]) => {
    if (!k || listed.has(k)) return [];
    const byKey = new Map();
    for (const e of l) {
      const fk = flavourKey(e.flavour);
      if (fk && !byKey.has(fk)) byKey.set(fk, String(e.flavour).trim());
    }
    const found = [...byKey.values()];
    if (found.length < 3) return [];
    const label =
      l
        .map((e) => String(e.brand || "").trim())
        .filter(Boolean)
        .sort((a, b) => a.length - b.length)[0] || k;
    return [
      {
        id: "set:" + k,
        icon: "🏆",
        name: label + " line",
        have: found.length,
        max: 1,
        note: found.map((f) => "✓ " + f).join(" · "),
        done: true,
      },
    ];
  });
}
function badgeList() {
  const list = drinks(),
    count = (test) => list.filter(test).length,
    hour = (e) => new Date(e.t).getHours(),
    badge = (id, icon, name, how, have, need) => ({
      id,
      icon,
      name,
      have,
      max: need,
      note: need > 1 ? `${how} (${Math.min(have, need)}/${need})` : how,
      done: have >= need,
    });
  const tiered = (id, icon, name, how, have, steps) => {
    const tier = steps.filter((n) => have >= n).length;
    const next = steps[tier] ?? steps[steps.length - 1];
    return {
      id,
      icon,
      name,
      tier,
      have,
      max: next,
      note: `${how}${tier ? " · " + TIERS[tier - 1] : ""} (${Math.min(have, next)}/${next})`,
      done: tier > 0,
    };
  };
  /* [cheap, fancy] price limits per currency symbol */
  const [cheap, fancy] = { lei: [4, 10], "€": [1, 3], $: [1.5, 4], "£": [1, 3], Ft: [350, 900] }[S.cur || "lei"] || [4, 10];
  return [
    badge("night", "🦉", "Night Owl", "Log a can between midnight and 4 AM", count((e) => hour(e) < 4), 1),
    badge("early", "🌅", "Before the Rooster", "Log a can between 4 and 7 AM", count((e) => hour(e) >= 4 && hour(e) < 7), 1),
    badge("monday", "🗓️", "Monday Survivor", "Log a can on 4 different Mondays", new Set(list.map(dayOf).filter((d) => new Date(d + "T12:00").getDay() == 1)).size, 4),
    tiered("cans", "🥫", "Can Counter", "Total cans logged", Math.floor(sum(list, "cans")), [5, 10, 25, 50]),
    tiered("streak", "🔥", "On a Roll", "Days logged in a row", longestStreak(list), [1, 3, 7, 30]),
    tiered("brands", "🧭", "Brand Tourist", "Different brands", new Set(list.map((e) => brandKey(e.brand)).filter(Boolean)).size, [1, 2, 3, 5]),
    tiered("lab", "🧪", "Lab Rat", "Different flavours", new Set(list.filter((e) => flavourKey(e.flavour)).map(bfKey)).size, [5, 15, 30, 60]),
    badge("loyal", "💍", "It's Official", "Log the same flavour 10 times", Math.max(0, ...Object.values(group(list, fkey)).map((l) => l.length)), 10),
    badge("half", "✌️", "Half Measures", "Log 5 cans at 25% or 50%", count((e) => Number(e.part) > 0 && Number(e.part) <= 0.5), 5),
    badge(
      "pocket",
      "🪙",
      "Pocket Change",
      `Log a full can that cost ${money(cheap)} or less`,
      count((e) => {
        const p = numPrice(e);
        return p > 0 && p <= cheap && isFullCan(e);
      }),
      1,
    ),
    badge(
      "fancy",
      "🎩",
      "Fancy Sip",
      `Log a can that cost ${money(fancy)} or more`,
      count((e) => {
        const p = numPrice(e);
        return p >= fancy;
      }),
      1,
    ),
    badge("ghost", "👻", "Sugar Ghost", "7 drinking days in a row, all zero sugar", zeroStreak()[1], 7),
    badge("break", "😴", "Who Needs It?", "3 days in a row without a drink", longestBreak(list), 3),
    ...SEASONS.map((x) => badge(x.id, x.icon, x.name, `Log ${x.need} between ${x.startsAt} and ${x.endsAt}`, seasonCount(list, x), x.need)),
    ...autoLines(list),
    ...LINES.map((l) => {
      const got = l.flavours.map((names) => lineHas(list, l.brand, names));
      return {
        id: "set:" + brandKey(l.brand),
        icon: "🏆",
        name: l.brand + " line",
        have: got.filter(Boolean).length,
        max: l.flavours.length,
        note: l.flavours.map((names, i) => (got[i] ? "✓ " : "○ ") + names[0]).join(" · "),
        done: got.every(Boolean),
      };
    }),
  ];
}
/* Respect Animations setting (.still class / state flags / reduced-motion preference). */
const motionOff = () =>
  document.documentElement.classList.contains("still") ||
  document.body.classList.contains("still") ||
  S.anim === false ||
  S.animations === false ||
  S.motion === false ||
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
/* The unlock pop-up toast. Several unlocks at once share one, so they never stack. */
let partyTimer;
function celebrate(list) {
  if (!list?.length) return;
  buzz("badge");
  window.App?.feedback?.(S.sound !== false, false);
  document.getElementById("party")?.remove();
  clearTimeout(partyTimer);
  const still = motionOff();
  const el = document.createElement("div");
  el.id = "party";
  if (still) el.className = "still";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  const confetti = still
    ? ""
    : Array.from(
        { length: 36 },
        (_, i) =>
          `<i style="left:${(i * 37) % 100}%;background:${["var(--a)", "#ffd23f", "#ff5d8f", "#4cc9f0"][i % 4]};animation-delay:${(i % 12) * 0.07}s"></i>`,
      ).join("");
  const icons =
    list.length > 1
      ? list
          .slice(0, 4)
          .map((b) => b.icon)
          .join(" ")
      : list[0].icon;
  const names = list
    .map((b) => esc(b.tier ? `${b.name} · ${TIERS[b.tier - 1]}` : b.name))
    .join("<br>");
  el.innerHTML =
    confetti +
    `<div><small>${list.length > 1 ? list.length + " badges unlocked" : "Badge unlocked"}</small><b class="medal${list.length > 1 ? " multi" : ""}">${icons}</b><p>${names}</p><small>Tap to close</small></div>`;
  const close = () => {
    clearTimeout(partyTimer);
    el.remove();
  };
  el.onclick = close;
  document.body.appendChild(el);
  partyTimer = setTimeout(close, 4500);
}
const badgeKeyOf = (b) => (b.tier > 1 ? b.id + ":" + b.tier : b.id);
let lastLow = null;
function checkBadges() {
  if (bad) return;
  const first = !S.badges;
  S.badges ??= {};
  const all = badgeList();
  let stale = false;
  for (const id of Object.keys(S.badges))
    if (strict(id) && !all.some((b) => b.id == id && b.done)) {
      delete S.badges[id];
      stale = true;
    }
  const fresh = all.filter((b) => b.done && !S.badges[badgeKeyOf(b)]),
    v = valueFinds(),
    low = v.low?.v ?? null;
  const better = lastLow != null && low != null && low < lastLow - 1e-9 && v.low.e.t > Date.now() - 864e5;
  lastLow = low;
  for (const b of fresh) S.badges[badgeKeyOf(b)] = Date.now();
  if (first || fresh.length || stale) keep();
  if (first) return;
  if (fresh.length) celebrate(fresh);
  if (better) cheer("New best price per mg");
}
/* Checked against the log every time, so a wrong unlock from an older version disappears. */
const strict = (id) =>
  id == "pocket" || id == "fancy" || id.startsWith("pocket:") || id.startsWith("fancy:") || id.startsWith("set:");
let badgeFilter = "All";
/* Canvas/bitmap PNG badge card helpers. */
const cardHex = (v, fb) => {
  const s = String(v || fb || "").trim();
  return s.startsWith("#") ? s : "#" + s;
};
function hexRgb(h) {
  let c = cardHex(h, "14171c").slice(1);
  if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  const n = parseInt(c.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [20, 23, 28];
}
const rgba = (h, a) => {
  const [r, g, b] = hexRgb(h);
  return `rgba(${r},${g},${b},${a})`;
};
function contrastInk(h) {
  const [r, g, b] = hexRgb(h).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.42 ? "#111318" : "#ffffff";
}
function roundRectPath(g, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}
function wrapLines(g, str, maxW, maxLines) {
  const wordsArr = String(str || "").split(/\s+/).filter(Boolean);
  if (!wordsArr.length) return [];
  const lines = [];
  let cur = wordsArr[0];
  for (let i = 1; i < wordsArr.length; i++) {
    const next = cur + " " + wordsArr[i];
    if (g.measureText(next).width <= maxW) {
      cur = next;
    } else {
      lines.push(cur);
      cur = wordsArr[i];
      if (lines.length === maxLines - 1) {
        if (i + 1 < wordsArr.length) cur += " " + wordsArr.slice(i + 1).join(" ");
        break;
      }
    }
  }
  lines.push(cur);
  return lines;
}
function shareBadgePng(c, filename) {
  const dataUrl = c.toDataURL("image/png");
  if (window.App?.share) {
    window.App.share(dataUrl.split(",")[1]);
    return;
  }
  if (c.toBlob && navigator.canShare) {
    c.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: "Overcharge" }).catch(() => {});
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = filename;
        a.click();
      }
    }, "image/png");
    return;
  }
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
function badgeCard(id) {
  const b = badgeList().find((x) => x.id == id);
  if (!b) return;
  const on = b.done || (!strict(b.id) && !!S.badges?.[b.id]);
  if (!on) return;
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  if (!g) return;
  const t = colors(),
    bg = cardHex(t.bg, "f4f6f8"),
    card = cardHex(t.card, "ffffff"),
    fg = cardHex(t.fg, "14171c"),
    mute = cardHex(t.mute, "59616d"),
    themeAccent = cardHex(t.a, "14171c"),
    accent = b.tier ? TIER_COLORS[b.tier] : themeAccent,
    W = 1080;
  c.width = c.height = W;

  // Theme-matched background + subtle accent glow
  g.fillStyle = bg;
  g.fillRect(0, 0, W, W);
  const bgGlow = g.createRadialGradient(W / 2, 0, 80, W / 2, 0, 920);
  bgGlow.addColorStop(0, rgba(themeAccent, 0.22));
  bgGlow.addColorStop(1, rgba(bg, 0));
  g.fillStyle = bgGlow;
  g.fillRect(0, 0, W, W);

  // Outer rounded card
  roundRectPath(g, 56, 56, W - 112, W - 112, 56);
  g.fillStyle = card;
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = accent;
  g.stroke();

  // Subtle inner hairline
  roundRectPath(g, 82, 82, W - 164, W - 164, 40);
  g.lineWidth = 2;
  g.strokeStyle = rgba(fg, 0.08);
  g.stroke();

  // Medallion halo behind badge icon
  const cy = 435;
  const halo = g.createRadialGradient(W / 2, cy, 40, W / 2, cy, 240);
  halo.addColorStop(0, rgba(accent, 0.28));
  halo.addColorStop(1, rgba(accent, 0));
  g.fillStyle = halo;
  g.beginPath();
  g.arc(W / 2, cy, 240, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = rgba(accent, 0.14);
  g.beginPath();
  g.arc(W / 2, cy, 162, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = rgba(accent, 0.45);
  g.stroke();

  g.textAlign = "center";
  g.textBaseline = "middle";

  // Header
  g.fillStyle = mute;
  g.font = "800 30px system-ui, sans-serif";
  g.fillText("OVERCHARGE", W / 2, 148, W - 220);

  g.fillStyle = accent;
  g.font = "700 24px system-ui, sans-serif";
  const loc = typeof locale === "function" ? locale() : "en-GB";
  g.fillText(tr("Badge unlocked").toLocaleUpperCase(loc), W / 2, 200, W - 220);

  // Badge icon
  g.fillStyle = fg;
  g.font = "700 185px system-ui, sans-serif";
  g.fillText(b.icon, W / 2, cy + 8);

  // Badge name (wrapped up to 2 lines)
  g.fillStyle = fg;
  g.font = "800 68px system-ui, sans-serif";
  const titleLines = wrapLines(g, tr(b.name), W - 220, 2);
  const titleY = titleLines.length > 1 ? 656 : 678;
  titleLines.forEach((ln, i) => g.fillText(ln, W / 2, titleY + i * 74, W - 220));

  // Optional Tier pill
  let noteTop = titleLines.length > 1 ? 812 : 776;
  if (b.tier) {
    const label = tr(TIERS[b.tier - 1]).toLocaleUpperCase(loc);
    g.font = "800 28px system-ui, sans-serif";
    const pw = Math.max(190, g.measureText(label).width + 72);
    const ph = 54;
    const py = titleLines.length > 1 ? 768 : 744;
    roundRectPath(g, (W - pw) / 2, py, pw, ph, ph / 2);
    g.fillStyle = accent;
    g.fill();
    g.fillStyle = contrastInk(accent);
    g.fillText(label, W / 2, py + ph / 2 + 1);
    noteTop = py + ph + 54;
  }

  // Note (deduplicate redundant tier label on tiered PNG cards)
  const rawNote = b.tier ? b.note.replace(` · ${TIERS[b.tier - 1]}`, "") : b.note;
  const parts = rawNote.split(" · ");
  const noteParts =
    parts.length > 6
      ? [...parts.slice(0, 6).map(tr), tr(`+${parts.length - 6} more`)]
      : parts.map(tr);
  g.fillStyle = mute;
  g.font = "600 32px system-ui, sans-serif";
  const noteLines = wrapLines(g, noteParts.join(" · "), W - 240, 3);
  noteLines.forEach((ln, i) => g.fillText(ln, W / 2, noteTop + i * 42, W - 240));

  // Unlock date footer
  const ts = S.badges?.[badgeKeyOf(b)] || S.badges?.[b.id];
  if (ts) {
    const dt = new Date(ts).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" });
    g.fillStyle = rgba(mute, 0.85);
    g.font = "600 24px system-ui, sans-serif";
    g.fillText(dt, W / 2, 976, W - 220);
  }

  shareBadgePng(c, "overcharge-" + String(b.id).replace(/[^a-z0-9]+/gi, "-") + ".png");
}
function badgeView() {
  const all = badgeList();
  const l = all.map((b) => ({
    ...b,
    on: b.done || (!strict(b.id) && !!S.badges?.[b.id]),
  }));
  const n = l.filter((b) => b.on).length;
  const shown = l.filter((b) => badgeFilter == "All" || b.on == (badgeFilter == "Unlocked"));
  const cards = shown.length
    ? shown
        .map((b) => {
          const prog =
            b.max > 1
              ? `<div class="bar"><i style="width:${Math.min(100, (Math.max(0, b.have || 0) / b.max) * 100)}%"></i></div>`
              : "";
          const cls = `item badge ${b.on ? "got" : "locked"}${b.tier ? " t" + b.tier : ""}`;
          return `<div class="${cls}"><span class="icon">${b.icon}</span><span class="meta"><b>${esc(b.name)}</b><br><small>${esc(b.note)}</small>${prog}</span>${b.on ? `<button onclick="badgeCard('${esc(b.id)}')">Share</button>` : `<b class="state">Locked</b>`}</div>`;
        })
        .join("")
    : `<div class="card tally"><small>${badgeFilter == "Unlocked" ? "No unlocked badges yet." : "No locked badges."}</small></div>`;
  return (
    `<div class="sethead">${backBtn("Today")}<div><h2>Badges</h2><p>${L("Milestones you have unlocked", "Reușitele deblocate")}</p></div></div>` +
    `<div class="card hero tally"><span class="trophy">🏆</span><small>Badges unlocked</small><h1>${n} <i>of ${l.length}</i></h1><div class="bar"><i style="width:${l.length ? (n / l.length) * 100 : 0}%"></i></div></div>` +
    `<div class="chips">${["All", "Unlocked", "Locked"]
      .map(
        (f) =>
          `<button class="${f == badgeFilter ? "go" : ""}" aria-pressed="${f == badgeFilter}" onclick="badgeFilter='${f}';view()">${f}</button>`,
      )
      .join("")}</div>` +
    cards
  );
}
