/* Themed list in place of the system pop-up, for every select outside Settings. */
function closePicker() {
  const p = document.getElementById("pick");
  if (p) p.remove();
  return !!p;
}
function openPicker(select) {
  closePicker();
  const shade = document.createElement("div"),
    frame = document.createElement("div"),
    list = document.createElement("div");
  shade.id = "pick";
  shade.onclick = (e) => e.target == shade && closePicker();
  [...select.options].filter((o) => !o.disabled).forEach((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = o.text;
    b.className = o.selected ? "go" : "";
    b.onclick = () => {
      closePicker();
      if (select.value == o.value) return;
      select.value = o.value;
      select.nextElementSibling.textContent = o.text + " ▾";
      select.dispatchEvent(new Event("change"));
    };
    list.appendChild(b);
  });
  frame.appendChild(list);
  shade.appendChild(frame);
  document.body.appendChild(shade);
  list.querySelector(".go")?.scrollIntoView({ block: "center" });
}
function dressSelects() {
  document.querySelectorAll("#m select:not([hidden]), #sheet select:not([hidden])").forEach((s) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "picked";
    b.textContent = (s.options[s.selectedIndex]?.text || "") + " ▾";
    b.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation(); // rating sits on a card that flips when tapped
      openPicker(s);
    };
    s.hidden = true;
    s.after(b);
  });
}
for (const id of ["m", "sheet"]) new MutationObserver(dressSelects).observe(document.getElementById(id), { childList: true, subtree: true });
