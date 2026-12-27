/* Start-up. */
document.addEventListener("input", () => {
  clearTimeout(screenTimer);
  screenTimer = setTimeout(saveScreen, 300);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveScreen();
  else if (!form) view();
});
/* Keep the focused field visible when the keyboard opens. */
window.addEventListener("resize", () => {
  const el = document.activeElement;
  if (el?.matches?.("input,select")) el.scrollIntoView({ block: "center" });
});
const before = window.App?.savedScreen?.();
try {
  loadState();
  before ? restoreScreen(before) : view();
  if (!bad) offerExternal();
  if (!bad && !unreadable && window.App?.clean) App.clean(JSON.stringify(S.log.map((e) => e.photo).concat(Object.values(S.seenMeta || {}).map((m) => m.ref)).filter(Boolean)));
  if (bad) note("Saved data was unreadable. Restore a backup.");
} catch (e) {
  note("Could not open your saved drinks: " + e.message);
  $("msg").onclick = () => location.reload();
}
/* Launcher shortcuts. */
function shortcut(action) {
  if (action == "scan") App.scan("can");
  else if (action == "add") addMenu();
  else if (action == "pre") pwList();
  else if (action == "friends") liveFriends();
}
// each kind of button has its own pattern; capture phase, so stopped events still count
const buzzKind = (b) =>
  b.id == "undo" || /^(delete|remove|undo|discard)/i.test(b.textContent.trim())
    ? "remove"
    : b.closest("nav, header, .tabs, .backbtn")
      ? "nav"
      : b.closest(".seg, .chips, .themes, #pick")
        ? "choice"
        : "tap";
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest?.("button");
    if (b) buzz(buzzKind(b));
  },
true,
);
/* Android reports the real cause here; the page itself only sees "Script error." */
function jsError(text) {
  $("msg").textContent = text;
}
