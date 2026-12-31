/* Optional Online Friends (Supabase). Nothing here touches the network unless signed in or signing in.
   Session and cache live outside S, so backups never carry tokens. */
const OC_KEY = "oc-cloud",
  OC_APP_LINK = "overcharge://auth",
  CLOUD_PRE = "cloud-";
const cloudState = () => {
  try {
    return JSON.parse(localStorage.getItem(OC_KEY)) || {};
  } catch (e) {
    return {};
  }
};
const cloudPut = (o) => localStorage.setItem(OC_KEY, JSON.stringify({ ...cloudState(), ...o }));
const cloudReady = () => !!(CLOUD.url && CLOUD.key);
const b64url = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256 = (s) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));

async function api(path, { method = "GET", body, token, prefer, keepalive } = {}) {
  const res = await fetch(CLOUD.url.replace(/\/$/, "") + path, {
    method,
    keepalive,
    headers: { apikey: CLOUD.key, "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }), ...(prefer && { Prefer: prefer }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text(),
    data = text ? JSON.parse(text) : null;
  if (!res.ok) throw Object.assign(new Error(data?.msg || data?.message || data?.error_description || res.status), { code: data?.code, status: res.status });
  return data;
}
function keepSession(s) {
  cloudPut({ session: { token: s.access_token, refresh: s.refresh_token, exp: Date.now() + s.expires_in * 1000, uid: s.user.id } });
}
let refreshing;
async function session() {
  const s = cloudState().session;
  if (!s) throw new Error("Sign in first.");
  if (s.exp - 60000 > Date.now()) return s;
  refreshing ||= api("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh } })
    .then(keepSession)
    .catch((e) => {
      if (e.status == 400 || e.status == 401) wipeCloud();
      throw e;
    })
    .finally(() => (refreshing = null));
  await refreshing;
  return cloudState().session;
}
const rest = async (path, opt = {}) => api("/rest/v1/" + path, { ...opt, token: (await session()).token });
const fail = (e) => note(e instanceof TypeError ? "You are offline. Try again later." : e.message);

/* ---- sign in ---- */
async function signIn(create) {
  const email = val("oce"),
    password = $("ocp").value;
  const min = create ? 8 : 6; // older accounts may have 6 or 7
  if (!email || password.length < min) return note(`Enter your email and a password of at least ${min} characters.`);
  try {
    const s = await api(create ? "/auth/v1/signup" : "/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
    if (!s.access_token) return note("Check your email to confirm, then sign in.");
    keepSession(s);
    await afterSignIn();
  } catch (e) {
    fail(e);
  }
}
async function googleSignIn() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32))),
    android = !window.ocWeb,
    back = android ? OC_APP_LINK : location.origin + location.pathname;
  cloudPut({ verifier });
  const url = `${CLOUD.url.replace(/\/$/, "")}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}&code_challenge=${b64url(await sha256(verifier))}&code_challenge_method=s256`;
  if (android) App.openUrl(url);
  else location.href = url;
}
async function cloudCallback(code) {
  const { verifier } = cloudState();
  if (!verifier || !code || !cloudReady()) return;
  try {
    keepSession(await api("/auth/v1/token?grant_type=pkce", { method: "POST", body: { auth_code: code, code_verifier: verifier } }));
    cloudPut({ verifier: null });
    await afterSignIn();
  } catch (e) {
    fail(e);
  }
}
async function ensureProfile() {
  const { uid } = await session(),
    [mine] = await rest(`profiles?id=eq.${uid}&select=friend_code`);
  if (mine) return cloudPut({ code: mine.friend_code });
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  for (let i = 0; i < 8; i++) {
    const friend_code = "OVC-" + [...crypto.getRandomValues(new Uint8Array(8))].map((n) => abc[n % 36]).join("");
    try {
      await rest("profiles", { method: "POST", body: { id: uid, friend_code, display_name: myProfile().name } });
      return cloudPut({ code: friend_code });
    } catch (e) {
      if (e.code != "23505") throw e;
    }
  }
  throw new Error("Could not create a friend code. Try again.");
}
async function afterSignIn() {
  await ensureProfile();
  onlineSheet();
  await syncNow(true);
}
function wipeCloud() {
  localStorage.removeItem(OC_KEY);
  S.friends = savedFriends().filter((f) => !f.friendId.startsWith(CLOUD_PRE));
  keep();
}
async function signOut() {
  if (typeof disablePush == "function") await disablePush();
  const token = cloudState().session?.token;
  wipeCloud();
  onlineSheet();
  if (token) await api("/auth/v1/logout?scope=local", { method: "POST", token }).catch(() => {});
}
function deleteAccount() {
  confirmBox(
    L("Delete your account? This will permanently remove your account, friend code, and synced data. It cannot be undone. Drinks on this device stay.", "Ștergi contul? Contul, codul de prieten și datele sincronizate vor fi șterse definitiv. Drinkurile de pe acest dispozitiv rămân."),
    L("Delete Account", "Șterge contul"),
    async () => {
      try {
        await rest("rpc/delete_my_account", { method: "POST", body: {} });
        await signOut();
        note("Account deleted.");
      } catch (e) {
        fail(e);
      }
    },
  );
}

/* ---- snapshot upload ---- */
async function pushSnapshot(background) {
  const { uid } = await session(),
    snap = buildFriendSnapshot();
  while (snap.flavours.length && new TextEncoder().encode(JSON.stringify(snap)).length > 55000) snap.flavours.pop();
  const payload_hash = [...new Uint8Array(await sha256(JSON.stringify({ ...snap, lastUpdated: 0, accent: S.accent || "" })))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (payload_hash == cloudState().hash) return;
  await rest("snapshots?on_conflict=user_id", { method: "POST", prefer: "resolution=merge-duplicates", keepalive: background, body: { user_id: uid, payload: snap, payload_hash } });
  await rest(`profiles?id=eq.${uid}`, { method: "PATCH", keepalive: background, body: { display_name: snap.nickname, theme_accent: String(S.accent || "").slice(0, 32) } });
  cloudPut({ hash: payload_hash });
}
let lastPush = 0;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState != "hidden" || !cloudReady() || !cloudState().session || Date.now() - lastPush < 30000) return;
  lastPush = Date.now();
  pushSnapshot(true).catch(() => {});
});

