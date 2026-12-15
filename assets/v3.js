/* Acquavista · v3: menú que cambia de tono, escenas con scroll, videos que se pausan fuera de pantalla. */
(() => {
  const root = document.documentElement;
  const MO = root.classList.contains("mo");
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Menú flotante: tono según la sección que pasa por debajo ---------- */
  const nav = document.querySelector(".fnav");
  if (nav) {
    const zones = $$("[data-nav]");
    let navIO;
    const watch = () => {
      navIO && navIO.disconnect();
      const r = nav.getBoundingClientRect();
      const y = Math.round(r.top + r.height / 2);
      navIO = new IntersectionObserver((es) => {
        for (const e of es) if (e.isIntersecting) nav.dataset.tone = e.target.dataset.nav;
      }, { rootMargin: `-${y}px 0px -${Math.max(0, innerHeight - y - 1)}px 0px` });
      zones.forEach((z) => navIO.observe(z));
    };
    watch();
    addEventListener("resize", () => { clearTimeout(watch.t); watch.t = setTimeout(watch, 150); });

    // Sección actual en los enlaces
    const links = $$(".fnav ul a");
    const byId = new Map(links.map((a) => [a.hash.slice(1), a]));
    const secIO = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) {
        links.forEach((a) => a.removeAttribute("aria-current"));
        byId.get(e.target.id)?.setAttribute("aria-current", "true");
      }
    }, { rootMargin: "-45% 0px -54% 0px" });
    byId.forEach((_, id) => { const s = document.getElementById(id); s && secIO.observe(s); });

    // Menú en mobile
    const btn = nav.querySelector(".fnav-menu");
    btn?.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open);
    });
    links.forEach((a) => a.addEventListener("click", () => { nav.classList.remove("open"); btn?.setAttribute("aria-expanded", "false"); }));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); btn.focus(); } });
  }

  /* ---------- Videos: reproducen sólo en pantalla; con movimiento reducido quedan en el póster ---------- */
  const vids = $$("video[data-auto]");
  if (MO) {
    const vIO = new IntersectionObserver((es) => {
      for (const e of es) {
        const v = e.target;
        if (e.isIntersecting) {
          if (v.preload === "none") { v.preload = "auto"; v.load(); }
          v.play().catch(() => {});
        } else v.pause();
      }
    }, { rootMargin: "120px 0px", threshold: 0.01 });
    vids.forEach((v) => vIO.observe(v));
  } else vids.forEach((v) => { v.removeAttribute("autoplay"); v.pause(); });

  /* ---------- Revelados una sola vez ---------- */
  const once = $$(".rv, [data-io]");
  if (MO) {
    const rIO = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) {
        e.target.classList.add("in");
        rIO.unobserve(e.target);
        if (e.target.querySelector(".n") || e.target.classList.contains("n")) setTimeout(() => e.target.classList.add("done"), 3600);
      }
    }, { threshold: 0, rootMargin: "0px 0px -6% 0px" });
    once.forEach((el) => rIO.observe(el));
  } else once.forEach((el) => el.classList.add("in"));

  if (!MO) return;

  /* ---------- Escenas: --p de 0 a 1 mientras la escena está fija ---------- */
  const scenes = $$("[data-scene]");
  const active = new Set();
  let raf = 0;

  // Paneo horizontal: la altura de la escena sale del ancho de la pista.
  const sizePans = () => {
    for (const s of $$("[data-pan]")) {
      const track = s.querySelector(".track");
      const dist = Math.max(0, track.scrollWidth - innerWidth);
      s.style.setProperty("--dist", dist + "px");
      s.style.height = (innerHeight + dist * 1.15) + "px";
    }
  };
  sizePans();
  addEventListener("resize", sizePans);

  const tick = () => {
    for (const s of active) {
      const r = s.getBoundingClientRect();
      const span = r.height - innerHeight;
      const p = Math.min(1, Math.max(0, span > 0 ? -r.top / span : (innerHeight - r.top) / (innerHeight + r.height)));
      s.style.setProperty("--p", p.toFixed(4));
      const n = +s.dataset.steps;
      if (n) {
        const st = String(Math.min(n - 1, Math.floor(p * n)));
        if (s.dataset.step !== st) s.dataset.step = st;
      }
    }
    raf = active.size ? requestAnimationFrame(tick) : 0;
  };
  const sIO = new IntersectionObserver((es) => {
    for (const e of es) e.isIntersecting ? active.add(e.target) : active.delete(e.target);
    if (active.size && !raf) raf = requestAnimationFrame(tick);
  });
  scenes.forEach((s) => { if (s.dataset.steps) s.dataset.step = "0"; sIO.observe(s); });
})();
