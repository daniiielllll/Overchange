/* Occasion tags, the two-hour reminder, and what happens on every new log. */
const TAGS = { workout: "Workout", study: "Study session", gaming: "Gaming", roadtrip: "Road trip" };
let menuTag = "",
  cheerTimer;
/* target is the code that receives the value, for example "form.tag=" */
function tagChips(current, target) {
  return (
    '<div class="chips wrap">' +
    Object.entries(TAGS)
      .map(
        ([k, n]) =>
          `<button class="${current == k ? "go" : ""}" onclick="pickTag(this,'${k}');${target}this.classList.contains('go')?'${k}':'';saveScreen()">${n}</button>`,
      )
      .join("") +
    "</div>"
  );
}
function pickTag(el) {
  const on = !el.classList.contains("go");
  el.parentNode.querySelectorAll("button").forEach((b) => b.classList.remove("go"));
  el.classList.toggle("go", on);
}
function cheer(msg) {
  const el = $("cheer");
  el.textContent = el.textContent ? el.textContent + " · " + msg : msg;
  clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => (el.textContent = ""), 7000);
}
const STACK_MS = 2 * 36e5;
function stackedWith(e) {
  return e.mg > 0
    ? S.log
        .filter((x) => x.t != e.t && x.mg > 0 && Math.abs(x.t - e.t) < STACK_MS)
        .sort((a, b) => Math.abs(a.t - e.t) - Math.abs(b.t - e.t))[0]
    : undefined;
}
function logged(e) {
  window.App?.feedback?.(S.sound !== false, S.haptic !== false);
  const other = stackedWith(e);
  if (other) {
    const min = Math.round(Math.abs(e.t - other.t) / 6e4);
    cheer(`Heads up: two caffeinated drinks ${min} min apart, ${Math.round(e.mg + other.mg)} mg together.`);
  }
}
function habitsView() {
  const rows = Object.entries(TAGS)
    .map(([k, n]) => {
      const l = S.log.filter((e) => e.tag == k);
      return l.length ? row(n, `${l.length} logged · ${Math.round(sum(l, "mg") / l.length)} mg each`) : "";
    })
    .join("");
  return "<h2>By occasion</h2>" + (rows || "<p>Tag a drink to see your habits here.</p>");
}
