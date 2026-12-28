/* Header Account/Friends menu and Drink Pings. Refreshes every 15 s while Friends is open (Realtime gives instant updates). */
const L = (en, ro) => (lang() == "ro" ? ro : en);
const PING = {
  get_drink: ["Wanna get a drink?", "Mergem după o doză?", ["yes", "later", "no"]],
  look_what_i_got: ["Look what I got", "Uite ce am luat", ["nice", "want_to_try"]],
  want_one: ["Want me to buy you one?", "Vrei să-ți iau și ție una?", ["yes", "later", "no"]],
};
const REPLY = { yes: ["Yes", "Da"], later: ["Later", "Mai târziu"], no: ["No", "Nu"], nice: ["Nice", "Fain"], want_to_try: ["Want to try", "Vreau să încerc"] };
let pings = [], me = "", pingTimer;
/* Replies on screen: deleted from the server once seen, kept here until Friends is reopened. */
const seenReplies = new Map();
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
    pings = await rest(`friend_pings?expires_at=gt.${new Date().toISOString()}&or=(and(recipient_id.eq.${me},status.eq.open),and(sender_id.eq.${me},status.eq.replied))&order=created_at.desc&limit=30`);
    cloudPut({ pings, me });
  } catch {
    me = cloudState().me || "";
    pings = (cloudState().pings || []).filter((p) => Date.parse(p.expires_at) > Date.now());
  }
  dot();
}
function stopFriends() {
  clearInterval(pingTimer);
  stopLive();
}
let refreshRun;
/* Fetches in the background and patches only what changed, so the modal never flashes. */
const refreshFriends = (manual) =>
  (refreshRun ||= (async () => {
    $("frr")?.classList.add("spin");
    try {
      await loadPings();
      if (manual) await pushSnapshot().then(pullFriends);
      else await pollFriends();
    } catch (e) {
      if (manual) fail(e);
    }
    patchFriends();
    $("frr")?.classList.remove("spin");
  })().finally(() => (refreshRun = null)));
