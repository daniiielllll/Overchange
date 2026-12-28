/* Remembers the open screen and half-typed form, so a recreated activity comes back where it was. */
let restoring = false,
  screenTimer;
function saveScreen() {
  if (restoring || !window.App?.screen) return;
  const fields = {};
  document.querySelectorAll("#m input[id]:not([type=password]),#m select[id]").forEach((el) => (fields[el.id] = el.value));
  App.screen(JSON.stringify({ tab, form, sel, brandF, query, span, rangeFrom, rangeTo, cardShape, P: +P, fields }));
}
function restoreScreen(json) {
  let x;
  try {
    x = JSON.parse(json);
  } catch (e) {
    return view();
  }
  restoring = true;
  ({ tab, form, sel, brandF, query, span = "month", rangeFrom = "", rangeTo = "", cardShape = "story" } = x);
  P = new Date(x.P);
  view();
  for (const id in x.fields) if ($(id)) $(id).value = x.fields[id];
  restoring = false;
}
