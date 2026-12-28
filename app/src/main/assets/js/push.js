/* Push notifications: FCM in the APK, Web Push in browsers. */
const VAPID_PUBLIC = "BAmSD3fKAU82_d0yihSGX1QQWoSNM0RN9HowCYIm8ExhnVbcU2_ywvS-bP0n1fvb9ouAH__swWjDNE63WQcd5Rg"; // paste your public VAPID key
const inApk = () => !!window.App?.pushToken;
const lastDay = () => S.log.filter((e) => e.cans).map((e) => dayOf(e)).sort().pop() || null;
async function pushAddress() {
  if (inApk()) return App.pushToken();
  if (!("PushManager" in window) || !VAPID_PUBLIC) return "";
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  return sub ? JSON.stringify(sub) : "";
}
async function syncPush() {
  if (!cloudState().push || !cloudState().session) return;
  const token = await pushAddress();
  if (!token) return;
  await rest("rpc/register_device", { method: "POST", keepalive: true, body: { p_token: token, p_kind: inApk() ? "fcm" : "web", p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone, p_last_day: lastDay(), p_remind: !!cloudState().remind, p_lang: lang() } });
  localStorage.removeItem("oc-unreg");
}
async function enablePush(remind) {
  try {
    if (inApk()) App.askPush();
    else {
      if (!("PushManager" in window)) throw new Error("Not supported here. On iPhone, add the app to the Home Screen first.");
      if (!VAPID_PUBLIC) throw new Error("VAPID key is missing.");
      if ((await Notification.requestPermission()) != "granted") throw new Error("Notifications are blocked.");
      const key = Uint8Array.from(atob(VAPID_PUBLIC.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }
    cloudPut({ push: true, remind });
    await syncPush();
    shut();
    if (document.querySelector(".tabs")) view();
    note("Notifications on.");
  } catch (e) {
    fail(e);
  }
}
async function disablePush() {
  try {
    const token = await pushAddress();
    if (token) localStorage.setItem("oc-unreg", token); // kept until the server confirms
    cloudPut({ push: false, remind: false });
    await flushUnreg();
  } catch (e) {
    fail(e);
  }
}
async function flushUnreg() {
  const token = localStorage.getItem("oc-unreg");
  if (!token || !cloudReady()) return;
  await api("/rest/v1/rpc/unregister_device", { method: "POST", body: { p_token: token } });
  localStorage.removeItem("oc-unreg");
}
addEventListener("load", () => flushUnreg().catch(() => {}));
addEventListener("online", () => flushUnreg().catch(() => {}));
const canPush = () => inApk() || "PushManager" in window;
const choices = () => `<button class="go" onclick="enablePush(true)">${L("Buzzes + streak reminder", "Buzz-uri + memento serie")}</button><button onclick="enablePush(false)">${L("Buzzes only", "Doar buzz-uri")}</button>`;
/* Settings > General */
function pushCard() {
  const s = cloudState(),
    title = `<h2>${L("Notifications", "Notificări")}</h2>`;
  if (!s.session) return `<div class="card">${title}<p><small>${L("Sign in to turn on notifications.", "Conectează-te ca să activezi notificările.")}</small></p></div>`;
  if (!canPush()) return `<div class="card">${title}<p><small>${L("Not supported here. On iPhone, add the app to the Home Screen.", "Indisponibil aici. Pe iPhone, adaugă aplicația pe ecranul principal.")}</small></p></div>`;
  const now = !s.push ? L("Off", "Oprit") : s.remind ? L("Buzzes + streak reminder", "Buzz-uri + memento serie") : L("Buzzes only", "Doar buzz-uri");
  return `<div class="card">${title}<p>${now}</p>${choices()}<button onclick="disablePush().then(view)">${L("Off", "Oprit")}</button></div>`;
}
/* Asked once after sign-in. The browser's own dialog needs a tap, so this comes first. */
function askOnOpen() {
  const s = cloudState();
  if (!s.session || s.push || s.asked || !canPush() || $("sheet").innerHTML) return;
  cloudPut({ asked: true });
  sheet(`<h2>${L("Turn on notifications?", "Activezi notificările?")}</h2>${choices()}<button onclick="shut()">${L("Not now", "Nu acum")}</button>`);
}
addEventListener("load", () => setTimeout(askOnOpen, 1500));
addEventListener("load", () => syncPush().catch(() => {}));
document.addEventListener("visibilitychange", () => document.hidden && syncPush().catch(() => {}));
