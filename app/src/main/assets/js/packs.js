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
      if (!window.Tesseract)
        await new Promise((ok, no) => {
          const s = document.createElement("script");
          s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
          s.integrity = "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F";
          s.crossOrigin = "anonymous";
          s.onload = ok;
          s.onerror = () => { s.remove(); no(); };
          document.head.appendChild(s);
        });
      const worker = await Tesseract.createWorker(["eng", "ron"]);
      const { data } = await worker.recognize(file);
      await worker.terminate();
      shut();
      scanned(data.text, "", "", code, false, ""); // opens the form; nothing is saved yet
    } catch (e) {
      note("Could not read the label. Check your connection.");
    }
  };
  input.click();
}
const cleanCode = (c) => {
  const code = String(c?.code || ""), each = Number(c?.each), per = Number(c?.per);
  if (!/^\d{6,14}$/.test(code) || !String(c.brand || "").trim() || !(each >= 50 && each <= 1000) || !(per >= 0 && per <= 1000)) return null;
  return [code, { brand: String(c.brand).slice(0, 60), flavour: String(c.flavour || "").slice(0, 60), each, per, zero: typeof c.zero == "boolean" ? c.zero : null }];
};
function exportPack() {
  const barcodes = Object.entries({ ...S.codes, ...S.customBarcodes }).map(([code, d]) => ({ code, brand: d.brand, flavour: d.flavour, each: d.each, per: d.per, zero: d.zero ?? null }));
  if (!barcodes.length) return note("No saved barcodes yet.");
  const field = (id, label) => `<label>${label}<input id="${id}"></label>`;
  sheet(`${field("kn", "Pack name")}${field("kr", "Region")}${field("ka", "Author")}<button class="go" onclick="savePackFile()">Export pack</button><button onclick="shut()">Cancel</button>`);
}
function savePackFile() {
  const barcodes = Object.entries({ ...S.codes, ...S.customBarcodes }).map(([code, d]) => ({ code, brand: d.brand, flavour: d.flavour, each: d.each, per: d.per, zero: d.zero ?? null }));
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
