function closeForm() {
  form = null;
  view();
  showUnknown();
}
const pwName = (p) => esc(p.brand + " " + p.flavour);
function pwList() {
  S.pre ??= [];
  if (S.pre.length) open_({ list: 1 });
  else pwNew();
}
function pwNew() {
  open_({ pw: 1, brand: "", flavour: "" });
}
function pwView() {
  return (
    "<h2>Pre-workout</h2>" +
    S.pre
      .map(
        (p, i) =>
          `<div class="item"><button class="go" style="flex:1" onclick="pwUse(${i})">${pwName(p)}<br><small>${esc(p.per)} mg per ${esc(p.g)} g</small></button><button onclick="pwDel(${i})">Remove</button></div>`,
      )
      .join("") +
    '<button onclick="pwNew()">Add a new one</button><button onclick="closeForm()">Cancel</button>'
  );
}
function pwUse(i) {
  open_({ ...S.pre[i], pw: 1, quick: 1 });
}
function pwDel(i) {
  ask(
    "Remove this saved pre-workout? Your history stays.",
    () => {
      S.pre.splice(i, 1);
      keep();
      S.pre.length ? pwList() : go("Today");
    },
    "Remove",
  );
}
function open_(e) {
  // Opening something else abandons a pending barcode lookup, so its answer cannot replace this form.
  if (waiting && e.code != waiting.code) {
    waiting = null;
    $("msg").textContent = "";
  }
  form = { ...e };
  if (form.vec) {
    form.live ??= liveShot;
    form.extra ??= shotExtra;
  }
  if (pending && !form.t && form.code == pending.code) {
    form.count = pending.count;
    pending = null;
  }
  view();
  scrollTo(0, 0);
}
const F = (id, n, v, mode = "text") =>
  `<label>${n}<input id="${id}" inputmode="${mode}" value="${esc(v)}" onchange="fill()"></label>`;
