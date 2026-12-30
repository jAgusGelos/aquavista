/* B · Vuelo v16 (= v15 + ajustes para celular: menú, momentos, cifras y amenities). v15 (= v14 + nube de Veo como secuencia de cuadros: el scroll la mueve sin saltos). v14 (= v13 + responsive en notebooks: tamaños limitados por el alto de la pantalla). v13 (= v12 + transición con video de Veo 3.1: la nube baja hasta el kayak movida por el scroll). v12 (= v11 + nube real: la portada se va entre nubes de video, dos clips para comparar). v11 (= v10 + momentos con más barrio, titulares del vuelo sobre su toma, nube más fluida). v10 (= v9 + altímetro y banderines nuevos de Figma, loader de entrada, sin barra de color ni calles de hormigón). v9 (= v8 + color con significado e hilo de color; calles de hormigón en amenities). v8 (= v7 con los ajustes de tipografía de Figma) (base v6; nube más larga y suave, subida kayak → laguna → sierras con el spot 06 al revés): la portada se va con una máscara (nubes, ola o círculo) y el dron sólo sube; altímetro a la derecha,
   banderitas de amenities que aparecen en secuencia. Sin movimiento reducido: no corre. */
(() => {
  if (!document.documentElement.classList.contains("mo")) return;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const parse = (s) => s.split(",").map((k) => k.split(":").map(Number));
  const interp = (keys, x) => {
    if (x <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) {
      const [x0, v0] = keys[i - 1], [x1, v1] = keys[i];
      return v0 + (v1 - v0) * ((x - x0) / (x1 - x0 || 1));
    }
    return keys[keys.length - 1][1];
  };
  let settle = 60;

  /* ---------- Vuelos ---------- */
  const flights = [...document.querySelectorAll("[data-flight]")].map((el) => {
    const f = { el, v: el.querySelector("video"), focus: parse(el.dataset.focus),
      beats: [...el.querySelectorAll(".beat")].map((b) => ({ el: b, a: +b.dataset.in, b: +b.dataset.out, o: -1 })),
      start: +((matchMedia("(max-width: 767px)").matches && el.dataset.startM) || el.dataset.start || 0), /* v19: en el celular la nube tiene más recorrido */ beatsEl: el.querySelector('.beats'), cur: 0, dur: 0, ready: false, loaded: false };
    f.load = () => {
      if (f.loaded) return; f.loaded = true;
      f.v.preload = "auto";
      f.v.addEventListener("loadedmetadata", () => { f.dur = f.v.duration; f.ready = true; settle = 60; }, { once: true });
      f.v.addEventListener("seeked", () => { settle = Math.max(settle, 20); });
      f.v.load();
    };
    return f;
  });
  window.__flights = flights;
  const near = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { flights.find((f) => f.el === e.target).load(); near.unobserve(e.target); }
  }), { rootMargin: "150% 0px" });
  flights.forEach((f) => near.observe(f.el));
  // iOS: un play/pause silencioso habilita el seek con imagen
  addEventListener("touchstart", () => flights.forEach((f) => { if (f.loaded) f.v.play().then(() => f.v.pause()).catch(() => {}); }), { once: true, passive: true });

  function drawFlight(f, dt) {
    const r = f.el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const p0 = clamp(-r.top / (r.height - innerHeight || 1));
    const p = clamp((p0 - f.start) / (1 - f.start));
    const rc = f.start ? clamp(p0 / f.start) : 1;
    // v11: la portada y la nube siguen el scroll suavizado (la rueda del mouse avanza a saltos)
    f.rcS = f.rcS == null ? rc : f.rcS + (rc - f.rcS) * (1 - Math.exp(-dt * 7));
    if (Math.abs(rc - f.rcS) < 0.0008) f.rcS = rc; else settle = Math.max(settle, 2);
    if (f.cover) f.cover(f.rcS);
    // los textos del vuelo entran recién cuando se llega al kayak
    if (f.start) { const bo = clamp((rc - .9) / .1); if (Math.abs(bo - (f.bo ?? -1)) > .002) { f.bo = bo; f.beatsEl.style.opacity = bo.toFixed(3); } }
    const w = 0.045;
    for (const bt of f.beats) {
      const fin = bt.a <= 0 ? 1 : smooth((p - bt.a) / w);
      const fout = bt.b >= 1 ? 1 : smooth((bt.b - p) / w);
      const o = Math.min(fin, fout);
      if (Math.abs(o - bt.o) < 0.002) continue;
      bt.o = o;
      bt.el.style.opacity = o.toFixed(3);
      bt.el.style.transform = `translate3d(0, ${((1 - o) * 24 * (fin < 1 ? 1 : -1)).toFixed(1)}px, 0)`;
      bt.el.style.visibility = o < 0.01 ? "hidden" : "visible";
    }
    f.v.style.objectPosition = `${interp(f.focus, p).toFixed(1)}% 50%`;
    if (!f.ready) return;
    // durante la nube, el dron BAJA: el video corre hacia atrás sus primeros segundos hasta el kayak
    const DESC = Math.min(4, f.dur * .25);
    const desc = 1 - Math.pow(1 - clamp((rc - .35) / .65), 2);
    const target = p0 < f.start ? (window.__veo ? 0 : DESC * (1 - desc)) : p * (f.dur - 0.05);
    f.cur += (target - f.cur) * (1 - Math.exp(-dt * 6));
    if (Math.abs(target - f.cur) < 0.004) f.cur = target;
    if (!f.v.seeking && Math.abs(f.v.currentTime - f.cur) > 1 / 30) f.v.currentTime = f.cur;
  }

  /* ---------- Altímetro (izquierda) ---------- */
  const alt = document.querySelector(".alt");
  const mark = alt.querySelector(".mark"), ol = alt.querySelector("ol");
  const stops = [...ol.querySelectorAll("li")].map((li) => ({ li, a: li.querySelector("a"), h: parseFloat(li.style.getPropertyValue("--h")) }));
  let spans = [], altCur = 0, curStop = null;
  const ALT_MAP = [[0, 0], [.5, .3], [.71, .62], [1, 1]];
  const top = (el) => el.getBoundingClientRect().top + scrollY;
  function measure() {
    const vh = innerHeight;
    // Un solo vuelo que sube: del kayak (0) a las sierras (1).
    spans = flights.map((f, i) => {
      const t = top(f.el), e = t + f.el.offsetHeight - vh;
      const s0 = t + (e - t) * f.start; // el vuelo arranca cuando terminó la máscara de la portada
      return { show: [s0 - vh * 0.1, e + vh * 0.2], keys: [[s0, 0], [e, 1]] };
    });
    settle = 60;
  }
  measure();
  addEventListener("resize", () => { clearTimeout(measure.t); measure.t = setTimeout(measure, 150); });
  addEventListener("load", measure);
  function drawAlt(dt) {
    const y = scrollY;
    const s = spans.find((sp) => y > sp.show[0] && y < sp.show[1]);
    alt.classList.toggle("is-on", !!s);
    if (!s) return;
    const target = interp(s.keys, y);
    altCur += (target - altCur) * (1 - Math.exp(-dt * 8));
    // v11: la marca llega a cada parada cuando el video muestra ese lugar (laguna entera ~50%, barrio ~71%)
    const vis = interp(ALT_MAP, altCur);
    mark.style.transform = `translate3d(0, ${((1 - vis) * ol.clientHeight - 1).toFixed(1)}px, 0)`;
    let n = stops[0], nd = Infinity;
    stops.forEach((st) => { const d = Math.abs(st.h - vis); if (d < nd) { nd = d; n = st; } });
    if (n !== curStop) {
      stops.forEach((st) => { const on = st === n; st.li.classList.toggle("on", on); on ? st.a.setAttribute("aria-current", "step") : st.a.removeAttribute("aria-current"); });
      curStop = n;
      window.__altTema = n.li.dataset.tema;
    }
  }

  /* ---------- Amenities: las banderitas aparecen en secuencia con el scroll ---------- */
  const amen = document.querySelector(".amen");
  const flags = [...amen.querySelectorAll(".flag")];
  // En mobile la foto se recorre de izquierda a derecha: cada bandera aparece al entrar en pantalla.
  function drawFlags() {
    const r = amen.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const p = clamp(-r.top / (r.height - innerHeight || 1));
    const narrow = innerWidth < 768;
    flags.forEach((fl, i) => {
      let on;
      if (narrow) { const b = fl.getBoundingClientRect(); on = b.left < innerWidth * 0.9 && b.left > -40; }
      else on = p > 0.06 + i * 0.09;
      fl.classList.toggle("on", on);
    });
  }

  let last = performance.now(), lastY = -1;
  function frame(t) {
    const dt = Math.min(0.064, (t - last) / 1000); last = t;
    if (scrollY !== lastY) { lastY = scrollY; settle = 60; }
    if (settle > 0) { settle--; flights.forEach((f) => drawFlight(f, dt)); drawAlt(dt); drawFlags(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

/* v18 · Mantenimiento en carrusel horizontal: la sección ocupa una pantalla (el scroll vertical pasa de largo)
   y los cuatro datos se pasan deslizando hacia el costado o con las barritas, que son botones. */
(() => {
  const tec = document.querySelector(".tec5"); if (!tec) return;
  const track = tec.querySelector(".steps");
  const items = [...track.children];
  const ticks = [...tec.querySelectorAll(".ticks button")];
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const set = (i) => {
    const st = String(i);
    if (tec.dataset.step !== st) tec.dataset.step = st;
    items.forEach((el, k) => { el.classList.toggle("in", k === i); el.setAttribute("aria-hidden", String(k !== i)); el.inert = k !== i; });
    ticks.forEach((b, k) => b.setAttribute("aria-current", String(k === i)));
  };
  const cur = () => Math.max(0, Math.min(items.length - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
  const go = (i) => { i = Math.max(0, Math.min(items.length - 1, i)); track.scrollTo({ left: i * track.clientWidth, behavior: reduce() ? "auto" : "smooth" }); set(i); };
  let raf = 0;
  track.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => set(cur())); }, { passive: true });
  ticks.forEach((b, i) => b.addEventListener("click", () => go(i)));
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(cur() + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(cur() - 1); }
  });
  addEventListener("resize", () => { track.scrollLeft = +tec.dataset.step * track.clientWidth; });
  set(0);
})();


