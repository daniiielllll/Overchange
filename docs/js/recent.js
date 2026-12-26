/* v5.3: split cans, custom pours and the recent-logs drawer. */
const isCustom = (e) => e.entryType == "custom_pour";
/* How much of this entry's physical can is still unlogged (0 = nothing to finish). */
function leftOf(e) {
  if (e.pw || (e.count ?? 1) != 1) return 0;
  const id = e.canInstanceId,
    used = S.log.filter((x) => x.canInstanceId == id).reduce((a, x) => a + (x.part ?? 1), 0);
  return used < 0.999 ? Math.round((1 - used) * 100) / 100 : 0;
}
/* The newest entry of every unfinished can. */
const openCans = () => Object.values(Object.fromEntries(S.log.filter(leftOf).map((e) => [e.canInstanceId, e])));
function finishCan(t) {
  const o = S.log.find((e) => e.t == t),
    rest = o && leftOf(o);
  if (!rest) return;
  const prev = JSON.stringify(S);
  // price stays the full-can price; the money was already counted by the first part
  S.log.push({ ...entry(o, freeTime(Date.now()), rest), canInstanceId: o.canInstanceId, cost: 0, finish: 1 });
  keep();
  shut();
  view();
  offerUndo("Added the rest of " + o.brand + " " + o.flavour, prev);
  logged();
}
/* Removing the part that paid for a can hands the cost to a remaining part. */
function removeEntry(t) {
  const gone = S.log.find((e) => e.t == t);
  if (!gone) return;
  S.log = S.log.filter((e) => e !== gone);
  const heir = gone.cost && S.log.find((e) => e.finish && e.canInstanceId == gone.canInstanceId);
  if (heir) {
    heir.cost = gone.cost;
    delete heir.finish;
  }
}
function customForm() {
  const f = form;
  f.d0 = local(f.t || Date.now());
  return (
    "<h2>Custom drink</h2><p><small>Pre-workout, shot or your own pour. It does not count as a can.</small></p>" +
    F("brand", "Name", f.brand || "Pre-workout") +
    F("per", "Caffeine (mg)", f.per ?? "", "decimal") +
    F("each", "Amount (ml, optional)", f.each || "", "decimal") +
    F("price", "Price (" + cur() + ", optional)", f.price || "", "decimal") +
    `<label>When<input id="date" type="datetime-local" value="${f.d0}"></label><p><button class="go" onclick="saveCustom()">Save</button><button onclick="closeForm()">Cancel</button>${f.t ? '<button onclick="delDrink()">Delete</button>' : ""}`
  );
}
function saveCustom() {
  const f = form,
    name = val("brand"),
    mg = num("per"),
    ml = num("each"),
    price = num("price"),
    t0 = f.t && val("date") == f.d0 ? f.t : Date.parse(val("date"));
  if (!name || !mg) return note("Add a name and the caffeine.");
  if (mg > 1000 || ml > 3000) return note("That amount is too high. Check it.");
  if (!(t0 > 0) || t0 > Date.now() + 3e5) return note("Pick a valid date and time.");
  const prev = JSON.stringify(S),
    old = S.log.find((x) => x.t == f.t);
  S.log = S.log.filter((x) => x !== old);
  const t = freeTime(t0);
  S.log.push({ ...old, entryType: "custom_pour", pw: 1, t, d: day(t), brand: name, flavour: "", photo: "", per: mg, mg, each: ml, ml, price, cost: price, part: 1, count: 0, cans: 0, scoops: 0, g: 0, grams: 0 });
  S.log.sort((a, b) => a.t - b.t);
  keep();
  closeForm();
  offerUndo("Saved", prev);
  if (!old) logged();
}
function moveLog(t, to) {
  const e = S.log.find((x) => x.t == t);
  if (!e || !(to > 0)) return;
  if (to > Date.now() + 3e5) return note("The date is in the future.");
  const prev = JSON.stringify(S);
  e.t = freeTime(to);
  e.d = day(e.t);
  S.log.sort((a, b) => a.t - b.t);
  keep();
  view();
  drawer();
  offerUndo("Moved", prev);
}
function dropLog(t, inline) {
  const prev = JSON.stringify(S);
  removeEntry(t);
  keep();
  view();
  if (!inline) drawer();
  offerUndo("Deleted", prev);
}
function drawer() {
  const rows = S.log
    .slice(-8)
    .reverse()
    .map((e) => {
      const rest = leftOf(e),
        chips = [["Now", 0], ["-30m", 30], ["-1h", 60], ["-2h", 120]]
          .map(([n, m]) => `<button onclick="moveLog(${e.t},Date.now()-${m * 6e4})">${n}</button>`)
          .join("");
      return `<div class="log"><div><span>${esc(e.brand)} ${esc(e.flavour)}<br><small>${dayOf(e)} ${local(e.t).slice(11)} · ${Math.round(e.mg)} mg${e.part < 1 ? " · " + Math.round(e.part * 100) + "%" : ""}</small></span><button onclick="dropLog(${e.t})">Delete</button></div><div class="chips">${chips}<input type="datetime-local" aria-label="Custom time" value="${local(e.t)}" onchange="moveLog(${e.t},Date.parse(this.value))"></div>${rest && openCans().includes(e) ? `<button class="go" onclick="finishCan(${e.t})">Finish can (${Math.round(rest * 100)}%)</button>` : ""}</div>`;
    })
    .join("");
  sheet(`<h2>Recent</h2>${rows || "<p>Nothing logged yet.</p>"}<button onclick="shut()">Close</button>`);
}
