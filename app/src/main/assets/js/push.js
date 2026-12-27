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
  await rest("rpc/register_device", { method: "POST", keepalive: true, body: { p_token: token, p_kind: inApk() ? "fcm" : "web", p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone, p_last_day: lastDay(), p_remind: !!cloudState().remind } });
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
    note("Notifications on.");
  } catch (e) {
    fail(e);
  }
}
async function disablePush() {
  try {
    const token = await pushAddress();
    if (token) await rest(`push_devices?token=eq.${encodeURIComponent(token)}`, { method: "DELETE" });
    cloudPut({ push: false, remind: false });
  } catch (e) {
    fail(e);
  }
}
const pushSheet = () => sheet(`<h2>Notifications</h2><button onclick="enablePush(false)">Pings only</button><button onclick="enablePush(true)">Pings + streak reminder</button><button onclick="disablePush();shut()">Off</button>`);
addEventListener("load", () => syncPush().catch(() => {}));
document.addEventListener("visibilitychange", () => document.hidden && syncPush().catch(() => {}));
