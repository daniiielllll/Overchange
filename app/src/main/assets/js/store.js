/* Persistence. The database lives on the Android side; only changed rows are sent to it. */
let snapshot = new Map(),
  savedMeta = {},
  needMark = false,
  seq = 0,
  failed = false,
  reloadPending = false,
  unreadable = 0,
  replacing = false, // set for the one save that follows a restore
  unloaded = false; // true after a failed load: nothing may be written over the database
/* Writes sent to Android and not yet confirmed. */
const sent = new Map();
const dayOf = (e) => e.d || day(e.t);
function normalize() {
  S.log ??= [];
  S.seen ??= {};
  S.seenMeta ??= {};
  S.rate ??= {};
  for (const k in S.seen) S.seen[k] = S.seen[k].map((o) => (typeof o == "string" ? o : pack(o)));
  for (const e of S.log) {
    delete e.raw;
    // Drawn as HTML, so an imported file may only supply a real date.
    if (!/^\d{4}-\d\d-\d\d$/.test(e.d)) e.d = day(e.t);
  }
  S.log.sort((a, b) => a.t - b.t);
  /* Imported files can hold anything, and some of these values are drawn as HTML. Force the expected types. */
  for (const o of [...S.log, ...(S.pre || []), ...(S.pins || []), ...Object.values(S.codes || {}), ...Object.values(S.customBarcodes || {})]) {
    if (!o) continue;
    for (const k of ["per", "each", "price", "g", "grams", "mg", "ml", "cans", "cost", "count", "part", "scoops", "left", "createdAt", "updatedAt"])
      if (o[k] != null && typeof o[k] != "number") o[k] = +o[k] || 0;
    for (const k of ["brand", "flavour", "tag"]) if (o[k] != null && typeof o[k] != "string") o[k] = String(o[k]);
    delete o.when; // these two belong to the open form only
    delete o.guess;
  }
  for (const k of ["nightFrom", "nightTo"]) if (S[k] != null && !/^\d\d:\d\d$/.test(S[k])) delete S[k];
  if (S.cur && !["lei", "€", "$", "£", "Ft"].includes(S.cur)) delete S.cur;
  // schema v2: give every older entry its identity, never sharing one
  const ids = new Set();
  S.log.forEach((e) => {
    upgradeEntry(e);
    for (let n = 1; ids.has(e.id); n++) e.id = e.canInstanceId = legacyId(e, n);
    ids.add(e.id);
  });
}
function readOld() {
  try {
    const raw = window.ocState ?? localStorage.cc;
    if (!raw) return null;
    const x = JSON.parse(raw);
    if (!Array.isArray(x.log)) throw 0;
    return x;
  } catch (e) {
    bad = true;
    localStorage.cc_bad = window.ocState ?? localStorage.cc;
    return null;
  }
}
function loadState() {
  if (!window.App?.load) {
    const old = readOld();
    S = old || { log: [] };
    remember(S.log);
    normalize();
    if (old) keep(); // write the migrated shape back
    return;
  }
  const raw = App.load();
  unloaded = !raw;
  if (!raw) throw new Error("the database could not be opened");
  const db = JSON.parse(raw);
  savedMeta = db.meta;
  snapshot = new Map(db.log.map((e) => [e.t, JSON.stringify(e)]));
  S = { log: db.log };
  remember(db.log);
  for (const k in db.meta)
    try {
      S[k] = JSON.parse(db.meta[k]);
    } catch (e) {
      delete savedMeta[k]; // unreadable: leave the stored value alone instead of dropping it
    }
  if (db.unreadable) note(db.unreadable + " saved entries could not be read and are left out.");
  /* First run after updating: copy the old browser storage across. It is left in place as a spare. */
  if (!db.migrated) {
    const old = readOld();
    if (old) {
      const times = new Set(old.log.map((e) => e.t));
      S = { ...old, ...S, log: old.log.concat(S.log.filter((e) => !times.has(e.t))) };
    }
    needMark = !bad;
  }
  unreadable = db.unreadable || 0;
  normalize();
  keep();
}
function keep() {
  if (unloaded) return false;
  try {
    stamp(replacing);
    const now = new Map(),
      put = [],
      meta = {},
      changed = {};
    for (const e of S.log) {
      const s = JSON.stringify(e);
      now.set(e.t, s);
      if (snapshot.get(e.t) !== s) put.push(e);
    }
    const del = [...snapshot.keys()].filter((t) => !now.has(t));
    for (const k in S)
      if (k != "log" && S[k] !== undefined) {
        meta[k] = JSON.stringify(S[k]);
        if (savedMeta[k] !== meta[k]) changed[k] = meta[k];
      }
    const drop = Object.keys(savedMeta).filter((k) => !(k in meta));
    if (!put.length && !del.length && !drop.length && !Object.keys(changed).length && !needMark) return true;
    if (window.App?.save) {
      const ids = put.map((e) => e.t).concat(del);
      failed = false;
      sent.set(++seq, { ids, names: Object.keys(changed).concat(drop), mark: needMark });
      App.save(seq, JSON.stringify({ put, del, meta: changed, drop, migrated: needMark }));
    }
    else if (window.ocSave) ocSave(JSON.stringify(S));
    else
      try {
        localStorage.cc = JSON.stringify(S);
      } catch {
        localStorage.removeItem("overcharge_off_v1"); // a rebuildable cache; drinks matter more
        localStorage.cc = JSON.stringify(S);
      }
    remember(S.log);
    replacing = false;
    snapshot = now;
    savedMeta = meta;
    needMark = false;
    return true;
  } catch (e) {
    note("Could not save. Export a backup now.");
    return false;
  }
}
/* A widget or tile added a drink, or a save failed: the database wins. */
function reload() {
  if (!failed) keep();
  reloadPending = failed || sent.size > 0;
  if (reloadPending) return;
  loadState();
  $("msg").textContent = "";
  if (!form) view();
  else pushLook();
  offerExternal();
}
/* A failed write is marked unsaved, so the next keep() sends the current value again. */
function saved(id, ok) {
  const w = sent.get(+id);
  sent.delete(+id);
  if (!w) return;
  if (ok) {
    if (!failed && !sent.size && $("msg").innerHTML?.includes("retrySave")) $("msg").textContent = "";
    if (reloadPending && !failed && !sent.size) reload();
    return;
  }
  failed = true;
  clearTimeout(timer); // an Undo timer must not wipe the Retry bar
  for (const t of w.ids) snapshot.set(t, "");
  for (const k of w.names) savedMeta[k] = "";
  needMark ||= w.mark;
  $("msg").innerHTML = 'Could not save.<button onclick="retrySave()">Retry</button>';
}
function retrySave() {
  $("msg").textContent = "";
  keep();
}
let externalTimer;
/* Undo for a drink logged by a widget or tile. Never covers the Retry bar. */
function offerExternal() {
  if (failed || !window.App?.lastExternal) return;
  const raw = App.lastExternal();
  if (!raw) return;
  let x;
  try {
    x = JSON.parse(raw);
  } catch (e) {
    return;
  }
  const t = String(x.t);
  clearTimeout(timer);
  clearTimeout(externalTimer); // its own timer, so later banners cannot cancel the cleanup
  $("msg").innerHTML = esc("Logged " + x.name) + '<button id="undo">Undo</button>';
  const button = $("undo");
  $("msg").ondismiss = () => {
    if ($("undo") !== button) return;
    clearTimeout(externalTimer);
    App.clearLastExternal(t);
  };
  button.onclick = () => {
    if (failed) return;
    clearTimeout(externalTimer);
    keep();
    const gone = S.log.find((e) => e.t == t);
    App.undoExternal(t);
    loadState();
    if (gone) {
      bury(gone);
      keep();
    }
    $("msg").textContent = "";
    // Redrawing would wipe unsaved edits; only close the form if it was editing the removed drink.
    if (!form) view();
    else if (form.t == t) closeForm();
  };
  externalTimer = setTimeout(() => {
    App.clearLastExternal(t);
    if (!failed && $("undo") === button) $("msg").textContent = "";
  }, 10000);
}
