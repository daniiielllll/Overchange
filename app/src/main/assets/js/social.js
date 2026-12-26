function period() {
  return S.log.filter((e) => dayOf(e).startsWith(day(P).slice(0, whole ? 4 : 7)));
}
/* The share card, drawn in the colours of the chosen theme. */
function recap(l) {
  const c = document.createElement("canvas"),
    g = c.getContext("2d"),
    t = colors(),
    W = 1080,
    H = 1350;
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

  text("Overcharge", 64, 92, 34, t.mute);
  text("WRAPPED", W - 64, 92, 34, t.a, 300, "right", 800);
  text(whole ? String(P.getFullYear()) : P.toLocaleString(locale(), { month: "long", year: "numeric" }), 64, 180, 72, t.fg, 950, "left", 800);

  // total cans, with caffeine per day (or per month) beside it
  card(48, 220, 984, 370);
  const cans = fmt(sum(l, "cans"));
  text(cans, 100, 450, 220, t.a, 380, "left", 800);
  text(cans == 1 ? "can" : "cans", 108, 520, 44, t.mute);
  const n = whole ? 12 : new Date(P.getFullYear(), P.getMonth() + 1, 0).getDate(),
    bars = Array(n).fill(0);
  for (const e of l) bars[+dayOf(e).slice(whole ? 5 : 8, whole ? 7 : 10) - 1] += e.mg;
  const top = Math.max(1, ...bars),
    step = 480 / n;
  text(whole ? "CAFFEINE BY MONTH" : "CAFFEINE BY DAY", 504, 290, 24, t.mute);
  bars.forEach((v, i) => {
    const h = v ? Math.max(14, (v / top) * 210) : 8;
    box(504 + i * step, 530 - h, step * 0.68, h, 8, hex(v ? t.a : t.line));
  });

  [
    [volume(sum(l, "ml")), "quantity"],
    [(sum(l, "mg") / 1000).toFixed(2) + " g", "caffeine"],
    [money(sum(l, "cost")), "spent"],
  ].forEach(([v, name], i) => {
    const x = 48 + i * 336;
    card(x, 614, 312, 180);
    text(v, x + 156, 710, 62, t.fg, 270, "center", 800);
    text(name, x + 156, 758, 30, t.mute, 270, "center");
  });

  const fav = Object.values(group(l.filter((e) => !e.pw), fkey)).sort((a, b) => sum(b, "cans") - sum(a, "cans"))[0];
  card(48, 818, 984, 214);
  box(80, 850, 12, 150, 6, hex(t.stripe));
  text("#1 FLAVOUR", 124, 874, 28, t.a);
  text(fav ? fav[0].flavour || fav[0].brand : "None yet", 124, 948, 68, t.fg, 860, "left", 800);
  if (fav) text(`${fav[0].brand} · ${fmt(sum(fav, "cans"))} ${sum(fav, "cans") == 1 ? "can" : "cans"}`, 124, 998, 34, t.mute, 860);

  const peak = peakDay(l);
  card(48, 1056, 984, 214);
  box(80, 1088, 12, 150, 6, hex(t.stripe));
  text("PEAK DAY", 124, 1112, 28, t.a);
  const when = peak && new Date(peak[0] + "T12:00").toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
  text(peak ? when : "None yet", 124, 1186, 60, t.fg, 860, "left", 800);
  if (peak) text(`${fmt(sum(peak[1], "cans"))} ${sum(peak[1], "cans") == 1 ? "can" : "cans"} · ${Math.round(sum(peak[1], "mg"))} mg caffeine`, 124, 1236, 34, t.mute, 860);

  text(`${new Set(l.filter((e) => !e.pw).map(fkey)).size} different ${word(new Set(l.filter((e) => !e.pw).map(fkey)).size, "flavour")}`, W / 2, 1318, 30, t.mute, 900, "center");
  return c.toDataURL("image/png");
}
function shareWrapped() {
  App.share(recap(period()).split(",")[1]);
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