/* v6 · Transición de la portada al vuelo: nubes, ola o círculo (elegida por #hash para comparar). */
(() => {
  const root = document.documentElement;
  // v13: por defecto, Veo (nubes que bajan hasta el kayak). #real1/#real2 = nubes de Envato (v12); #nubes = la animada de v11.
  const mode = "veo";
  const veo = mode === "veo";
  const real = veo || mode === "real1" || mode === "real2";
  const nr = document.querySelector("[data-nube-real]");
  if (nr) {
    if (real) {
      // v15: la nube de Veo es una secuencia de cuadros (no un video), así el scroll la mueve sin saltos
      if (veo) window.__nubeFrames = { base: "../assets/img/v15/nube/", n: 197 };
      else {
        const v = nr.querySelector("video");
        v.src = `assets/video/v12/v12-nube-${mode === "real1" ? "golden" : "loop"}.mp4`;
        v.preload = "auto"; v.load();
      }
      const sc = document.createElement("script");
      sc.src = veo ? "../assets/integrada/nube-veo-v19.js" : "../assets/integrada/nube-real-v12.js";
      document.body.append(sc);
    } else nr.remove();
  }
  window.__veo = veo;
  document.querySelectorAll(".cmp a").forEach((a) => {
    a.setAttribute("aria-current", String(a.getAttribute("href") === "#" + mode));
    a.addEventListener("click", (e) => { e.preventDefault(); history.replaceState(null, "", a.getAttribute("href")); location.reload(); });
  });
  if (!root.classList.contains("mo")) return;
  const fl = document.querySelector(".flight--1"); if (!fl) return;
  const cover = fl.querySelector("[data-cover]"), ring = fl.querySelector("[data-ring]"), haze = fl.querySelector("[data-haze]");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  let last = -1;
  const apply = (r) => {
    if (Math.abs(r - last) < 0.0005) return; last = r;
    const W = innerWidth, H = innerHeight;
    cover.style.visibility = r >= 1 ? "hidden" : "visible";
    if (veo) {
      // v13: la nube de Veo entra sobre la portada (primero los núcleos blancos), y el scroll mueve
      // el video: el dron baja entre las nubes hasta el kayak. Su último cuadro es el primero del vuelo,
      // así que al terminar se apaga sin corte.
      const ss = (t) => t * t * t * (t * (t * 6 - 15) + 10);
      const d = r >= 1 ? 0 : ss(seg(r, 0, .22));
      window.AcquaNubeReal && window.AcquaNubeReal.set(d, 0, seg(r, .06, 1));
      cover.style.opacity = (1 - ss(seg(r, .12, .26))).toFixed(3);
      cover.style.transform = `scale(${(1 + .06 * ss(seg(r, 0, .26))).toFixed(4)})`;
    } else if (real) {
      // v12: la nube real entra (aparecen primero los núcleos blancos), tapa la portada, se queda
      // un momento cerrada y se abre de a poco dejando ver el kayak. Todo sigue al scroll suavizado.
      const ss = (t) => t * t * t * (t * (t * 6 - 15) + 10);
      const d = r < .4 ? ss(seg(r, 0, .4)) : r < .56 ? 1 : 1 - ss(seg(r, .56, 1));
      window.AcquaNubeReal && window.AcquaNubeReal.set(d, r);
      cover.style.opacity = (1 - ss(seg(r, .26, .46))).toFixed(3);
      cover.style.transform = `scale(${(1 + .1 * ss(seg(r, 0, .5))).toFixed(4)})`;
    } else if (mode === "nubes") {
      // la nube crece, tapa la portada, y al abrirse aparece el kayak desde arriba
      // v7: entra más despacio, se queda un momento cerrada y se abre de a poco (smootherstep, sin cortes)
      const ss = (t) => t * t * t * (t * (t * 6 - 15) + 10);
      const d = r < .42 ? ss(seg(r, 0, .42)) : r < .54 ? 1 : 1 - ss(seg(r, .54, 1));
      window.AcquaNiebla && window.AcquaNiebla.set(d, r);
      haze.style.opacity = (ss(seg(r, .26, .46)) * (1 - ss(seg(r, .5, .78))) * .55).toFixed(3);
      cover.style.opacity = (1 - ss(seg(r, .3, .5))).toFixed(3);
      cover.style.transform = `scale(${(1 + .1 * ss(seg(r, 0, .5))).toFixed(4)})`;
    } else if (mode === "ola") {
      // la laguna sube desde abajo con borde de ola y tapa la portada
      const e = ease(r), amp = Math.min(70, H * .07), y0 = (1 - e) * (H + amp * 2) - amp, ph = r * 9;
      let pts = [`0px 0px`, `${W}px 0px`];
      for (let i = 24; i >= 0; i--) { const x = W * i / 24; pts.push(`${x.toFixed(1)}px ${(y0 + amp * Math.sin(x / W * Math.PI * 3 + ph)).toFixed(1)}px`); }
      cover.style.clipPath = r <= 0 ? "none" : `polygon(${pts.join(",")})`;
    } else {
      // círculo (como el isotipo): se abre una ventana desde el kayak
      const R = ease(r) * Math.hypot(W, H) * .62;
      cover.style.webkitMaskImage = cover.style.maskImage = r <= 0 ? "none" : `radial-gradient(circle at 50% 55%, transparent ${R.toFixed(1)}px, #000 ${(R + 1).toFixed(1)}px)`;
      ring.style.width = ring.style.height = (2 * R) + "px";
      ring.style.opacity = r <= 0 || r >= 1 ? 0 : (1 - seg(r, .55, 1)).toFixed(3);
    }
  };
  // el vuelo llama a cover(r) en cada cuadro mientras está en pantalla
  const hook = () => { const f = window.__flights && window.__flights[0]; if (f) f.cover = apply; else requestAnimationFrame(hook); };
  hook();
})();

