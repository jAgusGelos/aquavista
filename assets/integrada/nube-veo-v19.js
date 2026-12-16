// Nube Veo v19 (= v15 con carga de grueso a fino: primero 1 de cada 8 cuadros, después 1 de cada 4, 2 y todos,
// y mezcla entre los dos cuadros cargados más cercanos; así, aunque falten cuadros, la nube nunca se traba).
// Nube Veo v15 (= nube-veo-v13, pero sin video: una secuencia de cuadros precargados).
// Un video no se adelanta cuadro a cuadro de forma pareja (cada salto lo tiene que decodificar el
// navegador, y mientras tanto la imagen queda quieta). Acá cada cuadro ya está listo en memoria y,
// entre dos cuadros, se mezclan los dos según el scroll: el movimiento queda continuo, sin saltos.
// Misma máscara por brillo que v12/v13: al entrar aparecen primero los núcleos blancos.
// API: window.AcquaNubeReal = { set(densidad 0..1, avance 0..1, tiempo 0..1) }.
// Necesita window.__nubeFrames = { base: "carpeta/", n: cantidad } (archivos 001.webp, 002.webp…).
(() => {
  const box = document.querySelector("[data-nube-real]");
  const cfg = window.__nubeFrames;
  if (!box || !cfg) return;
  const N = cfg.n, pad = (i) => String(i + 1).padStart(3, "0");
  const old = box.querySelector("video"); if (old) old.remove();
  const canvas = box.querySelector("canvas");
  let D = 0, T = 0, raf = 0;

  // --- carga: en orden, de a 6, empezando ya (la portada da tiempo de sobra: son ~2 MB) ---
  const imgs = new Array(N).fill(null);
  // orden de carga: de grueso a fino (cada 8, cada 4, cada 2, el resto)
  const order = []; const seen = new Set();
  for (const step of [8, 4, 2, 1]) for (let i = 0; i < N; i += step) if (!seen.has(i)) { seen.add(i); order.push(i); }
  if (!seen.has(N - 1)) order.splice(1, 0, N - 1);
  let next = 0;
  const pump = () => {
    if (next >= order.length) return;
    const i = order[next++], im = new Image();
    im.decoding = "async"; try { im.fetchPriority = next < 30 ? "high" : "auto"; } catch (e) {}
    // ImageBitmap: el cuadro queda decodificado y listo para la placa de video (subirlo es casi gratis)
    const done = (bm) => { imgs[i] = bm; if (D > 0.001 && !raf) raf = requestAnimationFrame(draw); pump(); };
    im.onload = () => {
      if (window.createImageBitmap) createImageBitmap(im).then(done, () => done(im));
      else (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => done(im));
    };
    im.onerror = pump;
    im.src = cfg.base + pad(i) + ".webp";
  };
  for (let k = 0; k < 6; k++) pump();
  // el cuadro cargado más cercano (por si el scroll va más rápido que la descarga)
  const near = (i) => { for (let d = 0; d < N; d++) { if (i - d >= 0 && imgs[i - d]) return i - d; if (i + d < N && imgs[i + d]) return i + d; } return -1; };

  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  // sin WebGL: un <img> que cambia de cuadro, con fundido simple
  if (!gl) {
    const im = document.createElement("img"); im.alt = ""; im.className = canvas.className;
    im.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0";
    canvas.replaceWith(im);
    window.AcquaNubeReal = { set(d, z, t) { const j = near(Math.round((t || 0) * (N - 1))); const u = j >= 0 ? cfg.base + pad(j) + ".webp" : ""; if (u && !im.src.endsWith(u.split("/").pop())) im.src = u; im.style.opacity = d.toFixed(3); } };
    return;
  }

  const VERT = "attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }";
  const FRAG = `precision mediump float;
  uniform sampler2D uA, uB; uniform vec2 uRes, uVid; uniform float uD, uM, uT; varying vec2 vUv;
  vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return -1. + 2. * fract(sin(p) * 43758.5453); }
  float gnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
    return mix(mix(dot(h2(i), f), dot(h2(i + vec2(1., 0.)), f - vec2(1., 0.)), u.x),
               mix(dot(h2(i + vec2(0., 1.)), f - vec2(0., 1.)), dot(h2(i + vec2(1., 1.)), f - vec2(1., 1.)), u.x), u.y) * .5 + .5; }
  vec3 px(vec2 uv){ return mix(texture2D(uA, uv).rgb, texture2D(uB, uv).rgb, uM); }
  void main(){
    // "cover": la imagen llena la pantalla sin deformarse
    float ra = uRes.x / uRes.y, rv = uVid.x / uVid.y;
    vec2 uv = vUv - .5;
    if (ra > rv) uv.y *= rv / ra; else uv.x *= ra / rv;
    uv = uv + .5;
    uv.y = 1. - uv.y;
    vec3 col = px(uv);
    // brillo del cuadro (los cuadros ya vienen suaves: no hace falta promediar vecinos)
    float l = dot(col, vec3(.299, .587, .114));
    // ruido grande y lento: rompe las zonas parejas para que el borde sea de nube
    vec2 q = vUv * vec2(ra, 1.) * 2.2 + vec2(uT * .02, -uT * .015);
    float n = gnoise(q) * .65 + gnoise(q * 2.3 + 4.1) * .35;
    float v = l * .72 + n * .28;
    float e = mix(1.02, -.35, uD);
    float a = smoothstep(e - .16, e + .16, v) * smoothstep(0., .06, uD);
    float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
    gl_FragColor = vec4((col + g / 200.) * a, a);
  }`;
  const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); // se da vuelta en el shader (más barato que en la CPU)
  // dos texturas: el cuadro de abajo y el de arriba; sólo se suben cuando cambia el par
  const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; };
  const slot = [{ t: mk(), i: -1 }, { t: mk(), i: -1 }];
  const U = { a: gl.getUniformLocation(prog, "uA"), b: gl.getUniformLocation(prog, "uB"), res: gl.getUniformLocation(prog, "uRes"), vid: gl.getUniformLocation(prog, "uVid"), d: gl.getUniformLocation(prog, "uD"), m: gl.getUniformLocation(prog, "uM"), t: gl.getUniformLocation(prog, "uT") };
  // pone el cuadro i en alguna de las dos texturas (reusa si ya está) y devuelve cuál
  const bind = (i, keep) => {
    let s = slot.find((x) => x.i === i);
    if (!s) {
      s = slot[0].i === keep ? slot[1] : slot[0]; gl.bindTexture(gl.TEXTURE_2D, s.t);
      if (s.i < 0) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, imgs[i]);
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGB, gl.UNSIGNED_BYTE, imgs[i]);
      s.i = i;
    }
    return s;
  };

  const SCALE = Math.min(1, 0.6 * (devicePixelRatio || 1)); // la nube es suave: media resolución alcanza
  const resize = () => {
    const w = Math.max(2, Math.round(canvas.clientWidth * SCALE)), h = Math.max(2, Math.round(canvas.clientHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  const t0 = performance.now();
  let F = -1, lastT = 0; // F: posición de cuadro mostrada (con decimales), suavizada
  function draw(now) {
    raf = 0;
    if (D <= 0.001) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); canvas.style.visibility = "hidden"; return; }
    const dt = Math.min(0.05, ((now || performance.now()) - lastT) / 1000 || 0.016); lastT = now || performance.now();
    const target = T * (N - 1);
    // un segundo suavizado, corto: absorbe los saltos de la rueda del mouse sin sentirse atrasado
    F = F < 0 ? target : F + (target - F) * (1 - Math.exp(-dt * 14));
    if (Math.abs(target - F) < 0.01) F = target;
    // los dos cuadros cargados que rodean la posición (si faltan intermedios, se mezcla entre los que hay)
    let i0 = -1, i1 = -1;
    for (let k = Math.floor(F); k >= 0; k--) if (imgs[k]) { i0 = k; break; }
    for (let k = Math.ceil(F); k < N; k++) if (imgs[k]) { i1 = k; break; }
    if (i0 < 0) i0 = i1; if (i1 < 0) i1 = i0;
    const a = i0;
    let m = i1 > i0 ? (F - i0) / (i1 - i0) : 0;
    if (a >= 0) {
      canvas.style.visibility = "visible";
      resize();
      const sa = bind(i0, i1), sb = bind(i1, i0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sa.t); gl.uniform1i(U.a, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sb.t); gl.uniform1i(U.b, 1);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform2f(U.vid, imgs[i0].naturalWidth || imgs[i0].width, imgs[i0].naturalHeight || imgs[i0].height);
      gl.uniform1f(U.d, D); gl.uniform1f(U.m, m); gl.uniform1f(U.t, (performance.now() - t0) / 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    raf = requestAnimationFrame(draw);
  }
  window.AcquaNubeReal = { set(d, z, t) { D = d; T = t || 0; if (!raf) raf = requestAnimationFrame(draw); } };
})();
