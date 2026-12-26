/* The one place colours are defined: themes, accents, AMOLED, and the contrast rules. */
const THEMES = {
  "Frost White": ["f4f6f8", "ffffff", "14171c", "59616d", "14171c", "ffffff", "c9d1da"],
  Black: ["0c0e11", "1a1e24", "f2f5f8", "a5aebb", "7dff4f", "0c0e11", "39414c"],
  Mango: ["fff3df", "ffffff", "2b1800", "76521f", "b85200", "ffffff", "f0cf9c"],
  Pink: ["fdf0f5", "ffffff", "300a1c", "80485f", "c2185b", "ffffff", "efc2d4"],
  Blue: ["eaf5fd", "ffffff", "06243d", "40627d", "0a66b7", "ffffff", "bcdaf0"],
  "Red Bull Original": ["0b1f5e", "15307d", "ffffff", "c3cdea", "ffcc00", "0b1f5e", "5a6db0", "db0a40"],
  "Red Bull Watermelon": ["8c0f22", "a8172d", "ffffff", "ffd3d8", "ffffff", "a8172d", "d9606f", "7ac943"],
  "Red Bull Tropical": ["f7cf1d", "fff4bf", "1c1800", "5c5000", "0b1f5e", "ffffff", "d6ad00", "db0a40"],
  "Hell Classic": ["0b0a0a", "1a1415", "ffffff", "c9b8ba", "e3111e", "ffffff", "4a2227", "e3111e"],
  "Hell Watermelon": ["0f2417", "193622", "f0fff4", "a8cdb3", "ff6b7d", "1a0508", "3d6b4b"],
  "Hell Apple": ["f1fbe4", "ffffff", "17280a", "4f6638", "3d7a0f", "ffffff", "c4e39a"],
  "Kong Classic": ["0d0d0d", "1c1c1c", "ffffff", "c2b4b4", "ff2a2a", "14050a", "5a1a1a"],
  "Kong Tropical": ["fff1c9", "fffaf0", "2a1400", "74501c", "b84a00", "ffffff", "f2c66d", "1f9d55"],
  "Kong Cassis": ["1c0b33", "2c1450", "f6efff", "c6b0e6", "b06cff", "14051f", "53308a"],
};
const ACCENTS = {
  "Theme colour": "",
  "Neon green": "7dff4f",
  "Ice white": "eaf6ff",
  Mango: "ffa21f",
  "Electric blue": "2f9bff",
};
const channels = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => {
  const [r, g, b] = channels(h).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (a, b, t) =>
  channels(a)
    .map((v, i) =>
      Math.round(v + (channels(b)[i] - v) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
/* Nudges a colour towards another until it can be read on every given background. */
function readable(c, backs, min, toward) {
  for (let i = 0; i <= 10; i++) {
    const m = mix(c, toward, i / 10);
    if (backs.every((b) => ratio(m, b) >= min)) return m;
  }
  return toward;
}
function colors() {
  let [bg, card, fg, mute, a, on, line, stripe] = THEMES[S.theme] || THEMES["Frost White"];
  if (S.amoled) {
    [bg, card, fg, mute, line] = ["000000", "0e0e10", "f5f7fa", "b6bec9", "2c2f36"];
    if (lum(a) < 0.18) a = readable(a, [card], 4.5, "ffffff");
  }
  const picked = ACCENTS[S.accent];
  if (picked) {
    a = picked;
    stripe = picked;
  }
  a = readable(a, [card, bg], 3, fg);
  mute = readable(mute, [card, bg], 4.5, fg);
  if (ratio(on, a) < 4.5) on = ratio("0c0e11", a) > ratio("ffffff", a) ? "0c0e11" : "ffffff";
  return { bg, card, fg, mute, a, on, line, stripe: stripe || a };
}
function applyTheme() {
  const root = document.documentElement,
    c = colors();
  for (const k in c) root.style.setProperty("--" + k, "#" + c[k]);
  root.style.colorScheme = lum(c.bg) > 0.4 ? "light" : "dark";
}
function setTheme(n) {
  S.theme = n;
  keep();
  view();
}
function themeList() {
  return (
    '<div class="themes">' +
    Object.entries(THEMES)
      .map(([n, c]) => {
        const box = `background:#${c[1]}`;
        return `<button onclick="setTheme('${n}')" style="background:#${c[0]};color:#${c[2]};border-color:#${c[S.theme == n ? 4 : 6]}">${n}${S.theme == n ? " ✓" : ""}<span style="${box};border-top:3px solid #${c[7] || c[4]}"><b style="border-bottom:3px solid #${c[4]}">Today</b><b class="mg" style="color:#${c[4]}">240 mg</b>Cans 2 · 750 ml</span><span style="background:#${c[4]};color:#${c[5]}">Add can</span></button>`;
      })
      .join("") +
    "</div>"
  );
}
function lookSettings(part) {
  const select = (label, key, options, current) =>
      `<label>${label}<select onchange="setLook('${key}',this.value)">${options.map(([v, n]) => `<option value="${v}" ${v == current ? "selected" : ""}>${n}</option>`).join("")}</select></label>`,
    onOff = [
      ["1", "On"],
      ["", "Off"],
    ];
  if (part == "look")
    return (
    select(
      "AMOLED black",
      "amoled",
      [
        ["", "Off"],
        ["1", "On"],
      ],
      S.amoled ? "1" : "",
    ) +
    select(
      "Accent colour",
      "accent",
      Object.keys(ACCENTS).map((n) => [n, n]),
      S.accent || "Theme colour",
    ) +
    select(
      "Widget style",
      "wstyle",
      ["Solid", "Outline", "Clear"].map((n) => [n, n]),
      S.wstyle || "Solid",
    )
    );
  const strength = S.haptic === false ? "" : S.strong ? "2" : "1",
    vibration = select("Vibration", "haptic", [["", "Off"], ["1", "Normal"], ["2", "Strong"]], strength),
    sound = select("Pop-fizz sound", "sound", onOff, S.sound === false ? "" : "1");
  // iPhone browsers cannot vibrate
  return sound + (window.ocWeb && !navigator.vibrate ? "" : vibration);
}
function setLook(key, v) {
  if (key == "haptic") {
    S.haptic = !!v;
    S.strong = v == "2";
    keep();
    view();
    return buzz("log"); // a sample of the new strength
  }
  S[key] = ["amoled", "sound", "haptic"].includes(key) ? !!v : v;
  keep();
  view();
}
/* Widgets, tiles, system bars and the launcher icon follow what the page is showing. */
let lastLook = "";
function pushLook() {
  const look = JSON.stringify({
    theme: String(S.theme || ""),
    style: S.wstyle || "Solid",
    sound: S.sound !== false,
    haptic: S.haptic !== false,
    strong: !!S.strong,
    colors: colors(),
    top: widgetTop(),
  });
  if (look != lastLook && window.App?.look) {
    lastLook = look;
    App.look(look);
  }
}
/* Widget buttons: a chosen drink per button, or automatic (most logged, then starters). */
const WIDGET_STARTERS = [["Original", "Red Bull"], ["Tropical", "Red Bull"], ["Apple", "Hell"]].map(([flavour, brand]) => ({ brand, flavour, each: 250, per: 80, price: 0 }));
const sameCan = (a, b) => norm(a.brand) == norm(b.brand) && norm(a.flavour) == norm(b.flavour);
const pins = () => [0, 1, 2].map((i) => S.pins?.[i] || null);
/* Always three, so a chosen drink stays on its own button. */
function widgetTop() {
  const chosen = pins(),
    taken = chosen.filter(Boolean),
    spare = [...top3(), ...WIDGET_STARTERS].filter((d, i, all) => !taken.some((p) => sameCan(p, d)) && all.findIndex((x) => sameCan(x, d)) == i);
  return chosen.map((p) => p || spare.shift());
}
function widgetSettings() {
  if (window.ocWeb) return "";
  const now = widgetTop(),
    chosen = pins();
  return (
    "<h2>Widget buttons</h2><p><small>Tap a button to choose its drink.</small></p>" +
    now.map((d, i) => `<button class="pin" onclick="editPin(${i})">Button ${i + 1}: ${esc(d.brand + " " + d.flavour)}${chosen[i] ? "" : " (automatic)"}</button>`).join("")
  );
}
/* Your own drinks first, then the built-in list; one entry per name and size. */
let pinChoices = [];
function editPin(i) {
  const all = [...drinks().map(template).reverse(), ...Object.values(catalog()).map((d) => ({ ...d, price: 0 }))];
  pinChoices = Object.values(Object.fromEntries(all.reverse().map((d) => [norm(d.brand) + "|" + norm(d.flavour) + "|" + d.each, d]))).sort((a, b) =>
    (a.brand + a.flavour).localeCompare(b.brand + b.flavour),
  );
  const d = widgetTop()[i],
    field = (id, label, value, mode = "text") => `<label>${label}<input id="${id}" inputmode="${mode}" value="${esc(value)}"></label>`;
  sheet(
    `<p><b>Button ${i + 1}</b></p><label>Pick a drink<select onchange="fillPin(this.value)"><option value="">Choose one, or type below</option>${pinChoices.map((c, n) => `<option value="${n}">${esc(`${c.brand} ${c.flavour} · ${c.each} ml`)}</option>`).join("")}</select></label>` +
      field("pb", "Brand", d.brand) + field("pf", "Flavour", d.flavour) + field("pe", "ml per can", d.each, "numeric") + field("pm", "mg caffeine per can", d.per, "decimal") + field("pp", "Price per can", d.price || "", "decimal") +
      `<button class="go" onclick="savePin(${i})">Save</button><button onclick="setPin(${i},null)">Use automatic</button><button onclick="shut()">Cancel</button>`,
  );
}
function fillPin(n) {
  const d = pinChoices[n];
  if (n === "" || !d) return;
  for (const [id, value] of [["pb", d.brand], ["pf", d.flavour], ["pe", d.each], ["pm", d.per], ["pp", d.price || ""]]) $(id).value = value;
}
function savePin(i) {
  const brand = val("pb"),
    flavour = val("pf"),
    each = num("pe"),
    per = num("pm");
  if (!brand || !each || !per) return note("Add the brand, can size and caffeine.");
  const known = pinChoices.find((c) => sameCan(c, { brand, flavour }) && c.each == each);
  setPin(i, { brand, flavour, each, per, price: num("pp"), zero: known?.zero ?? (diet(flavour) ? true : null), code: known?.code });
}
function setPin(i, drink) {
  S.pins = pins();
  S.pins[i] = drink;
  keep();
  shut();
  view();
}
