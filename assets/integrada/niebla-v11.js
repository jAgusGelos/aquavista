// Nube v11 (= v6 a media resolución: la nube es suave y así el dibujo cuesta 4 veces menos). Nube v6 (para B · Vuelo v6): nubes generadas en tiempo real que vienen hacia la cámara.
// Mejoras sobre niebla.js: ruido de gradiente suave (sin "bloques"), 6 octavas con deformación,
// luz (arriba más clara, base sombreada), bordes deshilachados y resolución casi completa.
// API: window.AcquaNiebla = { set(densidad 0..1, avance 0..1) }. Sin WebGL no hace nada (queda el velo .haze).
(() => {
  const canvas = document.querySelector(".scene .fog-gl");
  if (!canvas) return;
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) { canvas.remove(); return; }
  const narrow = matchMedia("(max-width: 860px)").matches;
  const LAYERS = narrow ? 2 : 3, OCT = narrow ? 5 : 6;

  const VERT = "attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }";
  const FRAG = `precision highp float;
  uniform vec2 uRes; uniform float uTime, uD, uZ; varying vec2 vUv;
  // ruido de gradiente (suave, sin bordes de celda)
  vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return -1. + 2. * fract(sin(p) * 43758.5453); }
  float gnoise(vec2 p){
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(mix(dot(h2(i), f), dot(h2(i + vec2(1., 0.)), f - vec2(1., 0.)), u.x),
               mix(dot(h2(i + vec2(0., 1.)), f - vec2(0., 1.)), dot(h2(i + vec2(1., 1.)), f - vec2(1., 1.)), u.x), u.y) * .5 + .5;
  }
  float fbm(vec2 p){ float v = 0., a = .5; mat2 m = mat2(1.62, 1.18, -1.18, 1.62);
    for (int i = 0; i < ${OCT}; i++) { v += a * gnoise(p); p = m * p + 3.7; a *= .52; } return v; }
  // densidad de una capa de nube en q
  float cloud(vec2 q, float t){
    vec2 w = vec2(fbm(q + vec2(0., t * .04)), fbm(q + vec2(5.2, 1.3) - t * .03));
    float n = fbm(q + w * 1.6);
    return smoothstep(.46, .78, n);
  }
  void main(){
    vec2 p = (vUv - .5) * vec2(uRes.x / uRes.y, 1.);
    float t = uTime;
    float a = 0.; vec3 col = vec3(0.);
    for (int i = 0; i < ${LAYERS}; i++) {
      float fi = float(i);
      float depth = fract(uZ * 1.1 + fi / ${LAYERS}.);
      float sc = mix(2.6, .4, depth);
      vec2 q = p * sc + vec2(fi * 7.3, fi * 3.1) + vec2(t * .012, t * .008);
      float c = cloud(q, t);
      // luz: muestra la nube un poco hacia el sol (arriba a la derecha); si ahí es densa, esta zona queda en sombra
      float cl = cloud(q + vec2(.05, .09) / sc, t);
      float shade = clamp(.62 + .55 * (c - cl) + .35 * (vUv.y - .3), .5, 1.08);
      vec3 base = mix(vec3(.80, .85, .90), vec3(1., .985, .96), shade);    // base fría, tope cálido
      float fade = smoothstep(0., .28, depth) * smoothstep(1., .7, depth);
      float k = c * fade;
      col = col * (1. - k) + base * k;   // capas delante tapan las de atrás
      a = a * (1. - k) + k;
    }
    a = clamp(a * uD * 1.3 + uD * uD * .4, 0., 1.);
    vec3 fogc = mix(vec3(.93, .95, .97), vec3(1., .98, .95), vUv.y);
    col = mix(fogc, col / max(a, .001), clamp(a * 1.2, 0., 1.));
    // grano finísimo: evita bandas en los degradés
    float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
    gl_FragColor = vec4((col + g / 255.) * a, a);
  }`;
  const sh = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
  } catch (e) { console.warn("Nube: WebGL no disponible", e); canvas.remove(); return; }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = { res: gl.getUniformLocation(prog, "uRes"), t: gl.getUniformLocation(prog, "uTime"), d: gl.getUniformLocation(prog, "uD"), z: gl.getUniformLocation(prog, "uZ") };

  // Resolución: completa en pantallas comunes; 0,75 en pantallas de alta densidad (la nube es suave, no se nota).
  const SCALE = 0.5;
  const resize = () => {
    const w = Math.max(2, Math.round(canvas.clientWidth * SCALE)), h = Math.max(2, Math.round(canvas.clientHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  let D = 0, Z = 0, raf = 0;
  const t0 = performance.now();
  const draw = () => {
    raf = 0;
    if (D <= 0.001) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); canvas.style.visibility = "hidden"; return; }
    canvas.style.visibility = "visible";
    resize();
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform1f(U.t, (performance.now() - t0) / 1000);
    gl.uniform1f(U.d, D); gl.uniform1f(U.z, Z);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    raf = requestAnimationFrame(draw);
  };
  window.AcquaNiebla = { set(d, z) { D = d; Z = z; if (!raf) raf = requestAnimationFrame(draw); } };
})();
