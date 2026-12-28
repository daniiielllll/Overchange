/* Recap ranges. span: month | year | semester | century | custom */
const iso = (utc) => new Date(utc).toISOString().slice(0, 10);
const utcOf = (k) => Date.parse(k + "T00:00Z");
const caffeine = (mg) => (Math.round(mg) >= 1000 ? +(mg / 1000).toFixed(2) + " g" : Math.round(mg) + " mg");
function recapRange() {
  const y = P.getFullYear(),
    m = P.getMonth(),
    between = (title, from, to) => ({ title, from, to, list: inRange(from, to) }),
    months = (title, a, n) => between(title, day(new Date(y, a, 1)), day(new Date(y, a + n, 0))),
    none = (title, hint) => ({ title, list: [], hint });
  if (span == "year") return months(String(y), 0, 12);
  if (span == "semester") return months(`Semester ${m < 6 ? 1 : 2} · ${y}`, m < 6 ? 0 : 6, 6);
  if (span == "century") {
    const log = [...S.log].sort((a, b) => a.t - b.t);
    let cans = 0;
    const i = log.findIndex((e) => (cans += e.cans) >= 99.999);
    if (i < 0) return none("100th can", `${fmt(cans)} of 100 cans so far.`);
    const list = log.slice(0, i + 1);
    return { title: "100th can", from: dayOf(list[0]), to: dayOf(list.at(-1)), list };
  }
  if (span == "custom") {
    const days = S.log.map(dayOf).sort(),
      from = rangeFrom || days[0] || day(Date.now()),
      to = rangeTo || day(Date.now());
    if (from > to) return none("From–to", "The start date is after the end date.");
    return between(`${nice(from)} – ${nice(to)}`, from, to);
  }
  return months(P.toLocaleString(locale(), { month: "long", year: "numeric" }), m, 1);
}
/* Chart bars by day, week, month or year, depending on the length, with dated ticks. */
function buckets(l, from, to) {
  const days = Math.round((utcOf(to) - utcOf(from)) / 864e5) + 1,
    date = (k, o) => new Date(utcOf(k)).toLocaleDateString(locale(), { ...o, timeZone: "UTC" }),
    monthNo = (k) => +k.slice(0, 4) * 12 + +k.slice(5, 7) - 1;
  const by = days <= 31 ? "DAY" : days <= 186 ? "WEEK" : monthNo(to) - monthNo(from) < 24 ? "MONTH" : "YEAR";
  const index = (k) =>
    by == "DAY" || by == "WEEK"
      ? Math.floor((utcOf(k) - utcOf(from)) / 864e5 / (by == "DAY" ? 1 : 7))
      : by == "MONTH"
        ? monthNo(k) - monthNo(from)
        : +k.slice(0, 4) - +from.slice(0, 4);
  const values = Array(index(to) + 1).fill(0);
  for (const e of l) values[index(dayOf(e))] += e.mg;
  const n = values.length,
    every = by == "MONTH" && n <= 12;
  const at = every ? values.map((_, i) => i) : [...new Set([0, 1, 2, 3, 4].map((i) => Math.round((i * (n - 1)) / 4)))];
  const label = (i) => {
    if (by == "DAY" || by == "WEEK") return date(iso(utcOf(from) + i * (by == "DAY" ? 1 : 7) * 864e5), { day: "numeric", month: "short" });
    if (by == "YEAR") return String(+from.slice(0, 4) + i);
    const no = monthNo(from) + i;
    return date(`${Math.floor(no / 12)}-${String((no % 12) + 1).padStart(2, "0")}-01`, every ? { month: n > 6 ? "narrow" : "short" } : { month: "short", year: "2-digit" });
  };
  return { by, values, ticks: at.map((i) => ({ i, label: label(i) })) };
}
/* The share card, drawn in the colours of the active theme. shape: "story" (9:16), "portrait" (4:5) or "square" (1:1). */
function recap(range, shape = cardShape, preview = false) {
  const l = range.list,
    story = shape == "story",
    tallCard = shape == "portrait",
    stack = story || tallCard,
    c = document.createElement("canvas"),
    g = c.getContext("2d"),
    t = colors(),
    W = 1080,
    H = story ? 1920 : tallCard ? 1350 : 1080;
  // one value per shape: story, portrait, square
  const pick = (s, p, q) => (story ? s : tallCard ? p : q);
  c.width = W;
  c.height = H;
  const hex = (x) => "#" + x;
  const box = (x, y, w, h, r, fill, edge) => {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.stroke();
    }
  };
  const text = (s, x, y, size, col, max = 920, al = "left", weight = 700) => {
    g.fillStyle = hex(col);
    g.font = `${weight} ${size}px system-ui, sans-serif`;
    g.textAlign = al;
    // shrink a long line before letting the canvas squeeze it
    const wide = g.measureText(tr(String(s))).width;
    if (wide > max) g.font = `${weight} ${Math.round(size * Math.max(0.65, max / wide))}px system-ui, sans-serif`;
    g.fillText(tr(String(s)), x, y, max);
  };
  const card = (x, y, w, h) => box(x, y, w, h, 36, hex(t.card), hex(t.line));

  g.fillStyle = hex(t.bg);
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, 800);
  glow.addColorStop(0, hex(t.a) + "40");
  glow.addColorStop(1, hex(t.a) + "00");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  box(0, 0, W, 14, 0, hex(t.stripe));

  const head = pick(130, 90, 72);
  text("Overcharge", 64, head, 34, t.mute);
  text("WRAPPED", W - 64, head, 34, t.a, 300, "right", 800);
  text(range.title, 64, pick(240, 180, 146), pick(76, 66, 58), t.fg, 950, "left", 800);

  const cans = fmt(sum(l, "cans"));
  let run = 0,
    best = 0,
    prev = 0;
  for (const d of [...new Set(l.filter((e) => e.cans).map(dayOf))].sort()) {
    run = Date.parse(d) - prev == 864e5 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = Date.parse(d);
  }
  const top = pick(290, 220, 180),
    avail = H - top - 48,
    favs = Object.values(group(l.filter((e) => !e.pw), fkey))
      .sort((a, b) => sum(b, "cans") - sum(a, "cans"))
      .slice(0, pick(3, 1, 0)),
    favH = favs.length ? 100 + favs.length * 90 : 0,
    boxH = Math.min(avail - (favH ? favH + 24 : 0), 1000),
    tall = boxH - 440,
    spare = avail - boxH - (favH ? favH + 24 : 0),
    cardTop = top + spare / 2,
    base = cardTop + 170 + tall;
  card(48, cardTop, 984, boxH);
  text(`${cans} ${cans == 1 ? "can" : "cans"} · ${L("best streak", "serie maximă")}: ${best}`, 100, cardTop + 70, 36, t.mute, 880, "left", 400);
  const chart = buckets(l, range.from, range.to),
    step = 880 / chart.values.length,
    max = Math.max(1, ...chart.values);
  text("CAFFEINE BY " + chart.by, 100, cardTop + 126, 26, t.mute);
  chart.values.forEach((v, i) => {
    const h = v ? Math.max(16, (v / max) * (tall - 40)) : 8;
    box(100 + i * step, base - h, step * 0.68, h, 8, hex(v ? t.a : t.line));
  });
  const ends = [chart.ticks[0], chart.ticks.at(-1)];
  text(ends[0].label, 100, base + 46, 26, t.mute, 200);
  text(ends[1].label, 980, base + 46, 26, t.mute, 200, "right");
  [
    [volume(sum(l, "ml")), "quantity"],
    [caffeine(sum(l, "mg")), "caffeine"],
    [money(sum(l, "cost")), "spent"],
  ].forEach(([v, name], i) => {
    const x = 100 + i * 298;
    box(x, base + 90, 282, 150, 24, hex(t.bg), hex(t.line));
    text(v, x + 141, base + 162, 48, t.fg, 250, "center", 800);
    text(name, x + 141, base + 208, 28, t.mute, 250, "center", 400);
  });
  if (favH) {
    const y = cardTop + boxH + 24;
    card(48, y, 984, favH);
    text(L("TOP FLAVOURS", "AROME DE TOP"), 100, y + 64, 26, t.mute);
    favs.forEach((f, i) => {
      text(`${f[0].brand} ${f[0].flavour}`.trim(), 100, y + 138 + i * 90, 40, t.fg, 700);
      text(`${fmt(sum(f, "cans"))}×`, 980, y + 138 + i * 90, 40, t.a, 150, "right", 800);
    });
  }
  // on screen, end right under the last card so the buttons follow it; the shared image keeps its ratio
  const end = Math.min(H, Math.ceil(cardTop + boxH + (favH ? favH + 24 : 0) + 32));
  if (preview && end < H) {
    const cut = document.createElement("canvas");
    cut.width = W;
    cut.height = end;
    cut.getContext("2d").drawImage(c, 0, 0);
    return cut.toDataURL("image/png");
  }
  return c.toDataURL("image/png");
}
function shareWrapped() {
  const range = recapRange();
  if (!range.from || !range.to || !range.list.length) return note("No drinks in those dates.");
  App.share(recap(range).split(",")[1]);
}
function myCode(plain) {
  const all = Object.values(
      Object.fromEntries(drinks().map((e) => [fkey(e), (e.brand + " " + e.flavour).slice(0, 50)])),
    ),
    f = [];
  const packed = !plain && window.App?.compress?.(JSON.stringify({ c: all.length, f: all }));
  if (packed) return "VOLTLOG2:" + packed;
  let size = 0;
  for (const n of all) {
    size += new TextEncoder().encode(n).length + 3;
    if (size > 1100) break;
    f.push(n);
  }
  return "VOLTLOG1:" + JSON.stringify({ c: all.length, f });
}
function compare() {
  const png = window.App?.qr?.(myCode()) || window.App?.qr?.(myCode(true));
  sheet(
    `<p>You have <b>${flavourCount()}</b> unique ${word(flavourCount(), "flavour")}. Let your friend scan this.</p>${png ? `<img class="qr" alt="Your Overcharge code" src="data:image/png;base64,${png}">` : "<p>The code could not be drawn.</p>"}<button class="go" onclick="shut();App.scan('qr')">Scan friend's code</button><button onclick="shut()">Close</button>`,
  );
}
function friend(code) {
  if (code.startsWith(FRIEND_PREFIX)) return friendSnapshotScanned(code);
  try {
    const body = code.slice(9),
      x = JSON.parse(code.startsWith("VOLTLOG2:") ? App.decompress(body) : body);
    if (!Number.isInteger(x.c) || x.c < 0 || !Array.isArray(x.f)) throw 0;
    const mine = new Set(drinks().map((e) => norm(e.brand + e.flavour))),
      theirs = x.f.map(String),
      new_ = theirs.filter((n) => !mine.has(norm(n))),
      n = mine.size;
    sheet(
      `<h2>${n == x.c ? "It’s a tie" : n > x.c ? "You lead" : "Your friend leads"}</h2>${row("Your flavours", n) + row("Friend’s flavours", x.c) + (theirs.length == x.c ? row("You both had", theirs.length - new_.length) : "")}${new_.length ? `<p>To try: ${esc(new_.slice(0, 10).join(", "))}</p>` : ""}<button onclick="shut()">Close</button>`,
    );
  } catch (e) {
    note("That is not an Overcharge code.");
  }
}