/* ---- friends ---- */
async function friendList() {
  const { uid } = await session(),
    links = await rest("friendships?select=pair_id,user_a,user_b,requester_id,status"),
    other = (l) => (l.user_a == uid ? l.user_b : l.user_a),
    ids = links.map(other).join(","),
    people = ids ? await rest(`profiles?id=in.(${ids})&select=id,display_name,friend_code`) : [];
  const list = links
    .map((l) => {
      const p = people.find((x) => x.id == other(l));
      return { pair: l.pair_id, id: other(l), status: l.status, mine: l.requester_id == uid, name: p?.display_name || p?.friend_code || "Friend" };
    })
    .sort((a, b) => a.pair.localeCompare(b.pair));
  return { ids, list };
}
async function pullFriends() {
  const { ids, list } = await friendList(),
    snaps = ids ? await rest(`snapshots?user_id=in.(${ids})&select=user_id,payload`) : [];
  const old = new Map(savedFriends().map((f) => [f.friendId, f]));
  const friends = savedFriends().filter((f) => !f.friendId.startsWith(CLOUD_PRE));
  for (const s of snaps) {
    const p = list.find((x) => x.id == s.user_id),
      snap = parseSnapshot(JSON.stringify({ ...s.payload, friendId: CLOUD_PRE + s.user_id }));
    if (p?.status == "accepted" && snap) {
      const was = old.get(snap.friendId);
      friends.push({ friendId: snap.friendId, nickname: was?.custom ? was.nickname : p.name.slice(0, 30), custom: !!was?.custom, lastUpdated: snap.lastUpdated, snapshotJson: JSON.stringify(snap) });
    }
  }
  S.friends = friends;
  keep();
  cloudPut({ list, pulled: Date.now() });
}
async function syncNow(quiet) {
  try {
    await pushSnapshot();
    await pullFriends();
    if (!quiet) note("Synced.");
  } catch (e) {
    fail(e);
  }
}
/* Light check for the 5 s refresh: the heavier friend snapshots load only when the list changed or a minute has passed. */
async function pollFriends() {
  const { list } = await friendList();
  if (JSON.stringify(list) != JSON.stringify(cloudState().list || []) || Date.now() - (cloudState().pulled || 0) > 60000) await pullFriends();
}
let autoSynced = 0;
function autoSync() {
  if (!cloudReady() || !cloudState().session || Date.now() - autoSynced < 30000) return;
  autoSynced = Date.now();
  pushSnapshot().then(pullFriends).catch(() => {});
}
addEventListener("load", autoSync);
addEventListener("focus", autoSync);
async function addFriend() {
  try {
    const { uid } = await session(),
      [p] = await rest("rpc/lookup_friend_by_code", { method: "POST", body: { p_code: val("occ") } });
    if (!p) return note("No one has that friend code.");
    const [user_a, user_b] = [uid, p.id].sort();
    await rest("friendships", { method: "POST", body: { pair_id: user_a + "_" + user_b, user_a, user_b, requester_id: uid } });
    await syncNow(true);
    note("Request sent.");
  } catch (e) {
    e.code == "23505" ? note("You already have a request or friendship with them.") : fail(e);
  }
}
async function answerFriend(pair, accept) {
  try {
    await rest(`friendships?pair_id=eq.${pair}`, accept ? { method: "PATCH", body: { status: "accepted" } } : { method: "DELETE" });
    await syncNow(true);
  } catch (e) {
    fail(e);
  }
}

