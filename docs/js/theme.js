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
  "Kong Tropical": ["06403a", "0b574f", "fff6dc", "b9ded3", "ffb627", "2a1400", "2a8a7a", "ff5d73"],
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
/* What the phone or browser says: light or dark, and the Android 12+ wallpaper colour. */
function system() {
  try {
    if (window.App?.system) return JSON.parse(App.system());
  } catch (e) {}
  return { dark: !!window.matchMedia?.("(prefers-color-scheme: dark)").matches };
}
const themeName = () => (S.theme == "Auto" ? (system().dark ? "Black" : "Frost White") : S.theme);
const isHex = (h) => /^[0-9a-f]{6}$/.test(h || "");
/* The four editable colours, always in this order in a theme code. */
const PARTS = ["bg", "border", "card", "button"];
const PART_NAMES = { bg: "Background", border: "Border", card: "Card", button: "Button" };
const validTheme = (t) => !!t && PARTS.every((k) => isHex(t[k]));
const themeCode = (t) => "OC1-" + PARTS.map((k) => t[k]).join("-");
/* Accepts a theme code or the same four colours as JSON. Returns null if anything is off. */
function parseTheme(text) {
  const raw = String(text || "").trim().toLowerCase();
  let t;
  if (raw.startsWith("{")) {
    try { t = JSON.parse(raw); } catch (e) { return null; }
  } else {
    const [tag, ...v] = raw.split("-");
    if (tag != "oc1" || v.length != 4) return null;
    t = Object.fromEntries(PARTS.map((k, i) => [k, v[i]]));
  }
  const out = Object.fromEntries(PARTS.map((k) => [k, String(t?.[k] || "").replace("#", "")]));
  return validTheme(out) ? out : null;
}
/* Text colours are worked out so they read on both the background and the cards. */
function customPalette({ bg, border, card, button }) {
  const worst = (c) => Math.min(ratio(c, bg), ratio(c, card));
  const fg = worst("14171c") > worst("f2f5f8") ? "14171c" : "f2f5f8";
  return [bg, card, fg, mix(fg, card, 0.3), button, "ffffff", border];
}
const palette = (name) => (name == "Custom" && validTheme(S.custom) ? customPalette(S.custom) : THEMES[name] || THEMES["Frost White"]);
const minutes = (t) => {
  const [h, m] = String(t).split(":").map(Number);
  return h * 60 + (m || 0);
};
/* Night hours may run past midnight. */
function nightNow(now = new Date()) {
  if (!S.night) return false;
  const from = minutes(S.nightFrom || "22:00"), to = minutes(S.nightTo || "07:00"), t = now.getHours() * 60 + now.getMinutes();
  return from <= to ? t >= from && t < to : t >= from || t < to;
}
function colors(name = themeName(), night = nightNow()) {
  if (night) return { bg: "000000", card: "0c0707", fg: "d8b4b4", mute: "a67f7f", a: "e5484d", on: "000000", line: "2b1416", stripe: "e5484d" };
  let [bg, card, fg, mute, a, on, line, stripe] = palette(name);
  if (S.amoled) {
    [bg, card, fg, mute, line] = ["000000", "0e0e10", "f5f7fa", "b6bec9", "2c2f36"];
    if (lum(a) < 0.18) a = readable(a, [card], 4.5, "ffffff");
  }
  // A custom button colour is shown exactly as chosen.
  if (name != "Custom") a = readable(a, [card, bg], 3, fg);
  mute = readable(mute, [card, bg], 4.5, fg);
  if (ratio(on, a) < 4.5) on = ratio("0c0e11", a) > ratio("ffffff", a) ? "0c0e11" : "ffffff";
  return { bg, card, fg, mute, a, on, line, stripe: stripe || a };
}
/* Every CSS colour for one theme. The app and the previews both use this, so they always match. */
function themeTokens(name = themeName(), c = colors(name, false)) {
  const light = lum(c.bg) > 0.4,
    lime = name == "Frost White" || name == "Black",
    pop = lime ? "c6f92b" : c.a,
    ink = light ? c.fg : c.card,
    inkfg = light ? c.card : c.fg;
  return { ...c, pop, popfg: lime ? "14171c" : c.on, ink, inkfg, poptext: readable(pop, [ink], 4.5, inkfg), edge: light ? c.fg : c.line };
}
function applyTheme() {
  const root = document.documentElement,
    t = themeTokens(themeName(), colors());
  for (const k in t) root.style.setProperty("--" + k, "#" + t[k]);
  root.style.colorScheme = lum(t.bg) > 0.4 ? "light" : "dark";
}
function setTheme(n) {
  S.theme = n;
  keep();
  view();
}
/* A miniature Today screen: header, tabs, caffeine card, week chart and Add can. */
const cssVars = (t) => Object.entries(t).map(([k, v]) => `--${k}:#${v}`).join(";");
const miniScreen = (t) =>
  `<span class="mini" style="${cssVars(t)}"><span class="mtabs"><i></i><i></i><i></i></span><span class="mhero"><small>${L("Caffeine today", "Cofeină azi")}</small><b>160<em>mg</em></b></span><span class="mbars">${[30, 55, 15, 70, 100, 40, 65].map((h, i) => `<i style="height:${h}%"${i == 6 ? ' class="now"' : ""}></i>`).join("")}</span><span class="mgo">${L("Add can", "Adaugă doză")}</span></span>`;
