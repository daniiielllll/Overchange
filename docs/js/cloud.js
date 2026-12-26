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
  if (!email || password.length < 6) return note("Enter your email and a password of at least 6 characters.");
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
    const friend_code = "OVC-" + [...crypto.getRandomValues(new Uint8Array(4))].map((n) => abc[n % 36]).join("");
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
  const token = cloudState().session?.token;
  wipeCloud();
  onlineSheet();
  if (token) await api("/auth/v1/logout?scope=local", { method: "POST", token }).catch(() => {});
}
function deleteAccount() {
  ask(
    "Delete your online account? Your drinks on this device stay.",
    async () => {
      try {
        await rest("rpc/delete_my_account", { method: "POST", body: {} });
        await signOut();
        note("Account deleted.");
      } catch (e) {
        fail(e);
      }
    },
    "Delete Account",
  );
}

/* ---- snapshot upload ---- */
async function pushSnapshot(background) {
  const { uid } = await session(),
    snap = buildFriendSnapshot();
  while (snap.flavours.length && new TextEncoder().encode(JSON.stringify(snap)).length > 55000) snap.flavours.pop();
  const payload_hash = [...new Uint8Array(await sha256(JSON.stringify({ ...snap, lastUpdated: 0 })))].map((b) => b.toString(16).padStart(2, "0")).join("");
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
async function pullFriends() {
  const { uid } = await session(),
    links = await rest("friendships?select=pair_id,user_a,user_b,requester_id,status"),
    other = (l) => (l.user_a == uid ? l.user_b : l.user_a),
    ids = links.map(other).join(","),
    people = ids ? await rest(`profiles?id=in.(${ids})&select=id,display_name,friend_code`) : [],
    snaps = ids ? await rest(`snapshots?user_id=in.(${ids})&select=user_id,payload`) : [];
  const list = links.map((l) => {
    const p = people.find((x) => x.id == other(l));
    return { pair: l.pair_id, id: other(l), status: l.status, mine: l.requester_id == uid, name: p?.display_name || p?.friend_code || "Friend" };
  });
  const friends = savedFriends().filter((f) => !f.friendId.startsWith(CLOUD_PRE));
  for (const s of snaps) {
    const p = list.find((x) => x.id == s.user_id),
      snap = parseSnapshot(JSON.stringify({ ...s.payload, friendId: CLOUD_PRE + s.user_id }));
    if (p?.status == "accepted" && snap) friends.push({ friendId: snap.friendId, nickname: p.name.slice(0, 30), lastUpdated: snap.lastUpdated, snapshotJson: JSON.stringify(snap) });
  }
  S.friends = friends;
  keep();
  cloudPut({ list, pulled: Date.now() });
}
async function syncNow(quiet) {
  try {
    await pushSnapshot();
    await pullFriends();
    if ($("ocf")) onlineSheet();
    if (!quiet) note("Synced.");
  } catch (e) {
    fail(e);
  }
}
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
  const barcodes = Object.entries({ ...S.codes, ...S.customBarcodes }).map(([code, d]) => ({ code, brand: d.brand, flavour: d.flavour, each: d.each, per: d.per, zero: d.zero ?? null }));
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
function onlineSheet() {
  const c = cloudState(),
    title = `<h2>${L("Account", "Cont")}</h2>`,
    btn = (t, fn, cls = "") => `<button class="${cls}" onclick="${fn}">${t}</button>`,
    close = btn(L("Close", "Închide"), "shut()");
  if (!cloudReady()) return sheet(title + `<p>${L("Accounts are not set up in this build.", "Conturile nu sunt configurate în această versiune.")}</p>` + close);
  if (!c.session)
    return sheet(
      title + `<p>${L("Optional. Shares your totals, spending and flavour list with friends you accept.", "Opțional. Totalurile, cheltuielile și aromele tale sunt partajate cu prietenii acceptați.")}</p>` +
        btn(L("Continue with Google", "Continuă cu Google"), "googleSignIn()", "go") +
        `<label>Email<input id="oce" type="email" autocapitalize="off"></label><label>${L("Password", "Parolă")}<input id="ocp" type="password"></label><div class="two">${btn(L("Sign in", "Conectare"), "signIn()")}${btn(L("Sign up", "Cont nou"), "signIn(true)")}</div>` + close,
    );
  const name = myProfile().name || "";
  sheet(
    `<div id="ocf">${title}<div class="avatar">${esc((name.trim()[0] || "?").toUpperCase())}</div>` +
      `<label>${L("Display name", "Nume afișat")}<input maxlength="30" value="${esc(name)}" onchange="S.me.name=this.value.trim().slice(0,30);keep()"></label>` +
      `<p><b>${esc(c.code || "")}</b> ${btn(L("Copy", "Copiază"), "copyCode()")}</p>` +
      btn(L("Sync now", "Sincronizează"), "syncNow()", "go") +
      `<details><summary>${L("Share codes", "Coduri de partajare")}</summary>${btn(L("Share my theme", "Partajează tema"), "uploadTheme()")}${btn(L("Share my barcodes", "Partajează codurile de bare"), "uploadPack()")}<label>${L("Share code", "Cod de partajare")}<input id="ocs" autocapitalize="characters"></label>${btn(L("Get", "Descarcă"), "fetchShared()")}</details>` +
      `<div class="two">${btn(L("Sign out", "Deconectare"), "signOut()")}${btn(L("Delete Account", "Șterge contul"), "deleteAccount()")}</div>${close}</div>`,
  );
}
function copyCode() {
  const done = () => note(L("Copied.", "Copiat.")),
    no = () => note(cloudState().code);
  navigator.clipboard ? navigator.clipboard.writeText(cloudState().code).then(done, no) : no();
}
let pullY = null;
document.addEventListener("touchstart", (e) => (pullY = $("ocf") && !e.target.closest("#sheet > div")?.scrollTop ? e.touches[0].clientY : null), { passive: true });
document.addEventListener("touchend", (e) => {
  if (pullY != null && e.changedTouches[0].clientY - pullY > 110) syncNow();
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