/* ---- short codes ---- */
async function uploadShared(kind, title, payload) {
  if (new TextEncoder().encode(JSON.stringify(payload)).length > 55000) return note("That is too large to share online.");
  try {
    const [row] = await rest("shared_packs", { method: "POST", prefer: "return=representation", body: { kind, title, payload } });
    sheet(`<label>Share code<input readonly value="${esc(row.code)}" onfocus="this.select()"></label><button onclick="onlineSheet()">Back</button>`);
  } catch (e) {
    fail(e);
  }
}
const uploadTheme = () => uploadShared("theme", "Theme", { code: themeCode(draft()) });
function uploadPack() {
  const barcodes = Object.entries({ ...S.codes, ...S.customBarcodes }).filter(([c]) => c == bare(c)).map(([code, d]) => ({ code, brand: d.brand, flavour: d.flavour, each: d.each, per: d.per, zero: d.zero ?? null }));
  if (!barcodes.length) return note("No saved barcodes yet.");
  uploadShared("barcode_pack", "Barcode pack", { version: 1, packName: "Online pack", barcodes });
}
async function fetchShared() {
  try {
    const [row] = await rest("rpc/get_shared_pack", { method: "POST", body: { p_code: val("ocs") } });
    if (!row) return note("Nothing found for that code.");
    if (row.kind == "barcode_pack") return previewPack(row.payload);
    const t = parseTheme(String(row.payload.code));
    if (!t) return note("That theme code is not valid.");
    ask(
      "Use this theme?",
      () => {
        S.custom = t;
        S.theme = "Custom";
        keep();
        view();
      },
      "Use theme",
    );
  } catch (e) {
    fail(e);
  }
}