/* v6 · Choque: dos videos que se juntan y tapan "Solías buscar…"; después aparece "Ahora encontraste…". */
(() => {
  if (!document.documentElement.classList.contains("mo")) return;
  const sec = document.querySelector("[data-choque]"); if (!sec) return;
  const L = sec.querySelector("[data-pane='l']"), R = sec.querySelector("[data-pane='r']"), sp1 = sec.querySelector("[data-s1]"), sp2 = [...sec.querySelector("[data-s2]").children], veil = sec.querySelector("[data-veil-s]");
  const small = matchMedia("(max-width: 767px)");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const easeIO = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, easeO = (t) => 1 - Math.pow(1 - t, 3);
  let on = false, raf = 0;
  const draw = () => {
    raf = 0; if (!on) return;
    const r = sec.getBoundingClientRect(), p = clamp(-r.top / (r.height - innerHeight || 1));
    const c = easeIO(seg(p, .08, .55)), v = small.matches, d = (1 - c) * (v ? 30 : 32);
    L.style.transform = v ? `translate3d(0, ${-d}vh, 0)` : `translate3d(${-d}vw, 0, 0)`;
    R.style.transform = v ? `translate3d(0, ${d}vh, 0)` : `translate3d(${d}vw, 0, 0)`;
    const zi = (1.14 - .14 * c).toFixed(4); L.firstElementChild.style.transform = R.firstElementChild.style.transform = `scale(${zi})`;
    const o1 = easeO(seg(p, .3, .48));
    sp1.style.opacity = (1 - o1).toFixed(3); sp1.style.filter = o1 > .02 ? `blur(${(o1 * 6).toFixed(1)}px)` : "none";
    veil.style.opacity = (.35 + .65 * seg(p, .45, .66)).toFixed(3);
    sp2.forEach((el, i) => { const a = easeO(seg(p, .58 + i * .06, .72 + i * .06)); el.style.opacity = a.toFixed(3); el.style.transform = `translate3d(0, ${((1 - a) * 22).toFixed(1)}px, 0)`; el.style.visibility = a < .01 ? "hidden" : ""; });
    raf = requestAnimationFrame(draw);
  };
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on && !raf) raf = requestAnimationFrame(draw); }).observe(sec);
})();

