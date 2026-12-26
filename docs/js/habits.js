/* Tags on older drinks (still shown in history), and what happens on every new log. */
const TAGS = { workout: "Workout", study: "Study session", gaming: "Gaming", roadtrip: "Road trip" };
let cheerTimer;
function cheer(msg) {
  const el = $("cheer");
  el.textContent = el.textContent ? el.textContent + " · " + msg : msg;
  clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => (el.textContent = ""), 7000);
}
function logged() {
  window.App?.feedback?.(S.sound !== false, S.haptic !== false);
}
