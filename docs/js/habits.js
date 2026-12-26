/* Tags on older drinks (still shown in history), and what happens on every new log. */
const TAGS = { workout: "Workout", study: "Study session", gaming: "Gaming", roadtrip: "Road trip" };
let cheerTimer;
function cheer(msg) {
  const el = $("cheer");
  el.textContent = el.textContent ? el.textContent + " · " + msg : msg;
  clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => (el.textContent = ""), 7000);
}
/* One vibration per action: the strongest kind asked for during the same tap wins. */
const BUZZ = ["tap", "choice", "nav", "remove", "log", "badge"];
let buzzing = -1;
function buzz(kind) {
  if (S.haptic === false) return;
  if (buzzing < 0)
    setTimeout(() => {
      if (S.haptic !== false) window.App?.tick?.(BUZZ[buzzing], !!S.strong);
      buzzing = -1;
    });
  buzzing = Math.max(buzzing, BUZZ.indexOf(kind));
}
function logged() {
  buzz("log");
  window.App?.feedback?.(S.sound !== false, false);
}