/* v9 · Hilo de color: barrita en el borde derecho que se llena con el recorrido y toma el color del tema
   que se está contando (laguna, barrio, aire libre, maquinaria, calles, visitas). */
(() => {
  const root = document.documentElement, alt = document.querySelector(".alt");
  const secs = [...document.querySelectorAll("main > [data-tema], footer[data-tema]")];
  let raf = 0, cur = "";
  const navLinks = [...document.querySelectorAll(".fnav ul a")];
  const navSecs = navLinks.map((a) => [a.hash.slice(1), document.getElementById(a.hash.slice(1))]).filter(([, el]) => el);
  let curNav = null;
  addEventListener("load", () => setTimeout(() => { curNav = null; ask(); }, 50));
  const draw = () => {
    raf = 0;
    const max = root.scrollHeight - innerHeight, mid = innerHeight * .5;
    // v19: ya no se escribe --hp en :root en cada scroll (nadie lo usaba y obligaba a recalcular toda la página)
    let t = "laguna";
    for (const s of secs) { const r = s.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) { t = s.dataset.tema; break; } }
    if (secs[0] && t === secs[0].dataset.tema && alt && alt.classList.contains("is-on") && window.__altTema) t = window.__altTema;
    if (t !== cur) { cur = t; root.style.setProperty("--tema", `var(--c-${t})`); }
    // Navbar: marca la sección que ocupa el centro de la pantalla (refuerza al observador de v3.js)
    let navId = "";
    for (const [id, s] of navSecs) { const r = s.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) { navId = id; break; } }
    // v20: el pie es parte de Contacto: pasada la última sección, sigue marcada la última pestaña
    if (!navId && navSecs.length) { const [lid, lel] = navSecs[navSecs.length - 1]; if (lel.getBoundingClientRect().bottom <= mid) navId = lid; }
    if (navId !== curNav) { curNav = navId; navLinks.forEach((a) => a.hash === "#" + navId ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")); }
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask);
  // el altímetro cambia de parada con suavizado: se revisa unos cuadros más después del scroll
  setInterval(() => { if (alt && alt.classList.contains("is-on")) ask(); }, 200);
  draw();
})();


