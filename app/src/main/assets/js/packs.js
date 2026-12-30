/* Stage 6: label reading on web and shareable barcode packs. */
/* The text reader is large, so it is downloaded only when the button is pressed. */
function snapLabel() {
  const input = document.createElement("input"), code = form?.code || "";
  input.type = "file";
  input.accept = "image/*";
  input.capture = "environment";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    note("Scanning…");
    try {
      const text = await ocrText(file);
      shut();
      scanned(text, "", "", code, false, ""); // opens the form; nothing is saved yet
    } catch (e) {
      note("Could not read the label. Check your connection.");
    }
  };
  input.click();
}
async function ocrText(image) {
  if (!window.Tesseract)
    await new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = "vendor/tesseract/tesseract.min.js";
      s.onload = ok;
      s.onerror = () => { s.remove(); no(); };
      document.head.appendChild(s);
    });
  const ocr = new URL("vendor/tesseract/", location.href).href;
  const worker = await Tesseract.createWorker(["eng", "ron"], 1, { workerPath: ocr + "worker.min.js", corePath: ocr, langPath: ocr, workerBlobURL: false });
  const { data } = await worker.recognize(image);
  await worker.terminate();
  return data.text;
}
const cleanCode = (c) => {
  const code = String(c?.code || ""), each = Number(c?.each), per = Number(c?.per);
  if (!/^\d{6,14}$/.test(code) || !String(c.brand || "").trim() || !(each >= 50 && each <= 1000) || !(per >= 0 && per <= 1000)) return null;
  return [code, { brand: String(c.brand).slice(0, 60), flavour: String(c.flavour || "").slice(0, 60), each, per, zero: typeof c.zero == "boolean" ? c.zero : null }];
};
function exportPack() {
  const barcodes = Object.entries({ ...S.codes, ...S.customBarcodes }).filter(([c]) => c == bare(c)).map(([code, d]) => ({ code, brand: d.brand, flavour: d.flavour, each: d.each, per: d.per, zero: d.zero ?? null }));
  if (!barcodes.length) return note("No saved barcodes yet.");
  const field = (id, label) => `<label>${label}<input id="${id}"></label>`;
  sheet(`${field("kn", "Pack name")}${field("kr", "Region")}${field("ka", "Author")}<button class="go" onclick="savePackFile()">Export pack</button><button onclick="shut()">Cancel</button>`);
}
function savePackFile() {
  const barcodes = Object.entries({ ...S.codes, ...S.customBarcodes }).filter(([c]) => c == bare(c)).map(([code, d]) => ({ code, brand: d.brand, flavour: d.flavour, each: d.each, per: d.per, zero: d.zero ?? null }));
  const text = JSON.stringify({ version: 1, packName: val("kn") || "My pack", region: val("kr"), author: val("ka"), barcodes }, null, 2);
  shut();
  if (window.App?.savePack) return App.savePack(text);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = "overcharge-pack.json";
  a.click();
}
function importPack() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.onchange = async () => {
    try {
      previewPack(JSON.parse(await input.files[0].text()));
    } catch (e) {
      note("That file is not a barcode pack.");
    }
  };
  input.click();
}
/* Dry run: count what would change before touching anything. */
let packPlan;
function previewPack(p) {
  if (p?.version !== 1 || !Array.isArray(p.barcodes)) return note("That file is not a barcode pack.");
  const have = { ...S.codes, ...S.customBarcodes }, plan = { fresh: [], clash: 0, same: 0, bad: 0 };
  for (const [code, d] of new Map(p.barcodes.map(cleanCode).filter((x) => x || !++plan.bad))) {
    const old = have[code];
    if (!old) plan.fresh.push([code, d]);
    else if (["brand", "flavour", "each", "per"].every((k) => old[k] == d[k])) plan.same++;
    else plan.clash++;
  }
  packPlan = plan;
  const row_ = (label, n) => `<p>${label}: ${n}</p>`;
  sheet(`<p><b>${esc(p.packName || "")}</b><br><small>${esc([p.region, p.author].filter(Boolean).join(" · "))}</small></p>${row_("New", plan.fresh.length)}${row_("Same", plan.same)}${row_("Different, keeping yours", plan.clash)}${row_("Invalid", plan.bad)}<p><small>Only missing barcodes are added. The ones you already have stay as they are.</small></p>${plan.fresh.length ? `<button class="go" onclick="applyPack()">Add ${plan.fresh.length} missing</button>` : ""}<button onclick="shut()">Close</button>`);
}
function applyPack() {
  S.customBarcodes ??= {};
  for (const [code, d] of packPlan.fresh) S.customBarcodes[code] = d;
  keep();
  shut();
  view();
  note("Pack imported.");
}
/* Cans saved to the database only: barcode and photo, never counted as a drink. */
let dbScan = false,
  dbPic = "",
  dbLook = null; // the chosen photo's fingerprint (Android only)