/* ---- Friend compare v2: saved snapshots. The basic code above stays as the simple fallback. ----
   buildFriendSnapshot() is the one exchange format:
   { v: 2, friendId, nickname, lastUpdated, currency, all: {cans, mg, cost}, recent: {…last 30 days},
     brands: [[brandKey, name]], flavourCount, flavours: [[brandKey, flavourKey, name, cans]] } */
const FRIEND_PREFIX = "OCF2:",
  FRIEND_ID = /^[\w-]{1,64}$/,
  CODE_LIMIT = 1200; // keeps the QR readable from another phone's screen
function myProfile() {
  if (!S.me?.id || !FRIEND_ID.test(S.me.id)) {
    S.me = { id: randomId(), name: "" };
    keep();
  }
  return S.me;
}
function buildFriendSnapshot(now = Date.now()) {
  const me = myProfile(),
    totals = (l) => ({ cans: fmt(sum(l, "cans")), mg: Math.round(sum(l, "mg")), cost: fmt(sum(l, "cost")) }),
    keys = (e) => (e.brandKey != null ? e : keysOf(e.brand, e.flavour));
  const byFlavour = Object.values(group(drinks(), (e) => keys(e).brandKey + "|" + keys(e).flavourKey))
    .map((l) => {
      const e = l.at(-1);
      return [keys(e).brandKey, keys(e).flavourKey, `${e.brand} ${e.flavour}`.trim().slice(0, 50), fmt(sum(l, "cans")), rateOf(e)];
    })
    .sort((a, b) => b[3] - a[3]);
  const brands = new Map(drinks().map((e) => [keys(e).brandKey, e.brand.trim().slice(0, 30)]));
  return {
    v: 2,
    friendId: me.id,
    nickname: me.name,
    lastUpdated: now,
    currency: S.cur || "lei",
    all: totals(S.log),
    recent: totals(S.log.filter((e) => e.t > now - 30 * 864e5 && e.t <= now)),
    brands: [...brands],
    flavourCount: byFlavour.length,
    month: day(new Date(now)).slice(0, 7),
    fresh: newThisMonth(now),
    flavours: byFlavour,
  };
}
/* Drops the least drunk flavours until the code fits; flavourCount still says how many there are. */
function friendCode(snap = buildFriendSnapshot()) {
  for (let n = snap.flavours.length; ; n -= Math.max(1, Math.ceil(n / 10))) {
    const packed = App.compress(JSON.stringify({ ...snap, flavours: snap.flavours.slice(0, Math.max(0, n)) }));
    if (!packed) return "";
    if (packed.length + FRIEND_PREFIX.length <= CODE_LIMIT) return FRIEND_PREFIX + packed;
    if (n <= 0) return "";
  }
}
/* Anything from another phone is checked and copied field by field. null if it is not a snapshot. */
function parseSnapshot(json) {
  try {
    const x = JSON.parse(json),
      num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0),
      str = (v, n) => String(v ?? "").slice(0, n),
      totals = (o) => ({ cans: num(o.cans), mg: num(o.mg), cost: num(o.cost) });
    if (x.v !== 2 || !FRIEND_ID.test(x.friendId) || !(x.lastUpdated > 0) || isNaN(new Date(x.lastUpdated))) return null;
    const flavours = x.flavours.slice(0, 1000).map((f) => [str(f[0], 60), str(f[1], 80), str(f[2], 50), num(f[3]), Math.min(10, num(f[4]))]);
    return {
      v: 2,
      friendId: x.friendId,
      nickname: str(x.nickname, 30),
      lastUpdated: x.lastUpdated,
      currency: ["lei", "€", "$", "£", "Ft"].includes(x.currency) ? x.currency : "lei",
      all: totals(x.all),
      recent: totals(x.recent),
      brands: x.brands.slice(0, 300).map((b) => [str(b[0], 60), str(b[1], 30)]),
      flavourCount: Math.max(flavours.length, Math.floor(num(x.flavourCount))),
      flavours,
      month: str(x.month, 7),
      fresh: num(x.fresh),
    };
  } catch (e) {
    return null;
  }
}
const savedFriends = () => (Array.isArray(S.friends) ? S.friends : []).filter((f) => FRIEND_ID.test(f?.friendId) && parseSnapshot(f.snapshotJson));
/* A rescan updates the numbers and keeps the name you gave them; an older code never replaces a newer one. */
function saveFriend(snap) {
  const old = savedFriends().find((f) => f.friendId === snap.friendId);
  if (old && old.lastUpdated > snap.lastUpdated) return old;
  const f = { friendId: snap.friendId, nickname: old?.nickname || snap.nickname || "Friend", custom: !!old?.custom, lastUpdated: snap.lastUpdated, snapshotJson: JSON.stringify(snap) };
  S.friends = [...savedFriends().filter((x) => x.friendId !== f.friendId), f];
  keep();
  return f;
}
function friendSnapshotScanned(code) {
  let snap = null;
  try {
    if (code.length < 5000) snap = parseSnapshot(App.decompress(code.slice(FRIEND_PREFIX.length)));
  } catch (e) {}
  if (!snap) return note("That is not an Overcharge code.");
  if (snap.friendId === S.me?.id) return note("That is your own code.");
  showFriend(saveFriend(snap).friendId);
}
function compareSnapshots(mine, theirs) {
  const map = (s) => new Map(s.flavours.map((f) => [f[0] + "|" + f[1], f[2]])),
    a = map(mine),
    b = map(theirs),
    brandsA = new Set(mine.brands.map((x) => x[0])),
    brandsB = new Set(theirs.brands.map((x) => x[0])),
    union = new Set([...brandsA, ...brandsB]).size,
    both = [...brandsA].filter((k) => brandsB.has(k)).length;
  return {
    shared: [...a].filter(([k]) => b.has(k)).map((x) => x[1]),
    onlyMine: [...a].filter(([k]) => !b.has(k)).map((x) => x[1]),
    onlyTheirs: [...b].filter(([k]) => !a.has(k)).map((x) => x[1]),
    brandPct: union ? Math.round((both / union) * 100) : 0,
    partial: theirs.flavourCount > theirs.flavours.length,
  };
}
function showFriend(id) {
  const f = savedFriends().find((x) => x.friendId === id);
  if (!f) return friendsSheet();
  const theirs = parseSnapshot(f.snapshotJson),
    mine = buildFriendSnapshot(),
    d = compareSnapshots(mine, theirs);
  const period = (title, a, b) =>
    `<h2>${title}</h2>` +
    row("Cans (you / friend)", `${fmt(a.cans)} / ${fmt(b.cans)}`) +
    row("Caffeine (you / friend)", `${caffeine(a.mg)} / ${caffeine(b.mg)}`) +
    row("Spent (you / friend)", `${money(a.cost)} / ${money(b.cost, theirs.currency)}`);
  const list = (title, l) => `<details><summary>${title}: ${l.length}</summary><p>${l.map(esc).join(", ") || "none"}</p></details>`;
  sheet(
    `<div id="fd" class="md"><button class="backbtn" aria-label="${L("Back", "Înapoi")}" onclick="${typeof CLOUD_PRE != "undefined" && id.startsWith(CLOUD_PRE) ? "liveFriends()" : "friendsSheet()"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7"/></svg></button><div class="mhead"><h2>${esc(f.nickname)}</h2></div><small>Their numbers are from ${nice(day(theirs.lastUpdated))}.</small>` +
      row("Brand overlap", d.brandPct + "%") +
      `<small>Brands you both had, out of all brands either of you had.</small>` +
      list("Shared flavours", d.shared) +
      list("Only yours", d.onlyMine) +
      list("Only theirs", d.onlyTheirs) +
      bothRated(mine, theirs) +
      (d.partial ? `<p><small>Their code held ${theirs.flavours.length} of ${theirs.flavourCount} flavours, so some listed as only yours may be shared.</small></p>` : "") +
      period("Last 30 days", mine.recent, theirs.recent) +
      period("All time", mine.all, theirs.all) +
      `<label>Nickname<input maxlength="30" value="${esc(f.nickname)}" onchange="renameFriend('${f.friendId}',this.value)"></label><button onclick="forgetFriend('${f.friendId}')">Remove friend</button></div>`,
  );
}
function bothRated(mine, theirs) {
  const key = (f) => f[0] + "|" + f[1],
    yours = new Map(theirs.flavours.map((f) => [key(f), f[4]]));
  const both = mine.flavours.filter((f) => f[4] && yours.get(key(f))).map((f) => [f[2], f[4], yours.get(key(f))]);
  both.sort((a, b) => Math.abs(b[1] - b[2]) - Math.abs(a[1] - a[2]));
  const line = ([n, a, b]) => row(esc(n), `${L("you", "tu")} ★ ${a / 2} · ${L("friend", "prieten")} ★ ${b / 2}${a == b ? "" : ` · ${L("disagree", "diferit")}`}`);
  return `<details><summary>${L("Rated by both", "Notate de amândoi")}: ${both.length}</summary>${both.map(line).join("") || `<p>${L("No cans rated by both yet.", "Încă nicio doză notată de amândoi.")}</p>`}</details>`;
}
/* Cans a friend rated S that are not in my log. */
function friendPicks() {
  const key = (f) => f[0] + "|" + f[1],
    had = new Set(buildFriendSnapshot().flavours.map(key)),
    wished = new Set((S.wish || []).map((w) => wishName(w).toLowerCase())),
    picks = new Map();
  for (const friend of savedFriends())
    for (const f of parseSnapshot(friend.snapshotJson)?.flavours || [])
      if (f[4] >= 9 && !had.has(key(f)) && !wished.has(f[2].toLowerCase())) picks.set(key(f), [f[2], friend.nickname]);
  if (!picks.size) return "";
  return `<div class="card"><h2>${L("Friends rated these S", "Prietenii le-au pus la S")}</h2>${[...picks.values()].slice(0, 5).map(([n, who]) => `<div class="item"><span style="flex:1">${esc(n)} <small>${esc(who)}</small></span><button data-n="${esc(n)}" onclick="(S.wish ??= []).push(this.dataset.n);keep();view()">${L("Add", "Adaugă")}</button></div>`).join("")}</div>`;
}
function renameFriend(id, name) {
  const f = savedFriends().find((x) => x.friendId === id);
  if (!f || !name.trim()) return;
  f.nickname = name.trim().slice(0, 30);
  f.custom = !!f.nickname;
  keep();
}
function forgetFriend(id) {
  ask(
    "Remove this friend?",
    () => {
      S.friends = savedFriends().filter((f) => f.friendId !== id);
      keep();
      friendsSheet();
    },
    "Remove",
  );
}
function friendsSheet() {
  const rows = savedFriends()
    .sort((a, b) => b.lastUpdated - a.lastUpdated)
    .map((f) => `<button onclick="showFriend('${f.friendId}')">${esc(f.nickname)} · ${nice(day(f.lastUpdated))}</button>`)
    .join("");
  sheet(
    `<h2>Saved friends</h2>${rows || "<p>No friends saved yet. Scan a friend’s card to add one.</p>"}<button class="go" onclick="shut();App.scan('qr')">Scan friend's code</button><button onclick="myCard()">Show my friend card</button><button onclick="shut()">Close</button>`,
  );
}
function myCard() {
  const code = friendCode(),
    png = code && window.App?.qr?.(code);
  sheet(
    `<label>Your name<input maxlength="30" value="${esc(myProfile().name)}" onchange="S.me.name=this.value.trim().slice(0,30);keep();myCard()"></label>${png ? `<p>Your friend scans this to save your numbers. It includes your totals and spending.</p><img class="qr" alt="Your friend card" src="data:image/png;base64,${png}">` : "<p>The code could not be drawn.</p>"}${code ? `<button onclick="copyCard()">Copy my card</button>` : ""}<button onclick="friendsSheet()">Back</button>`,
  );
}
function copyCard() {
  navigator.clipboard?.writeText(friendCode()).then(
    () => note("Copied."),
    () => note("Could not copy code."),
  ) ?? note("Could not copy code.");
}
/* Tier list and monthly challenge. Tiers come from the 1–10 ratings. */
const tierOf = (r) => (r >= 9 ? "S" : r >= 7 ? "A" : r >= 5 ? "B" : "C");
function newThisMonth(now = Date.now()) {
  const d = new Date(now),
    start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  return Object.values(group(drinks(), fkey)).filter((l) => Math.min(...l.map((e) => e.t)) >= start).length;
}
const gameButtons = () => `<div class="two"><button onclick="tierSheet()">${L("Tier list", "Clasament pe niveluri")}</button><button onclick="challengeSheet()">${L("Challenge", "Provocare")}</button></div>`;
function tierSheet(id = "") {
  const friends = savedFriends(),
    friend = friends.find((f) => f.friendId == id);
  const mine = Object.values(group(drinks(), fkey)).map((l) => {
    const name = `${l.at(-1).brand} ${l.at(-1).flavour}`;
    return { name: name.trim().slice(0, 50), r: rateOf(l.at(-1)) };
  });
  const own = new Map(mine.map((x) => [x.name.toLowerCase(), x.r]));
  const list = friend ? parseSnapshot(friend.snapshotJson).flavours.map((f) => ({ name: f[2], r: f[4] })) : mine;
  const rows = ["S", "A", "B", "C"].map((t) => {
    const items = list.filter((x) => x.r && tierOf(x.r) == t).sort((a, b) => b.r - a.r).map((x) => {
      const me = friend && own.get(x.name.toLowerCase());
      return `<div>${esc(x.name)} <small>★ ${x.r / 2}${me ? ` · ${L("you", "tu")}: ${tierOf(me)}` : ""}</small></div>`;
    });
    return `<div class="card"><h2>${t}</h2>${items.join("") || "<small>–</small>"}</div>`;
  });
  const options = friends.map((f) => `<option value="${esc(f.friendId)}" ${f.friendId == id ? "selected" : ""}>${esc(f.nickname)}</option>`).join("");
  sheet(`<select onchange="tierSheet(this.value)"><option value="">${L("My list", "Lista mea")}</option>${options}</select>` + rows.join("") +
    `<p><small>S 4.5–5 ★ · A 3.5–4 ★ · B 2.5–3 ★ · C 0.5–2 ★. ${L("Rate a can in Collection to place it.", "Notează o doză în Colecție ca să apară.")}</small></p><button onclick="shut()">${L("Close", "Închide")}</button>`);
}
function challengeSheet() {
  const month = day(new Date()).slice(0, 7);
  const players = [{ name: L("You", "Tu"), n: newThisMonth() }, ...savedFriends().map((f) => {
    const s = parseSnapshot(f.snapshotJson);
    return { name: f.nickname, n: s.month == month ? s.fresh : 0 };
  })].sort((a, b) => b.n - a.n);
  sheet(`<h2>${L("New flavours this month", "Arome noi luna aceasta")}</h2>` +
    players.map((p, i) => `<div class="item"><b>${i + 1}.</b><span style="flex:1">${esc(p.name)}</span><b>${p.n}</b></div>`).join("") +
    (players.length < 2 ? `<p>${L("Add a friend from the friends button to compete.", "Adaugă un prieten ca să concurați.")}</p>` : "") +
    `<button onclick="shut()">${L("Close", "Închide")}</button>`);
}
function challengeCard() {
  const now = new Date(),
    month = day(now).slice(0, 7),
    start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const mine = Object.values(group(drinks(), fkey)).filter((l) => Math.min(...l.map((e) => e.t)) >= start).length;
  const players = [{ name: L("You", "Tu"), n: mine }, ...savedFriends().map((f) => {
    const s = parseSnapshot(f.snapshotJson);
    return { name: f.nickname, n: s.month == month ? s.fresh || 0 : 0 };
  })].sort((a, b) => b.n - a.n);
  return `<div class="card"><b>${L("New flavours this month", "Arome noi luna aceasta")}</b>` +
    players.map((p, i) => `<div class="r"><span>${i + 1}. ${esc(p.name)}</span><b>${p.n}</b></div>`).join("") + "</div>";
}
/* The challenge shows on the first visit to Friends each day, and only when there is someone to compete with. */
function challengeOnce(hasFriends) {
  const today = day(new Date());
  if (!hasFriends || (!window.challengeOpen && localStorage.getItem("oc-challenge") == today)) return "";
  window.challengeOpen = true;
  localStorage.setItem("oc-challenge", today);
  return challengeCard();
}
