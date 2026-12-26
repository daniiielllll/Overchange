/* Header Account/Friends menu and Drink Pings. Refreshes every 15 s while Friends is open. */
const L = (en, ro) => (lang() == "ro" ? ro : en);
const PING = {
  get_drink: ["Wanna get a drink?", "Mergem după o doză?", ["yes", "later", "no"]],
  look_what_i_got: ["Look what I got", "Uite ce am luat", ["nice", "want_to_try"]],
  want_one: ["Want me to buy you one?", "Vrei să-ți iau și ție una?", ["yes", "later", "no"]],
};
const REPLY = { yes: ["Yes", "Da"], later: ["Later", "Mai târziu"], no: ["No", "Nu"], nice: ["Nice", "Fain"], want_to_try: ["Want to try", "Vreau să încerc"] };
let pings = [], me = "", pingTimer;
const replyWord = (r) => L(...REPLY[r]);
const what = (p) => L(PING[p.kind][0], PING[p.kind][1]) + (p.flavour_name ? ` (${p.brand_name} ${p.flavour_name})` : "");
const incoming = () => pings.filter((p) => p.recipient_id == me && p.status == "open");
const requests = () => (cloudState().list || []).filter((f) => f.status != "accepted" && !f.mine);
const unread = () => (cloudState().session ? requests().length + incoming().length : 0);
const dot = () => $("acct")?.classList.toggle("has", unread() > 0);
async function loadPings() {
  if (!cloudReady() || !cloudState().session) return dot();
  try {
    me = (await session()).uid;
    pings = await rest(`friend_pings?expires_at=gt.${new Date().toISOString()}&order=created_at.desc&limit=30`);
    cloudPut({ pings, me });
  } catch {
    me = cloudState().me || "";
    pings = (cloudState().pings || []).filter((p) => Date.parse(p.expires_at) > Date.now());
  }
  dot();
}
function acctMenu() {
  const n = unread();
  sheet(`<button onclick="shut();onlineSheet()">${L("Account", "Cont")}</button><button onclick="liveFriends()">${L("Friends", "Prieteni")}${n ? ` (${n})` : ""}</button>`);
}
async function liveFriends() {
  if (!cloudState().session) return onlineSheet();
  drawFriends();
  await loadPings();
  if ($("fr")) drawFriends();
  startLive();
  clearInterval(pingTimer);
  pingTimer = setInterval(async () => {
    if (!$("fr")) return clearInterval(pingTimer), stopLive();
    startLive();
    await loadPings();
    if ($("fr") && !$("occ").value) drawFriends();
  }, 15000);
}
function drawFriends() {
  const list = cloudState().list || [],
    name = (id) => esc(list.find((f) => f.id == id)?.name || "Friend"),
    btn = (t, fn) => `<button onclick="${fn}">${t}</button>`;
  const inbox = incoming().map((p) => `<div class="card">${p.flavour_name ? pingArt(p) : ""}<b>${name(p.sender_id)}</b>: ${esc(what(p))}${p.rating ? ` · ★ ${esc(p.rating)}` : ""}${p.price ? ` · ${esc(p.price)} ${esc(p.currency)}` : ""}${p.note ? `<br><small>${esc(p.note)}</small>` : ""}<br>${PING[p.kind][2].map((r) => btn(replyWord(r), `answerPing('${p.id}','${r}')`)).join("")}${p.flavour_name ? btn(L("Add to To try", "Adaugă la De încercat"), `tryPing('${p.id}')`) : ""}${btn(L("Dismiss", "Ascunde"), `answerPing('${p.id}')`)}</div>`).join("");
  const sent = pings.filter((p) => p.sender_id == me && p.reply).map((p) => `<p><small>${name(p.recipient_id)}: ${replyWord(p.reply)} · ${esc(what(p))}</small></p>`).join("");
  const rows = list.map((f) => {
    const id = esc(f.id), pair = esc(f.pair);
    if (f.status == "accepted") return `<p><b onclick="showFriend('${CLOUD_PRE + id}')">${name(f.id)}</b> ${btn("Ping", `pingPick('${id}')`)}${btn(L("Remove", "Șterge"), `friendAct('${pair}',false)`)}</p>`;
    return `<p><b>${name(f.id)}</b> ${f.mine ? L("Request sent", "Cerere trimisă") : btn(L("Accept", "Acceptă"), `friendAct('${pair}',true)`)}${btn(f.mine ? L("Cancel", "Anulează") : L("Decline", "Refuză"), `friendAct('${pair}',false)`)}</p>`;
  }).join("");
  sheet(`<div id="fr"><h2>${L("Friends", "Prieteni")}</h2>${inbox}${sent}<label>${L("Add friend by code", "Adaugă prieten după cod")}<input id="occ" placeholder="OVC-XXXX"></label>${btn(L("Add", "Adaugă"), "addFriend().then(liveFriends)")}${rows}${btn(L("Refresh", "Reîmprospătează"), "syncNow(true).then(liveFriends)")}</div>`);
}
const friendAct = (pair, ok) => answerFriend(pair, ok).then(liveFriends);
function pingPick(to) {
  sheet(`<h2>Ping</h2><label>${L("Note (optional)", "Notă (opțional)")}<input id="pn" maxlength="100"></label>` +
    Object.keys(PING).map((k) => `<button onclick="pingFlavour('${esc(to)}','${k}')">${L(PING[k][0], PING[k][1])}</button>`).join(""));
}
function pingFlavour(to, kind) {
  const text = $("pn").value.trim();
  if (kind == "get_drink") return sendPing({ recipient_id: to, kind, note: text || null });
  const cans = [...new Map(S.log.filter((e) => !e.pw && e.flavour).map((e) => [fkey(e), e])).values()];
  window.pingCan = (i) => sendPing({ recipient_id: to, kind, note: text || null, flavour_key: fkey(cans[i]), brand_key: String(cans[i].brand).toLowerCase(), brand_name: cans[i].brand, flavour_name: cans[i].flavour, ...(kind == "want_one" ? (cans[i].price > 0 ? { price: cans[i].price, currency: cur() } : {}) : { rating: +S.rate?.[cans[i].brand + " " + cans[i].flavour] || null }) });
  sheet(`<h2>${L("Pick a flavour", "Alege o aromă")}</h2>` + (cans.map((e, i) => `<button onclick="pingCan(${i})">${esc(e.brand)} ${esc(e.flavour)}</button>`).join("") || `<p>${L("Your Collection is empty.", "Colecția ta e goală.")}</p>`));
}
function tryPing(id) {
  const p = pings.find((x) => x.id == id),
    name = `${p.brand_name} ${p.flavour_name}`;
  if (!(S.wish ??= []).some((w) => wishName(w) == name)) S.wish.push(name);
  keep();
  note(L("Added to To try.", "Adăugat la De încercat."));
}
async function sendPing(body) {
  try {
    await rest("friend_pings", { method: "POST", body: { ...body, sender_id: (await session()).uid } });
    await liveFriends();
    note(L("Ping sent.", "Ping trimis."));
  } catch (e) {
    fail(e);
  }
}
async function answerPing(id, reply) {
  try {
    await rest(`friend_pings?id=eq.${id}`, { method: "PATCH", body: reply ? { reply, status: "replied", replied_at: new Date().toISOString() } : { status: "seen" } });
    await liveFriends();
  } catch (e) {
    fail(e);
  }
}
/* Own photo of the same flavour if there is one, else a drawn can. */
function pingArt(p) {
  const same = S.log.filter((e) => !e.pw && fkey(e) == p.flavour_key).reverse(),
    pic = (same[0] && coverOf(same[0])) || shot(same.find((e) => !e.code && shot(e.photo))?.photo);
  return `<div style="float:right;width:48px;height:72px">${pic ? `<img alt="" src="${esc(pic)}" style="width:100%;height:100%;object-fit:cover;border-radius:8px">` : canArt({ flavour: p.flavour_name })}</div>`;
}
/* Supabase Realtime on friend_pings while Friends is open; the 15 s refresh stays as the fallback. */
let live, beat;
function stopLive() {
  clearInterval(beat);
  live?.close();
  live = null;
}
async function startLive() {
  if (live || !window.WebSocket) return;
  try {
    const { token } = await session();
    if (live || !$("fr")) return;
    const ws = (live = new WebSocket(`${CLOUD.url.replace(/^http/, "ws")}/realtime/v1/websocket?apikey=${CLOUD.key}&vsn=1.0.0`));
    const send = (topic, event, payload) => ws.readyState == 1 && ws.send(JSON.stringify({ topic, event, payload, ref: String(Date.now()) }));
    ws.onopen = () => {
      send("realtime:pings", "phx_join", { config: { postgres_changes: [{ event: "*", schema: "public", table: "friend_pings" }] }, access_token: token });
      beat = setInterval(() => ($("fr") ? send("phoenix", "heartbeat", {}) : stopLive()), 25000);
    };
    ws.onmessage = async (m) => {
      if (JSON.parse(m.data).event != "postgres_changes") return;
      await loadPings();
      if ($("fr") && !$("occ").value) drawFriends();
    };
    ws.onclose = () => {
      clearInterval(beat);
      if (live == ws) live = null;
    };
  } catch {
    live = null;
  }
}
/* Pull down on Friends to refresh. */
let pingPull = null;
document.addEventListener("touchstart", (e) => (pingPull = $("fr") && !e.target.closest("#sheet > div")?.scrollTop ? e.touches[0].clientY : null), { passive: true });
document.addEventListener("touchend", (e) => {
  if (pingPull != null && e.changedTouches[0].clientY - pingPull > 110) syncNow(true).then(liveFriends);
  pingPull = null;
});
addEventListener("load", loadPings);
addEventListener("visibilitychange", () => document.hidden || loadPings());
