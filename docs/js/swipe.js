/* Messages can be flicked away: sideways, or towards the edge they sit on. */
for (const [id, edge] of [["msg", 1], ["cheer", -1]]) {
  const el = document.getElementById(id);
  let start;
  const reset = () => {
    start = null;
    el.style.transform = el.style.opacity = "";
  };
  el.addEventListener("pointerdown", (ev) => (start = { x: ev.clientX, y: ev.clientY }));
  el.addEventListener("pointermove", (ev) => {
    if (!start || el.innerHTML.includes("retrySave")) return; // unsaved data stays visible
    const x = ev.clientX - start.x,
      y = Math.max(0, (ev.clientY - start.y) * edge) * edge;
    if (!start.moved && Math.hypot(x, y) < 8) return; // still a tap, let buttons click
    if (!start.moved) el.setPointerCapture(ev.pointerId);
    Object.assign(start, { moved: true, far: Math.abs(x) > 80 || Math.abs(y) > 36 });
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.style.opacity = Math.max(0.2, 1 - Math.hypot(x, y) / 220);
  });
  el.addEventListener("pointerup", () => {
    if (start?.far) {
      el.ondismiss?.();
      el.ondismiss = null;
      el.textContent = "";
    }
    reset();
  });
  el.addEventListener("pointercancel", reset);
}
