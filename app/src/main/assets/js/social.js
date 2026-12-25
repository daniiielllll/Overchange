function period() {
  return S.log.filter((e) => dayOf(e).startsWith(day(P).slice(0, whole ? 4 : 7)));
}
function recap(l) {
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.width = 1080;
  c.height = 1350;
  const neon = "#7dff4f",
    white = "#f2f5f8",
    mute = "#a5aebb";
  g.fillStyle = "#0c0e11";
  g.fillRect(0, 0, 1080, 1350);
  g.strokeStyle = neon;
  g.lineWidth = 8;
  g.strokeRect(30, 30, 1020, 1290);
  const text = (t, x, y, size, col, max = 940, al = "center") => {
    g.fillStyle = col;
    g.font = `bold ${size}px sans-serif`;
    g.textAlign = al;
    g.fillText(t, x, y, max);
  };
  text("ENERGY WRAPPED", 540, 130, 60, neon);
  text(
    whole ? String(P.getFullYear()) : P.toLocaleString("en", { month: "long", year: "numeric" }),
    540,
    200,
    44,
    white,
  );
  text(fmt(sum(l, "cans")), 540, 450, 240, neon);
  text("cans", 540, 520, 44, mute);
  [
    [(sum(l, "ml") / 1000).toFixed(2), "litres"],
    [(sum(l, "mg") / 1000).toFixed(2) + " g", "caffeine"],
    [sum(l, "cost").toFixed(2), (cur() == "lei" ? "RON" : cur()) + " spent"],
  ].forEach(([v, n], i) => {
    const x = 200 + i * 340;
    text(v, x, 670, 70, white, 310);
    text(n, x, 725, 34, mute, 310);
  });
  const fav = Object.values(
    group(
      l.filter((e) => !e.pw),
      fkey,
    ),
  ).sort((a, b) => sum(b, "cans") - sum(a, "cans"))[0]?.[0];
  const peak = peakDay(l);
  text("#1 FLAVOUR", 540, 870, 34, neon);
  text(fav ? fav.brand + " " + fav.flavour : "none yet", 540, 945, 62, white);
  text("PEAK DAY", 540, 1080, 34, neon);
  text(peak ? peak[0] : "none yet", 540, 1155, 62, white);
  if (peak)
    text(
      `${fmt(sum(peak[1], "cans"))} ${sum(peak[1], "cans") == 1 ? "can" : "cans"} · ${Math.round(sum(peak[1], "mg"))} mg`,
      540,
      1215,
      40,
      mute,
    );
  text("Overcharge", 540, 1290, 30, mute);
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
    `<p>You have <b>${flavourCount()}</b> unique flavours. Let your friend scan this.</p>${png ? `<img class="qr" alt="Your Overcharge code" src="data:image/png;base64,${png}">` : "<p>The code could not be drawn.</p>"}<button class="go" onclick="shut();App.scan('qr')">Scan friend's code</button><button onclick="shut()">Close</button>`,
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