/* ---- screen ---- */
const USER_ICON = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>';
const COPY_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/></svg>';
const initial = (n) => (n.trim() ? esc([...n.trim()][0].toUpperCase()) : USER_ICON);
const modalHead = (title, extra = "") => `<div class="mhead"><h2>${title}</h2>${extra}<button class="ib" aria-label="${L("Close", "Închide")}" onclick="shut()">✕</button></div>`;
/* Small dialog over the open modal. It uses the #pick overlay, so Back closes it. */
function confirmBox(text, label, fn) {
  closePicker();
  const shade = document.createElement("div");
  shade.id = "pick";
  shade.innerHTML = `<div role="alertdialog" aria-modal="true"><div class="md conf"><p>${esc(text)}</p><div class="two"><button type="button">${L("Cancel", "Anulează")}</button><button type="button" class="go">${esc(label)}</button></div></div></div>`;
  const [no, ok] = shade.querySelectorAll("button");
  no.onclick = closePicker;
  ok.onclick = () => (closePicker(), fn());
  shade.onclick = (e) => e.target == shade && closePicker();
  document.body.appendChild(shade);
}
function accountCard() {
  const c = cloudState(),
    btn = (t, fn, cls = "") => `<button class="${cls}" onclick="${fn}">${t}</button>`;
  if (!cloudReady()) return `<div class="card md"><p>${L("Accounts are not set up in this build.", "Conturile nu sunt configurate în această versiune.")}</p></div>`;
  if (!c.session)
    return (
      `<div class="card md"><p>${L("Optional. Shares your totals, spending and flavour list with friends you accept.", "Opțional. Totalurile, cheltuielile și aromele tale sunt partajate cu prietenii acceptați.")}</p>` +
        `<label>Email<input id="oce" type="email" autocapitalize="off"></label><label>${L("Password", "Parolă")}<input id="ocp" type="password"></label>` +
        btn(L("Create account", "Creează cont"), "signIn(true)", "go wide") +
        btn(L("Sign in", "Conectare"), "signIn()", "wide") +
        btn(L("Continue with Google", "Continuă cu Google"), "googleSignIn()", "wide") +
        `<p><small>${L("Barcodes you save are shared with all users, with or without an account: only brand, flavour, size and caffeine.", "Codurile salvate sunt partajate cu toți utilizatorii, cu sau fără cont: doar marca, aroma, mărimea și cofeina.")}</small></p>` +
        `</div>`
    );
  const name = myProfile().name || "";
  return (
    `<div id="ocf" class="card md"><div class="avatar" id="ocav">${initial(name)}</div>` +
      `<label>${L("Display name", "Nume afișat")} <small id="ocsaved" role="status"></small><input maxlength="30" value="${esc(name)}" oninput="$('ocav').innerHTML=initial(this.value)" onchange="saveName(this.value)"></label>` +
      (c.code
        ? `<button class="codepill" onclick="copyCode(this)"><code>${esc(c.code)}</code><span>${COPY_ICON}</span></button>`
        : btn(L("Create account", "Creează cont"), "finishSetup()", "go wide")) +
      `<details><summary>${L("Share codes", "Coduri de partajare")}</summary>${btn(L("Share my theme", "Partajează tema"), "uploadTheme()", "wide")}${btn(L("Share my barcodes", "Partajează codurile de bare"), "uploadPack()", "wide")}<label>${L("Share code", "Cod de partajare")}<input id="ocs" autocapitalize="characters"></label>${btn(L("Get", "Descarcă"), "fetchShared()", "wide")}</details>` +
      `<hr>${btn(L("Sign out", "Deconectare"), "signOut()", "wide")}${btn(L("Delete Account", "Șterge contul"), "deleteAccount()", "danger wide")}` +
    `<hr><p><small>${L("Barcodes you save are shared with all users: only brand, flavour, size and caffeine. No photos, prices or history.", "Codurile salvate sunt partajate cu toți utilizatorii: doar marca, aroma, mărimea și cofeina. Fără poze, prețuri sau istoric.")}</small></p>` +
    `<hr><p><small>${L("Move your drinks to another device signed in to this account. Photos stay here.", "Mută băuturile pe alt dispozitiv conectat la acest cont. Pozele rămân aici.")}</small></p><button class="wide" onclick="sendTransfer()">${L("Send to other device", "Trimite pe alt dispozitiv")}</button><button class="wide" onclick="receiveTransfer()">${L("Receive on this device", "Primește pe acest dispozitiv")}</button>` +
    `</div>`
  );
}
/* The account lives on its own page, not in a pop-up. */
function onlineSheet() {
  shut();
  setTab = "Account";
  go("Settings");
}
const finishSetup = () => ensureProfile().then(onlineSheet).then(autoSync).catch(fail);
async function saveName(value) {
  myProfile().name = value.trim().slice(0, 30);
  keep();
  const say = (t) => $("ocsaved") && ($("ocsaved").textContent = t);
  try {
    await pushSnapshot();
    say(L("Saved", "Salvat"));
  } catch (e) {
    say(L("Saved on this device", "Salvat pe dispozitiv"));
  }
}
function copyCode(pill) {
  const code = cloudState().code,
    done = () => {
      const s = pill.querySelector("span");
      s.textContent = L("Copied!", "Copiat!");
      setTimeout(() => (s.innerHTML = COPY_ICON), 1500);
    },
    old = () => {
      const t = document.createElement("textarea");
      t.value = code;
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand("copy");
      t.remove();
      ok ? done() : note(code);
    };
  navigator.clipboard ? navigator.clipboard.writeText(code).then(done, old) : old();
}
let pullY = null;
document.addEventListener("touchstart", (e) => (pullY = $("ocf") && !window.scrollY ? e.touches[0].clientY : null), { passive: true });
document.addEventListener("touchend", (e) => {
  if (pullY != null && e.changedTouches[0].clientY - pullY > 110) autoSync();
  pullY = null;
});

