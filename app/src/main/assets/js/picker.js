/* Themed list in place of the system pop-up, for every select outside Settings. */
function closePicker() {
  const p = document.getElementById("pick");
  if (p) p.remove();
  return !!p;
}
function openPicker(select, anchor) {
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
  if (anchor?.closest?.("#m")) {
    const r = anchor.getBoundingClientRect(),
      top = r.bottom + 6;
    shade.className = "under";
    frame.style.cssText = `position:fixed;left:${r.left}px;width:${r.width}px;top:${top}px`;
    list.style.maxHeight = Math.max(140, innerHeight - top - 110) + "px";
  }
  list.querySelector(".go")?.scrollIntoView({ block: "center" });
}
function dressSelects() {
  document.querySelectorAll("#m select:not([hidden]), #sheet select:not([hidden])").forEach((s) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = ("picked " + s.className).trim();
    b.textContent = (s.options[s.selectedIndex]?.text || "") + " ▾";
    b.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation(); // rating sits on a card that flips when tapped
      openPicker(s, b);
    };
    s.hidden = true;
    s.after(b);
  });
}
for (const id of ["m", "sheet"]) new MutationObserver(dressSelects).observe(document.getElementById(id), { childList: true, subtree: true });

/* In-app calendar for the From and To fields. It uses the #pick overlay, so Back closes it. */
const CAL_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
function openCal(which) {
  closePicker();
  let draft = which == "from" ? rangeFrom : rangeTo;
  const other = which == "from" ? rangeTo : rangeFrom,
    first = new Date((draft || other || day(Date.now())) + "T12:00"),
    shade = document.createElement("div");
  let y = first.getFullYear(),
    m = first.getMonth();
  shade.id = "pick";
  const commit = (v) => {
    if (which == "from") rangeFrom = v;
    else rangeTo = v;
    closePicker();
    view();
  };
  const draw = () => {
    const start = 1 - ((new Date(y, m, 1).getDay() + 6) % 7),
      lo = draft < other ? draft : other,
      hi = draft < other ? other : draft;
    let days = "";
    for (let i = 0; i < 42; i++) {
      const d = new Date(y, m, start + i, 12),
        k = day(d),
        cls = [k == draft ? "go" : "", d.getMonth() != m ? "out" : "", draft && other && k >= lo && k <= hi ? "in" : ""].join(" ");
      days += `<button type="button" class="${cls}" data-d="${k}" aria-pressed="${k == draft}">${d.getDate()}</button>`;
    }
    const act = (a, n) => `<button type="button" data-a="${a}" class="${a == "set" ? "go" : ""}">${n}</button>`;
    shade.innerHTML = `<div role="dialog" aria-modal="true"><div class="cal"><div class="calhead"><button type="button" data-a="prev" aria-label="Previous month">&lt;</button><b>${new Date(y, m, 1).toLocaleDateString(locale(), { month: "long", year: "numeric" })}</b><button type="button" data-a="next" aria-label="Next month">&gt;</button></div><div class="calgrid">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<em>${new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: "narrow" })}</em>`).join("")}${days}</div><div class="calfoot">${act("clear", L("Clear", "Șterge"))}${act("cancel", L("Cancel", "Anulează"))}${act("set", L("Set", "Alege"))}</div></div></div>`;
  };
  shade.onclick = (e) => {
    if (e.target == shade) return closePicker();
    const b = e.target.closest("button");
    if (!b) return;
    const a = b.dataset.a;
    if (b.dataset.d) {
      draft = b.dataset.d;
      [y, m] = [+draft.slice(0, 4), +draft.slice(5, 7) - 1];
    } else if (a == "prev" || a == "next") {
      const d = new Date(y, m + (a == "next" ? 1 : -1), 1);
      [y, m] = [d.getFullYear(), d.getMonth()];
    } else if (a == "cancel") return closePicker();
    else return commit(a == "clear" ? "" : draft);
    draw();
  };
  draw();
  document.body.appendChild(shade);
}