function previewCard(n, look = n) {
  const on = S.theme == n;
  return `<button class="preset" aria-pressed="${on}" onclick="setTheme('${n}')">${miniScreen(themeTokens(look))}<small>${n}${on ? " ✓" : ""}</small></button>`;
}
function themeList() {
  const auto = previewCard("Auto", system().dark ? "Black" : "Frost White");
  const own = validTheme(S.custom) ? previewCard("Custom") : "";
  return builder() + `<div class="card"><h2>${L("Theme presets", "Teme predefinite")}</h2><div class="two">${auto + own + Object.keys(THEMES).map((n) => previewCard(n)).join("")}</div></div>`;
}
/* The same miniature, drawn from four hand-picked colours. */
function themeBar(t) {
  const [bg, card, fg, mute, a, on, line] = customPalette(t),
    light = lum(bg) > 0.4,
    ink = light ? fg : card,
    inkfg = light ? card : fg;
  return `<div class="preset solo">${miniScreen({ bg, card, fg, mute, a, on, line, pop: a, popfg: ratio("0c0e11", a) > ratio("ffffff", a) ? "0c0e11" : "ffffff", ink, inkfg, poptext: readable(a, [ink], 4.5, inkfg) })}</div>`;
}
/* Custom theme builder. */
const draft = () => (validTheme(S.custom) ? S.custom : (({ bg, line, card, a }) => ({ bg, border: line, card, button: a }))(colors()));
function builder() {
  const d = draft();
  return `<div class="card"><h2>${L("Your theme", "Tema ta")}</h2>${themeBar(d)}<div class="two">${PARTS.map((k) => `<button onclick="editPart('${k}')"><span class="dot" style="background:#${d[k]}"></span>${PART_NAMES[k]}<br><small>#${d[k]}</small></button>`).join("")}</div><div class="two"><button onclick="shareTheme()">${L("Export code", "Exportă codul")}</button><button onclick="importTheme()">${L("Import code", "Importă codul")}</button></div></div>`;
}
function editPart(k) {
  const save = (hex) => {
    S.custom = { ...draft(), [k]: hex };
    S.theme = "Custom";
  };
  pickHex(PART_NAMES[k], draft()[k], save);
  const c = palette(system().dark ? "Black" : "Frost White"),
    b = document.createElement("button");
  b.textContent = L("Reset", "Resetează");
  b.onclick = () => {
    save({ bg: c[0], card: c[1], button: c[4], border: c[6] }[k]);
    keep();
    shut();
    view();
  };
  $("sheet").firstElementChild.append(b);
}
function shareTheme() {
  const code = themeCode(draft());
  sheet(`<label>Theme code<input readonly value="${code}" onfocus="this.select()"></label><button class="go" onclick="navigator.clipboard?.writeText('${code}').then(()=>note('Copied.'),()=>note('Hold the code to copy it.'))">Copy</button><button onclick="shut()">Close</button>`);
}
function importTheme() {
  sheet(`<label>${L("Paste a theme code", "Lipește un cod de temă")}<input id="tc" autocapitalize="off" oninput="previewCode()"></label><div id="tp"></div><button class="go" id="ta" disabled onclick="applyCode()">${L("Apply", "Aplică")}</button><button onclick="shut()">${L("Cancel", "Anulează")}</button>`);
}
function previewCode() {
  const t = parseTheme(val("tc"));
  $("ta").disabled = !t;
  $("tp").innerHTML = t ? themeBar(t) : val("tc") ? `<p>${L("That theme code is not valid.", "Codul de temă nu este valid.")}</p>` : "";
}
function applyCode() {
  const t = parseTheme(val("tc"));
  if (!t) return note("That theme code is not valid.");
  S.custom = t;
  S.theme = "Custom";
  keep();
  shut();
  view();
  note(L("Theme applied.", "Tema a fost aplicată."));
}
/* Hex picker: type a code, or drag red, green and blue. Android WebView has no built-in one. */
let pickDone;
function pickHex(title, start, done) {
  pickDone = done;
  const slider = (n, i) => `<label>${n}<input type="range" max="255" id="c${i}" value="${channels(start)[i]}" oninput="slid()"></label>`;
  sheet(`<p><b>${title}</b></p><div id="sw" class="swatch" style="background:#${start}"></div><label>Hex<input id="hx" maxlength="7" autocapitalize="off" value="#${start}" oninput="typed()"></label>${["Red", "Green", "Blue"].map(slider).join("")}<button class="go" onclick="saveHex()">Save</button><button onclick="shut()">Cancel</button>`);
}
function slid() {
  const h = [0, 1, 2].map((i) => Number($("c" + i).value).toString(16).padStart(2, "0")).join("");
  $("hx").value = "#" + h;
  $("sw").style.background = "#" + h;
}
function typed() {
  const h = val("hx").replace("#", "").toLowerCase();
  if (!isHex(h)) return;
  channels(h).forEach((v, i) => ($("c" + i).value = v));
  $("sw").style.background = "#" + h;
}
function saveHex() {
  const h = val("hx").replace("#", "").toLowerCase();
  if (!isHex(h)) return note("Use 6 characters, like #ff8800.");
  pickDone(h);
  keep();
  shut();
  view();
}
/* Follows the system theme and the night schedule while the app is open. */
function themeRefresh() {
  applyTheme();
  pushLook();
  if (!form && tab == "Settings" && setTab == "Themes" && !$("sheet").innerHTML) view();
}
window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", themeRefresh);
let wasNight = false;
setInterval(() => {
  if (nightNow() != wasNight) {
    wasNight = !wasNight;
    themeRefresh();
  }
}, 15000);
const sw = (label, on, fn) => `<label class="sw">${label}<input type="checkbox" role="switch" ${on ? "checked" : ""} onchange="${fn}"></label>`;
function lookSettings(part) {
  const select = (label, key, options, current) =>
      `<label>${label}<select onchange="setLook('${key}',this.value)">${options.map(([v, n]) => `<option value="${v}" ${v == current ? "selected" : ""}>${n}</option>`).join("")}</select></label>`,
    onOff = [
      ["1", "On"],
      ["", "Off"],
    ];
  if (part == "look")
    return (
      sw("AMOLED black", S.amoled, "setLook('amoled',this.checked?'1':'')") +
      sw("Animations", !S.still, "S.still=!this.checked;keep();view()") +
      sw("Night mode", S.night, "setLook('night',this.checked?'1':'')") +
      (S.night
        ? [["From", "nightFrom", "22:00"], ["Until", "nightTo", "07:00"]].map(([l, k, d]) => `<label>${l}<input type="time" value="${esc(S[k] || d)}" onchange="if(this.value)setLook('${k}',this.value)"></label>`).join("")
        : "")
    );
  if (part == "widget")
    return select("Widget style", "wstyle", ["Solid", "Outline", "Clear"].map((n) => [n, n]), S.wstyle || "Solid");
  const strength = S.haptic === false ? "" : S.strong ? "2" : "1",
    vibration = select("Vibration", "haptic", [["", "Off"], ["1", "Normal"], ["2", "Strong"]], strength),
    sound = sw("Pop-fizz sound", S.sound !== false, "setLook('sound',this.checked?'1':'')");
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
  S[key] = ["night", "amoled", "sound", "haptic"].includes(key) ? !!v : v;
  keep();
  view();
}
/* Widgets, tiles, system bars and the launcher icon follow what the page is showing. */
let lastLook = "";
function pushLook() {
  const look = JSON.stringify({
    theme: String(themeName() || ""),
    style: S.wstyle || "Solid",
    sound: S.sound !== false,
    haptic: S.haptic !== false,
    strong: !!S.strong,
    colors: themeTokens(themeName(), colors()),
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
    now.map((d, i) => `<button class="pin" onclick="editPin(${i})">Button ${i + 1}: ${esc(d.brand + " " + d.flavour)}${chosen[i] ? "" : " (automatic)"}</button>`).join("") +
    (chosen[2] ? "" : "<p><small>Automatic picks from your most-logged cans in the last 90 days, not simply the latest one.</small></p>")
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

/* The single widget preview: active theme plus widget style. */
function widgetPreview() {
  const style = S.wstyle || "Solid";
  return `<div style="background:${style == "Clear" ? "transparent" : "var(--bg)"};border:1px solid var(--${style == "Outline" ? "pop" : "line"});border-radius:18px;padding:10px;display:flex;gap:6px">${widgetTop().map((d) => `<span style="flex:1;min-width:0;text-align:center;overflow:hidden;background:var(--card);border-radius:12px;box-shadow:3px 3px 0 var(--pop);padding:10px 2px;margin:0 3px 3px 0;font-size:12px;font-weight:700">${esc(d.flavour)}</span>`).join("")}<span style="background:var(--pop);color:var(--popfg);border-radius:12px;padding:6px 14px;box-shadow:3px 3px 0 var(--line);margin:0 3px 3px 0;font-size:20px">+</span></div>`;
}
function widgetSettings() {
  if (window.ocWeb) return "";
  const now = widgetTop(),
    chosen = pins();
  return (
    "<h2>Widget buttons</h2><p><small>Tap a button to choose its drink.</small></p>" +
    now.map((d, i) => `<button class="pin" onclick="editPin(${i})">Button ${i + 1}: ${esc(d.brand + " " + d.flavour)}${chosen[i] ? "" : " (automatic)"}</button>`).join("") +
    (chosen[2] ? "" : "<p><small>Automatic picks from your most-logged cans in the last 90 days, not simply the latest one.</small></p>")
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

/* The single widget preview: active theme plus widget style. */
function widgetPreview() {
  const c = colors(),
    style = S.wstyle || "Solid",
    look = style == "Solid" ? `background:#${c.a};color:#${c.on}` : `color:#${c.fg}`;
  return `<div style="background:${style == "Clear" ? "transparent" : "#" + c.card};border:1px solid #${c.line};border-radius:16px;padding:10px">${widgetTop().map((d) => `<span style="${look};display:inline-block;border:1px solid #${c.a};border-radius:99px;padding:4px 8px;margin:2px">+ ${esc(d.flavour)}</span>`).join("")}</div>`;
}