/* Google sign-in returning to the web app */
if (window.ocWeb) {
  const code = new URLSearchParams(location.search).get("code");
  if (code) {
    history.replaceState(null, "", location.pathname);
    addEventListener("load", () => cloudCallback(code));
  }
}

/* ---- shared drink list ----
   Barcode facts only (brand, flavour, size, caffeine). No photos, prices or history.
   Everyone receives the list; every user adds to it automatically. */
const DRINKS_KEY = "oc-drinks";
const drinkCache = () => {
  try {
    return JSON.parse(localStorage.getItem(DRINKS_KEY)) || { codes: {}, at: 0 };
  } catch (e) {
    return { codes: {}, at: 0 };
  }
};
let community = drinkCache();
const builtInCatalog = catalog;
catalog = () => ({ ...community.codes, ...builtInCatalog() });

const goodCode = (c) =>
  /^(\d{8}|\d{12,14})$/.test(c) &&
  (10 - ([...c.slice(0, -1)].reverse().reduce((t, d, i) => t + d * (i % 2 ? 1 : 3), 0) % 10)) % 10 == +c.at(-1);

async function pullDrinks() {
  if (Date.now() - community.at < 3600000) return;
  const codes = {};
  for (let offset = 0; offset < 20000; offset += 1000) {
    const rows = await api(`/rest/v1/shared_drinks?select=code,brand,flavour,ml,mg,zero&order=code&limit=1000&offset=${offset}`);
    for (const r of rows) codes[r.code] = { brand: r.brand, flavour: r.flavour, each: r.ml, per: r.mg, zero: r.zero };
    if (rows.length < 1000) break;
  }
  let more = community.editions || {};
  try {
    const found = {};
    for (let offset = 0; offset < 20000; offset += 1000) {
      const rows = await api(`/rest/v1/shared_editions?select=code,brand,flavour,ml,mg,zero&order=code,brand,flavour&limit=1000&offset=${offset}`);
      for (const r of rows) (found[r.code] ??= []).push({ brand: String(r.brand), flavour: String(r.flavour), each: +r.ml, per: +r.mg, zero: r.zero });
      if (rows.length < 1000) break;
    }
    more = found;
  } catch (e) {
    /* Table not set up yet: barcodes keep one shared name each. */
  }
  community = { codes, editions: more, at: Date.now() };
  localStorage.setItem(DRINKS_KEY, JSON.stringify(community));
}
sharedCans = (code) => community.editions?.[code] || [];