const dbImg = (s) => (String(s || "").startsWith("data:image/") ? `<img alt="" src="${esc(s)}" style="width:44px;height:58px;object-fit:cover;border-radius:6px">` : "");
let dbEdit = "", // barcode of the saved can being edited
  dbQ = "";
function dbCard() {
  const all = Object.entries(S.customBarcodes || {}).filter(([, d]) => d.pic);
  const rows = all.map(([code, d]) => `<div class="item" data-s="${esc(`${d.brand} ${d.flavour} ${bare(code)}`.toLowerCase())}"><button class="dbopen" data-c="${esc(code)}" onclick="dbAdd(this.dataset.c)">${dbImg(d.pic)}<span>${esc(d.brand)} ${esc(d.flavour)}<br><small>${esc(bare(code))} · ${L("Edit", "Editează")}</small></span></button><button data-c="${esc(code)}" onclick="dbDel(this.dataset.c)">${L("Delete", "Șterge")}</button></div>`).join("");
  const find = rows && `<input style="width:100%" placeholder="${L("Search name or barcode", "Caută nume sau cod")}" value="${esc(dbQ)}" oninput="dbFind(this.value)">`;
  setTimeout(() => dbFind(dbQ)); // keep the filter after the screen is redrawn
  return `<div class="card"><h2>${L("Database only", "Doar în baza de date")} (${all.length})</h2><button class="wide" onclick="dbAdd()">${L("Save a can without logging", "Salvează o doză fără a o înregistra")}</button>${find}${rows && `<div id="dblist" class="dblist">${rows}</div>`}</div>`;
}
function dbFind(q) {
  dbQ = q;
  $("dblist")?.querySelectorAll?.(".item").forEach((e) => (e.hidden = !e.dataset.s.includes(q.trim().toLowerCase())));
}
function dbAdd(old) {
  const d = (old && S.customBarcodes?.[old]) || {};
  dbEdit = d.pic ? old : "";
  dbPic = d.pic || "";
  dbLook = d.vec ? { vec: d.vec, h: d.h } : null;
  const field = (id, label, value, mode = "text") => `<label>${label}<input id="${id}" inputmode="${mode}" value="${esc(value ?? "")}"></label>`;
  sheet(field("dbc", L("Barcode", "Cod de bare"), bare(dbEdit), "numeric") + `<button onclick="dbScan=true;App.scan('can')">${L("Scan barcode", "Scanează codul")}</button>` +
    field("dbb", L("Brand", "Marcă"), d.brand) + field("dbf", L("Flavour", "Aromă"), d.flavour) + field("dbe", "ml", d.each, "numeric") + field("dbp", L("mg caffeine per can", "mg cofeină pe doză"), d.per, "numeric") +
    `<button id="dbphoto" onclick="dbPhoto()">${L("Choose photo", "Alege poza")}</button><div id="dbv">${dbImg(dbPic)}</div><button class="go" onclick="dbSave()">${L("Save", "Salvează")}</button><button onclick="shut()">${L("Cancel", "Anulează")}</button>`);
  if ($("dbc")) $("dbc").onchange = () => dbFill("", ""); // a listed barcode fills the empty fields
}
function dbPhoto() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = () => {
    const reader = new FileReader(),
      img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"),
        k = Math.min(1, 500 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      dbPic = c.toDataURL("image/jpeg", 0.8);
      dbLook = null;
      if ($("dbv")) $("dbv").innerHTML = dbImg(dbPic);
      // a larger copy for reading: small print is lost at thumbnail size
      const big = Math.min(1, 1600 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * big);
      c.height = Math.round(img.height * big);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      dbRead(c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => note(L("That picture could not be opened.", "Poza nu a putut fi deschisă."));
    reader.onload = () => (img.src = reader.result);
    if (input.files[0]) reader.readAsDataURL(input.files[0]);
  };
  input.click();
}
/* Fills the form from the photo. Only empty fields are written, so typed text is never replaced. */
async function dbRead(image) {
  note("Scanning…");
  if (window.App?.readPhoto) return App.readPhoto(image); // Android answers through dbFill
  try {
    dbFill(await ocrText(image), "");
  } catch (e) {
    note(L("Could not read the photo. Fill in the fields.", "Poza nu a putut fi citită. Completează câmpurile."));
  }
}
function dbFill(text, barcode, vector, extra) {
  if (!$("dbc")) return; // the form was closed meanwhile
  $("msg").textContent = "";
  const put = (id, v) => { if (v && !$(id).value.trim()) $(id).value = v; };
  put("dbc", barcode);
  const vec = vector ? JSON.parse(vector) : null,
    shot = extra ? JSON.parse(extra) : {};
  if (vec) dbLook = { vec: pack(vec), h: shot.h };
  const code = val("dbc"),
    known = code && editions(code).length < 2 && knownCan(code), // shared: let the photo decide
    s = fold(text).replace(/,/g, "."),
    size = s.match(/\b(250|330|355|400|473|500)\s*ml/),
    [best, next] = known || !vec ? [] : lookAlikes(vec, shot).sort((a, b) => b.n - a.n).filter((x, i, l) => l.findIndex((y) => fkey(y.e) == fkey(x.e)) == i),
    // same bar as the scanner: a strong match that is clearly ahead of the next can
    like = best && best.n > 0.77 && (!next || best.n - next.n > 0.04) ? best.e : null,
    can = known || like,
    each = can?.each || (size ? +size[1] : 0),
    per100 = caffeineOf(s);
  put("dbb", can?.brand || findBrand(s));
  put("dbf", can?.flavour || findFlavour(s));
  put("dbe", each);
  put("dbp", can?.per || (per100 && each ? Math.round((per100 * each) / 100) : ""));
}
function dbSave(choice) {
  const code = val("dbc"), each = num("dbe"), per = num("dbp");
  const checks = [
    ["dbc", /^\d{6,14}$/.test(code), L("barcode (6–14 digits)", "cod de bare (6–14 cifre)")],
    ["dbb", !!val("dbb"), L("brand", "marcă")],
    ["dbe", each >= 50 && each <= 1000, L("ml (50–1000)", "ml (50–1000)")],
    ["dbp", per <= 1000, L("caffeine (up to 1000 mg)", "cofeină (maxim 1000 mg)")],
    ["dbphoto", !!dbPic, L("photo", "poză")],
  ];
  checks.forEach(([id, ok]) => $(id).classList?.toggle("bad", !ok));
  const missing = checks.filter(([, ok]) => !ok).map((c) => c[2]);
  if (missing.length) return note(L("Check: ", "Verifică: ") + missing.join(", "));
  const [key, d] = cleanCode({ code, brand: val("dbb"), flavour: val("dbf"), each, per, zero: S.customBarcodes?.[dbEdit]?.zero });
  const all = (S.customBarcodes ??= {}),
    editing = dbEdit && bare(dbEdit) == key;
  let slot = editing ? dbEdit : slotsOf(key).find((k) => fkey(all[k]) == fkey(d));
  if (!editing && slot && all[slot].pic) return note(L("That can is already saved.", "Doza este deja salvată."));
  if (!slot) {
    const was = knownCan(key),
      shared = editions(key).length > 1;
    if (!shared && was && fkey(was) != fkey(d)) {
      if (!choice) return sameCode(was, dbSave);
      if (choice == "both") addEdition(key, was);
    }
    slot = shared || choice == "both" ? addEdition(key, d) : slotsOf(key)[0] || key;
  }
  if (dbEdit && dbEdit != slot) {
    delete all[dbEdit];
    // a logged copy of this barcode would otherwise keep the old values
    if (!slotsOf(bare(dbEdit)).length) delete S.codes?.[bare(dbEdit)];
  }
  all[slot] = { ...d, pic: dbPic, ...dbLook };
  if (editions(key).length < 2 && S.codes?.[key]) Object.assign(S.codes[key], { brand: d.brand, flavour: d.flavour, each: d.each, per: d.per });
  keep();
  shut();
  view();
  note(L("Saved to the database.", "Salvat în baza de date."));
  window.syncDrinks?.();
}
function dbDel(code) {
  ask(L("Delete from the database?", "Ștergi din baza de date?"), () => {
    const gone = S.customBarcodes[code],
      plain = bare(code);
    delete S.customBarcodes[code];
    if (S.codes?.[plain] && fkey(S.codes[plain]) == fkey(gone) && slotsOf(plain).length) delete S.codes[plain];
    keep();
    const top = $("dblist")?.scrollTop;
    view();
    if ($("dblist")) $("dblist").scrollTop = top; // stay where you were in the list
  }, L("Delete", "Șterge"));
}