/* v10 · Loader de entrada: el isotipo se dibuja de izquierda a derecha y un círculo se abre hasta mostrar la página.
   Scroll bloqueado mientras dura; cualquier gesto (rueda, toque, tecla) lo adelanta. Sin animación si se pide menos movimiento. */
(() => {
  const root = document.documentElement, intro = document.querySelector(".intro");
  if (!intro) return;
  const logo = intro.querySelector(".logo");
  if (!root.classList.contains("mo")) { root.classList.remove("is-intro"); intro.classList.add("done"); return; }
  const io = (t) => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;                 // power2.inOut
  const pin = (t) => t * t * t;                                                              // power2.in (aprox.)
  const expo = (t) => t === 0 ? 0 : t === 1 ? 1 : t < .5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2; // expo.inOut
  const D1 = 1100, GAP = 150, D2 = 1500, D3 = 600;
  let t0 = 0, done = false;
  const end = () => {
    if (done) return; done = true;
    intro.classList.add("done"); root.classList.remove("is-intro");
    ["wheel", "touchstart", "keydown"].forEach((ev) => removeEventListener(ev, hurry));
  };
  const hurry = () => { if (t0 && performance.now() - t0 < D1 + GAP) t0 = performance.now() - (D1 + GAP); };
  ["wheel", "touchstart", "keydown"].forEach((ev) => addEventListener(ev, hurry, { passive: true }));
  const frame = (now) => {
    if (!t0) t0 = now;
    const e = now - t0, R = Math.hypot(innerWidth, innerHeight) / 2 + 40;
    const a = Math.min(1, e / D1);
    logo.style.clipPath = `inset(0 ${((1 - io(a)) * 100).toFixed(2)}% 0 0)`;
    const b = Math.min(1, Math.max(0, (e - D1 - GAP) / D2));
    intro.style.setProperty("--r", (expo(b) * R).toFixed(1) + "px");
    const c = Math.min(1, Math.max(0, (e - D1 - GAP) / D3));
    logo.style.opacity = (1 - pin(c)).toFixed(3); logo.style.scale = (1 + .6 * pin(c)).toFixed(3);
    if (b > .85) root.classList.remove("is-intro");
    if (b >= 1) return end();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  setTimeout(end, 5000); // por si el navegador frena las animaciones en segundo plano
})();

/* v21: en Momentos el video se muestra solo cuando de verdad reproduce; si no, queda la foto */
document.querySelectorAll(".momentos .ph > video").forEach((v) => v.addEventListener("playing", () => v.parentNode.classList.add("on"), { once: true }));