const local = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
function edit() {
  if (form.custom || form.entryType == "custom_pour") return customForm();
  const f = form,
    pw = f.pw,
    d = local(f.t || Date.now());
  f.d0 = d;
  if (f.quick && !f.t) {
    const h = (id, v) => `<input type="hidden" id="${id}" value="${esc(v)}">`;
    return (
      `<h2>${pwName(f)}</h2><p>${esc(f.per)} mg caffeine per ${esc(f.g)} g</p>${h("brand", f.brand) + h("flavour", f.flavour) + h("per", f.per) + h("g", f.g)}` +
      F("grams", "Grams used", "", "decimal") +
      `<label>When<input id="date" type="datetime-local" value="${d}"></label><p><button class="go" onclick="store()">Save</button><button onclick="pwList()">Back</button>`
    );
  }
  return (
    `<h2>${pw ? "Pre-workout" : "Check the drink"}</h2>${shot(f.photo) ? `<img class="preview" alt="" src="${esc(shot(f.photo))}">` : ""}` +
    (f.hit
      ? `<p>Barcode recognised.</p>${pw ? "" : `<button class="go wide" onclick="store()">Save</button>`}`
      : f.code && !f.t
        ? "<p>New barcode. It will be remembered when you save.</p>"
        : "") +
    (f.cat ? "<p>Found in the built-in list. Check it against your can.</p>" : "") +
    (f.read
      ? "<p>The label matches a drink you saved. Check it.</p>"
      : f.guess
        ? `<p>Matches a drink you saved (${f.guess}% similar). Check it.</p>`
        : f.photo
          ? "<p><b>Not sure what this is.</b> Check every field.</p>"
          : "") +
    (f.sug || [])
      .map((e, i) => {
        const p = shot([...S.log].reverse().find((x) => shot(x.photo) && fkey(x) == fkey(e))?.photo);
        return `<button class="sug" onclick="useSug(${i})">${p ? `<img alt="" src="${esc(p)}">` : ""}${esc(e.brand)} ${esc(e.flavour)} ${esc(e.each)} ml</button>`;
      })
      .join("") +
    (f.extra?.bad && !f.live ? "<p>Blurry or too much glare. The visual reference is only saved if this can has none.</p>" : "") +
    (f.db ? "<p>Found on Open Food Facts. Check it; your corrections are remembered.</p>" : "") +
    F("brand", "Brand", f.brand) +
    F("flavour", "Flavour", f.flavour) +
    (pw
      ? F("per", "mg caffeine per scoop (from your tub)", f.per, "decimal") +
        F("g", "Grams in one scoop (from the tub)", f.g, "decimal") +
        F("grams", "Grams used", f.grams, "decimal")
      : F("cans", "Number of cans", f.count ?? f.cans ?? 1, "numeric") +
        partChips(f.part ?? 1) +
        F("each", "ml per can", f.each, "numeric") +
        sizeChips() +
        F("per", "mg caffeine per can", f.per, "decimal") +
        zeroSelect(zeroOf(f))) +
    (pw ? "" : F("price", "Price per can (" + cur() + ")", f.price, "decimal")) +
    `<label>When<input id="date" type="datetime-local" value="${f.when || d}"></label><p><button class="go" onclick="store()">Save drink</button><button onclick="closeForm()">Cancel</button>${f.t ? '<button onclick="delDrink()">Delete</button>' : ""}${f.t && !pw ? `<button onclick="renameCan(${f.t})">Rename / merge</button>` : ""}`
  );
}
const val = (id) => $(id)?.value.trim().replace(/\s+/g, " ") || "";
const num = (id) => Math.max(0, parseFloat(val(id).replace(",", ".")) || 0);
function fill() {
  if (!form) return; // a field reports its change as the form closes
  // Removing a focused field fires its change event after the form is already gone.
  if (!form) return;
  if (form.r && !val("per") && num("each")) $("per").value = Math.round((form.r * num("each")) / 100);
  const m = [...S.log]
    .reverse()
    .find(
      (e) =>
        e.brand.toLowerCase() == val("brand").toLowerCase() &&
        e.flavour.toLowerCase() == val("flavour").toLowerCase() &&
        (!val("each") || e.each == num("each")),
    );
  if (m) for (const k of ["each", "per", "price"]) if ($(k) && !val(k) && m[k]) $(k).value = m[k];
  if (m && $("zero") && !val("zero") && zeroOf(m) != null) $("zero").value = zeroOf(m) ? "1" : "0";
}
function store(sure) {
  const f = form,
    g = num("g"),
    grams = num("grams"),
    q = f.pw ? (g ? grams / g : 0) : num("cans"),
    per = num("per"),
    each = num("each"),
    part = f.pw ? 1 : (f.part ?? 1);
  if (!val("brand") || !q || !per)
    return note(
      f.pw ? "Add the brand, caffeine, grams per scoop and grams used." : "Add the brand, amount and caffeine.",
    );
  shut();
  if (q > 20) return note("That amount is over 20. Check it.");
  if (!f.pw && (each < 50 || each > 1000)) return note("ml per can should be between 50 and 1000.");
  const kept = !!f.t && val("date") == f.d0,
    typed = Date.parse(val("date"));
  // A cleared or broken date must never move an old drink to today.
  if (f.t && !kept && !(typed > 0)) return note("Pick a valid date and time.");
  let t = kept ? f.t : typed || Date.now();
  if (t > Date.now() + 3e5) return note("The date is in the future.");
  const warn = [];
  if (f.pw && q > 2) warn.push(grams + " g is " + q.toFixed(1) + " scoops, " + Math.round(q * per) + " mg caffeine.");
  if (per > (f.pw ? 400 : 500)) warn.push(per + " mg is unusually high.");
  const e = {
    t,
    d: kept ? f.d : day(t),
    tag: f.tag || "",
    pw: f.pw ? 1 : 0,
    photo: f.photo,
    brand: val("brand"),
    flavour: val("flavour"),
    per,
    each: f.pw ? 0 : each,
    price: f.pw ? 0 : num("price"),
    scoops: f.pw ? q : 0,
    g: f.pw ? g : 0,
    grams: f.pw ? grams : 0,
    part,
    count: f.pw ? 0 : q,
    zero: f.pw ? null : readZero(),
    code: f.code || undefined,
    cans: f.pw ? 0 : q * part,
    ml: f.pw ? 0 : q * each * part,
    mg: q * per * part,
    cost: f.pw || f.finish ? 0 : q * num("price"),
  };
  if (f.finish) e.finish = 1;
  if (f.q) e.q = f.q;
  // an edit keeps its identity and the fields the form does not show
  if (f.t)
    for (const k of ["id", "createdAt", "updatedAt", "canInstanceId", "nutritionSource", "sugarGrams", "kcal"])
      if (f[k] !== undefined) e[k] = f[k];
  if (!f.t) e.nutritionSource = f.db ? "database" : "manual";
  if (!f.t && S.log.some((x) => key(x) == key(e) && Math.abs(x.t - t) < 12e4)) warn.push("You just logged this drink.");
  if (warn.length && !sure) return ask(warn.join(" ") + " Save it?", () => store(true), "Save");
  while (S.log.some((x) => x.t == e.t && x.t != f.t)) e.t++;
  if (f.code && !f.pw && !f.t) {
    const was = knownCan(f.code);
    if (editions(f.code).length > 1) addEdition(f.code, e);
    else if (was && fkey(was) != fkey(e) && !f.kept)
      return sameCode(was, (choice) => {
        if (choice == "both") {
          addEdition(f.code, was);
          addEdition(f.code, e);
        }
        f.kept = 1;
        store(true);
      });
  }
  const prev = JSON.stringify(S);
  if (f.code && !f.pw) {
    (S.codes ??= {})[f.code] = { brand: e.brand, flavour: e.flavour, each, per, price: e.price, zero: e.zero };
    setTimeout(() => window.syncDrinks?.()); // share it now, not at the next app start
  }
  if (f.vec && !f.pw && !f.live) {
    const refs = S.seen[key(e)] || [],
      x = f.extra || {},
      v = pack(f.vec);
    if (!x.bad || !refs.length) {
      S.seen[key(e)] = addRef(refs, v);
      if (S.seen[key(e)].includes(v)) (S.seenMeta ??= {})[v] = { crop: 1, h: x.h, ref: x.ref };
      pruneMeta();
    }
  }
  if (f.pw) {
    const p = { brand: e.brand, flavour: e.flavour, per, g },
      i = (S.pre ??= []).findIndex((x) => key({ ...x, pw: 1, each: 0 }) == key(e));
    i < 0 ? S.pre.push(p) : (S.pre[i] = p);
  }
  S.log = S.log
    .filter((x) => x.t != f.t)
    .concat(e)
    .sort((a, b) => a.t - b.t);
  keep();
  closeForm();
  offerUndo("Saved", prev);
  if (!f.t) logged();
}
function delDrink() {
  ask(
    "Delete this drink?",
    () => {
      if (!form) return;
      const prev = JSON.stringify(S);
      removeEntry(form.t);
      keep();
      form = null;
      view();
      offerUndo("Deleted", prev);
    },
    "Delete",
  );
}
function setPart(p, el) {
  form.part = p;
  el.parentNode.querySelectorAll("button").forEach((b) => b.classList.toggle("go", b == el));
}
function setSize(ml) {
  const old = num("each"),
    per = num("per");
  const r = form.r || (old && per ? (per * 100) / old : 0);
  form.r = r;
  $("each").value = ml;
  if (r) $("per").value = Math.round((r * ml) / 100);
}
const sizeChips = () =>
  `<div class="chips">${[250, 355, 500].map((n) => `<button onclick="setSize(${n})">${n} ml</button>`).join("")}</div>`;
const partChips = (p) =>
  `<label>How much you drank</label><div class="chips">${[0.25, 0.5, 1].map((x) => `<button class="${x == p ? "go" : ""}" onclick="setPart(${x},this)">${x * 100}%</button>`).join("")}</div>`;
const zeroSelect = (z) =>
  `<label>Sugar<select id="zero">${[
    ["", "Not sure"],
    ["0", "Contains sugar"],
    ["1", "Zero sugar"],
  ]
    .map(([v, n]) => `<option value="${v}" ${v == (z == null ? "" : z ? "1" : "0") ? "selected" : ""}>${n}</option>`)
    .join("")}</select></label>`;
const readZero = () => (val("zero") === "" ? null : val("zero") == "1");