async function liveFriends() {
  if (!cloudState().session) return onlineSheet();
  if (!$("fr")) drawFriends();
  stopFriends();
  pingTimer = setInterval(() => {
    if (!$("fr")) return stopFriends();
    if (document.hidden) return;
    startLive();
    refreshFriends();
  }, 15000);
  startLive();
  await refreshRun;
  await refreshFriends();
}
const TRASH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
function drawFriends() {
  window.challengeOpen = false;
  seenReplies.clear();
  sheet(
    `<div id="fr" class="md">${backBtn("Today").replace(/onclick="[^"]*"/, 'onclick="shut()"')}${modalHead(L("Friends", "Prieteni"), "")}` +
      `<p class="sub2">${L("Connect and buzz friends", "Conectează-te și dă un buzz")}</p><div id="frin"></div><div class="addrow"><input id="occ" placeholder="OVC-XXXXXXXX" aria-label="${L("Add friend by code", "Adaugă prieten după cod")}" autocapitalize="characters"><button class="go" onclick="addFromRow()">${L("Add", "Adaugă")}</button></div><div id="frlist"></div></div>`,
  );
  patchFriends();
}
function patch(id, html) {
  const el = $(id);
  if (el && el._html !== html) el.innerHTML = el._html = html;
}
function patchFriends() {
  if (!$("fr")) return;
  const list = cloudState().list || [],
    name = (id) => esc(list.find((f) => f.id == id)?.name || "Friend"),
    btn = (t, fn, cls = "", label = "") => `<button class="${cls}"${label ? ` aria-label="${label}"` : ""} onclick="${fn}">${t}</button>`;
  const look = (r) => (r == "no" ? "ib" : r == "later" || r == "want_to_try" ? "" : "go");
  const inbox = incoming().map((p) => `<div class="ping">${btn("✕", `answerPing('${p.id}')`, "ib x", L("Dismiss", "Ascunde"))}${p.flavour_name ? pingArt(p) : ""}<p><b>${name(p.sender_id)}</b>: ${esc(what(p))}${p.rating ? ` · ★ ${esc(p.rating / 2)}` : ""}${p.price ? ` · ${esc(p.price)} ${esc(p.currency)}` : ""}${p.note ? `<br><small>${esc(p.note)}</small>` : ""}</p><div class="replies">${PING[p.kind][2].map((r) => btn(replyWord(r), `answerPing('${p.id}','${r}')`, look(r))).join("")}${p.flavour_name ? btn(L("Add to To try", "Adaugă la De încercat"), `tryPing('${p.id}')`) : ""}</div></div>`).join("");
  if (!document.hidden)
    for (const p of pings.filter((p) => p.sender_id == me && p.reply && !seenReplies.has(p.id))) {
      seenReplies.set(p.id, p);
      try {
        localStorage.setItem("oc-reply-" + p.recipient_id, `${replyWord(p.reply)} · ${what(p)}`);
      } catch (e) {}
      // if this fails (offline), the reply shows again next time
      rest(`friend_pings?id=eq.${p.id}`, { method: "DELETE" }).catch(() => {});
    }
  const lines = new Map();
  for (const p of seenReplies.values()) {
    const line = `<b>${name(p.recipient_id)}</b>: ${replyWord(p.reply)} · ${esc(what(p))}`;
    lines.set(line, (lines.get(line) || 0) + 1);
  }
  const sent = lines.size ? `<div class="answers">${[...lines].map(([line, n]) => `<p>${line}${n > 1 ? ` ×${n}` : ""}</p>`).join("")}</div>` : "";
  const rows = list.map((f) => {
    const id = esc(f.id), pair = esc(f.pair), friend = f.status == "accepted";
    const actions = friend
      ? btn("Buzz", `pingPick('${id}')`) + btn(TRASH, `removeFriend('${pair}')`, "ib del", L("Remove", "Șterge"))
      : (f.mine ? "" : btn(L("Accept", "Acceptă"), `friendAct('${pair}',true)`)) + btn(f.mine ? L("Cancel", "Anulează") : L("Decline", "Refuză"), `friendAct('${pair}',false)`, "ib");
    return `<div class="frow"><div class="who"${friend ? ` onclick="showFriend('${CLOUD_PRE + id}')"` : ""}><i>${initial(f.name)}</i><span>${name(f.id)}${friend && localStorage.getItem("oc-reply-" + f.id) ? `<small>${esc(localStorage.getItem("oc-reply-" + f.id))}</small>` : ""}${!friend && f.mine ? `<small>${L("Request sent", "Cerere trimisă")}</small>` : ""}</span></div><div class="acts">${actions}</div></div>`;
  }).join("");
  patch("frin", inbox + sent);
  patch("frlist", (rows || `<p>${L("Add a friend with their code.", "Adaugă un prieten cu codul lui.")}</p><button class="wide" onclick="$('occ').focus()">${L("Add a friend", "Adaugă un prieten")}</button>`) + challengeOnce(list.some((f) => f.status == "accepted")));
}
const friendAct = (pair, ok) => answerFriend(pair, ok).then(liveFriends);
function removeFriend(pair) {
  const who = (cloudState().list || []).find((f) => f.pair == pair)?.name || "Friend";
  confirmBox(L(`Remove ${who} from friends?`, `Ștergi pe ${who} din prieteni?`), L("Remove", "Șterge"), () => friendAct(pair, false));
}
async function addFromRow() {
  const input = $("occ"),
    before = (cloudState().list || []).length;
  await addFriend();
  if ((cloudState().list || []).length > before) input.value = "";
  patchFriends();
}
function pingPick(to) {
  sheet(`<h2>${L("Send a Buzz!", "Trimite un Buzz!")}</h2><label>${L("Note (optional)", "Notă (opțional)")}<input id="pn" maxlength="100"></label>` +
    Object.keys(PING).map((k) => `<button onclick="pingFlavour('${esc(to)}','${k}')">${L(PING[k][0], PING[k][1])}</button>`).join(""));
}
function pingFlavour(to, kind) {
  const text = $("pn").value.trim();
  if (kind == "get_drink") return sendPing({ recipient_id: to, kind, note: text || null });
  const cans = [...new Map(S.log.filter((e) => !e.pw && e.flavour).map((e) => [fkey(e), e])).values()];
  window.pingCan = (i) => sendPing({ recipient_id: to, kind, note: text || null, flavour_key: fkey(cans[i]), brand_key: keysOf(cans[i].brand, cans[i].flavour).brandKey, brand_name: String(cans[i].brand).slice(0, 60), flavour_name: String(cans[i].flavour).slice(0, 60), ...(kind == "want_one" ? (cans[i].price > 0 ? { price: cans[i].price, currency: cur() } : {}) : { rating: rateOf(cans[i]) || null }) });
  sheet(`<h2>${L("Pick a flavour", "Alege o aromă")}</h2>` + (cans.map((e, i) => `<button onclick="pingCan(${i})">${esc(e.brand)} ${esc(e.flavour)}</button>`).join("") || `<p>${L("Your Collection is empty.", "Colecția ta e goală.")}</p>`));
}
function tryPing(id) {
  const p = pings.find((x) => x.id == id);
  if (!p?.flavour_name) return;
  const name = [p.brand_name, p.flavour_name].filter(Boolean).join(" ");
  if (!(S.wish ??= []).some((w) => wishName(w) == name)) S.wish.push(name);
  keep();
  note(L("Added to To try.", "Adăugat la De încercat."));
}
async function sendPing(body) {
  try {
    await rest("friend_pings", { method: "POST", body: { ...body, sender_id: (await session()).uid } });
    await liveFriends();
    note(L("Buzz sent.", "Buzz trimis."));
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
let live, beat, retryAt = 0, retryDelay = 5000;
function stopLive() {
  clearInterval(beat);
  const ws = live;
  live = null; // closed on purpose, so no back-off
  ws?.close();
}
async function startLive() {
  if (live || !window.WebSocket || Date.now() < retryAt) return;
  try {
    let { token } = await session();
    if (live || !$("fr")) return;
    const ws = (live = new WebSocket(`${CLOUD.url.replace(/^http/, "ws")}/realtime/v1/websocket?apikey=${CLOUD.key}&vsn=1.0.0`));
    const send = (topic, event, payload) => ws.readyState == 1 && ws.send(JSON.stringify({ topic, event, payload, ref: String(Date.now()) }));
    ws.onopen = () => {
      send("realtime:pings", "phx_join", { config: { postgres_changes: [{ event: "*", schema: "public", table: "friend_pings" }] }, access_token: token });
      beat = setInterval(async () => {
        if (!$("fr")) return stopLive();
        send("phoenix", "heartbeat", {});
        try {
          const fresh = (await session()).token;
          if (fresh != token) send("realtime:pings", "access_token", { access_token: (token = fresh) });
        } catch {}
      }, 25000);
    };
    ws.onmessage = async (m) => {
      let msg;
      try {
        msg = JSON.parse(m.data);
      } catch {
        return;
      }
      if (msg.event == "phx_reply" && msg.payload?.status == "ok") retryDelay = 5000;
      if (msg.event != "postgres_changes") return;
      await loadPings();
      patchFriends();
    };
    ws.onclose = () => {
      if (live != ws) return;
      clearInterval(beat);
      live = null;
      retryAt = Date.now() + retryDelay;
      retryDelay = Math.min(retryDelay * 2, 300000);
    };
  } catch {
    live = null;
  }
}
/* Pull down on Friends to refresh. */
let pingPull = null;
document.addEventListener("touchstart", (e) => (pingPull = $("fr") && !e.target.closest("#sheet > div")?.scrollTop ? e.touches[0].clientY : null), { passive: true });
document.addEventListener("touchend", (e) => {
  if (pingPull != null && e.changedTouches[0].clientY - pingPull > 110) refreshFriends(true);
  pingPull = null;
});
addEventListener("load", loadPings);
addEventListener("load", () => {
  if (new URLSearchParams(location.search).get("open") != "friends") return;
  history.replaceState(null, "", location.pathname);
  liveFriends();
});
navigator.serviceWorker?.addEventListener("message", (e) => e.data == "friends" && liveFriends());
const wake = () => document.hidden || ($("fr") ? refreshFriends() : loadPings());
addEventListener("visibilitychange", wake);
addEventListener("focus", wake);