/* Cans you keep together on one barcode are listed for everyone. */
const SENT_EDITIONS = "oc-sent-editions";
async function shareEditions() {
  const sent = JSON.parse(localStorage.getItem(SENT_EDITIONS) || "[]"),
    rows = [...new Set(Object.keys(S.customBarcodes || {}).map(bare))]
      .filter((code) => goodCode(code) && editions(code).length > 1)
      .flatMap((code) =>
        slotsOf(code).map((k) => {
          const d = S.customBarcodes[k];
          return { code, brand: String(d.brand || "").trim().slice(0, 60), flavour: String(d.flavour || "").trim().slice(0, 60), ml: Math.round(+d.each), mg: Math.round(+d.per), zero: typeof d.zero == "boolean" ? d.zero : null };
        }),
      )
      .filter((r) => r.brand && r.ml >= 50 && r.ml <= 1000 && r.mg >= 1 && r.mg <= 500 && !sent.includes(JSON.stringify(r)))
      .slice(0, 50);
  if (!rows.length) return;
  const send = cloudState().session ? rest : (path, opt) => api("/rest/v1/" + path, opt);
  const result = await send("rpc/submit_editions", { method: "POST", body: { items: rows, device: deviceKey() } });
  rows.forEach((r, i) => {
    const status = result?.[i];
    if (status && status != "limited") sent.push(JSON.stringify(r));
  });
  localStorage.setItem(SENT_EDITIONS, JSON.stringify(sent));
  community.at = 0; // read the list again next time
}
/* What was last sent for each barcode, so only new cans and edits go out. */
const SENT_KEY = "oc-sent";
function deviceKey() {
  let k = localStorage.getItem("oc-device");
  if (!k) localStorage.setItem("oc-device", (k = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")));
  return k;
}
async function shareDrinks() {
  const known = builtInCatalog(),
    sent = JSON.parse(localStorage.getItem(SENT_KEY) || "{}"),
    rows = Object.entries({ ...S.codes, ...S.customBarcodes })
      .map(([code, d]) => ({
        code,
        brand: String(d.brand || "").trim().slice(0, 60),
        flavour: String(d.flavour || "").trim().slice(0, 60),
        ml: Math.round(+d.each),
        mg: Math.round(+d.per),
        zero: typeof d.zero == "boolean" ? d.zero : null,
      }))
      .filter((r) => goodCode(r.code) && editions(r.code).length < 2 && !known[r.code] && r.brand && r.ml >= 50 && r.ml <= 1000 && r.mg >= 1 && r.mg <= 500 && sent[r.code] != JSON.stringify(r))
      .slice(0, 50);
  if (!rows.length) return;
  // the server checks every row; signed in or not
  const send = cloudState().session ? rest : (path, opt) => api("/rest/v1/" + path, opt);
  const result = await send("rpc/submit_drinks", { method: "POST", body: { items: rows, device: deviceKey() } });
  for (const r of rows) {
    const status = result?.[r.code];
    if (!status || status == "limited") continue; // try again later
    sent[r.code] = JSON.stringify(r);
    if (status == "added" || status == "updated") community.codes[r.code] = { brand: r.brand, flavour: r.flavour, each: r.ml, per: r.mg, zero: r.zero };
  }
  localStorage.setItem(SENT_KEY, JSON.stringify(sent));
  localStorage.setItem(DRINKS_KEY, JSON.stringify(community));
}
let drinksBusy = false;
async function syncDrinks() {
  if (drinksBusy || !cloudReady() || S.offline) return;
  drinksBusy = true;
  try {
    await pullDrinks();
    await shareDrinks();
    await shareEditions();
  } catch (e) {
    /* Offline or not set up yet: the saved list keeps working. */
  }
  drinksBusy = false;
}
addEventListener("load", syncDrinks);
addEventListener("focus", syncDrinks);
document.addEventListener("visibilitychange", syncDrinks);

/* ---- one-time transfer to another device ----
   The log without photos waits online until the other device (same account) takes it, for 15 minutes at most. */
const noPictures = (key, v) => (["photo", "img", "pic", "cover", "seen", "seenMeta"].includes(key) || (typeof v == "string" && v.startsWith("data:")) ? undefined : v);

async function sendTransfer() {
  if (!S.log.length) return note(L("There are no drinks to send.", "Nu există băuturi de trimis."));
  try {
    const { uid } = await session(),
      payload = JSON.stringify(JSON.parse(backupJson()), noPictures);
    if (new TextEncoder().encode(payload).length > 4000000) return note(L("Your log is too large. Use a backup file.", "Jurnalul e prea mare. Folosește un fișier de backup."));
    await rest(`transfers?user_id=eq.${uid}`, { method: "DELETE" });
    await rest("transfers", { method: "POST", body: { payload } });
    note(L("Sent. On the other device, tap Receive within 15 minutes.", "Trimis. Pe celălalt dispozitiv apasă Primește în 15 minute."));
  } catch (e) {
    fail(e);
  }
}
async function receiveTransfer() {
  try {
    const { uid } = await session(),
      data = await rest("rpc/get_transfer", { method: "POST", body: {} });
    if (!data) return note(L("Nothing waiting. Tap Send on the other device first.", "Nu există nimic. Apasă întâi Trimite pe celălalt dispozitiv."));
    restore(
      data,
      (x) => {
        // pictures are never sent, so this device keeps its own
        const photos = new Map(S.log.map((e) => [e.id, e.photo]));
        for (const e of x.log) e.photo = photos.get(e.id) || "";
        for (const k of ["cover", "seen", "seenMeta"]) if (S[k]) x[k] = S[k];
        if (applyBackup(x)) rest(`transfers?user_id=eq.${uid}`, { method: "DELETE" }).catch(() => {});
      },
      L("Drinks that are only on this device will be removed.", "Băuturile care sunt doar pe acest dispozitiv vor fi șterse."),
    );
  } catch (e) {
    fail(e);
  }
}

