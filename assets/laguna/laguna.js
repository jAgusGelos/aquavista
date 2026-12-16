// Interna "La laguna": un solo control que cambia foto + texto.
// [data-switch] contiene botones [data-go="i"] (pestañas o pasos), paneles [data-panel] y fotos [data-shot].
// Teclado: flechas izquierda/derecha. Opcional: [data-prev]/[data-next] y swipe en [data-swipe].
document.querySelectorAll("[data-switch]").forEach((root) => {
  const tabs = [...root.querySelectorAll("[data-go]")];
  const panels = [...root.querySelectorAll("[data-panel]")];
  const shots = [...root.querySelectorAll("[data-shot]")];
  const n = panels.length;
  let cur = 0;
  const set = (i, focus) => {
    cur = (i + n) % n;
    tabs.forEach((t) => {
      const on = +t.dataset.go === cur;
      t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    panels.forEach((p, k) => p.classList.toggle("on", k === cur));
    shots.forEach((s) => s.classList.toggle("on", +s.dataset.shot === cur));
    root.dataset.cur = cur;
    root.querySelectorAll("[data-count]").forEach((c) => (c.textContent = `${cur + 1} de ${n}`));
  };
  tabs.forEach((t) => {
    t.addEventListener("click", () => set(+t.dataset.go));
    t.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); set(cur + 1, true); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); set(cur - 1, true); }
    });
  });
  root.querySelector("[data-prev]")?.addEventListener("click", () => set(cur - 1));
  root.querySelector("[data-next]")?.addEventListener("click", () => set(cur + 1));
  const sw = root.querySelector("[data-swipe]");
  if (sw) {
    let x0 = null;
    sw.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
    sw.addEventListener("touchend", (e) => {
      if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) set(cur + (dx < 0 ? 1 : -1));
    });
  }
  set(0);
});
