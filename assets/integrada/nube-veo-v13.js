// Nube Veo v13 (= nube-real-v12 con el video de Veo 3.1 movido por el scroll, sin zoom propio:
// el dron ya baja en el video y termina en el mismo cuadro del kayak donde arranca el vuelo).
// Nube real v12: un video de nubes de verdad (Envato) dibujado en WebGL con una máscara por brillo.
// Al entrar aparecen primero los núcleos blancos y después se cierran los huecos; al salir se abren
// primero las zonas finas y oscuras, como cuando el dron sale de la nube. No es un fundido parejo.
// API: window.AcquaNubeReal = { set(densidad 0..1, avance 0..1, tiempo 0..1) }: el tiempo mueve el video (scrub).
// Sin WebGL: se ve el video con opacidad (fundido simple).
(() => {
  const box = document.querySelector("[data-nube-real]");
  if (!box) return;
  const video = box.querySelector("video"), canvas = box.querySelector("canvas");
  let D = 0, Z = 0, T = 0, raf = 0;
  // scrub: el scroll elige el cuadro (keyframe cada 4 cuadros en el MP4)
  const seek = () => {
    if (!video.duration || video.seeking) return;
    const t = T * (video.duration - 0.02);
    if (Math.abs(video.currentTime - t) > 1 / 48) video.currentTime = t;
  };
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) {
    canvas.remove();
    video.style.opacity = 0;
    window.AcquaNubeReal = { set(d, z, t) { D = d; T = t || 0; video.style.opacity = d.toFixed(3); seek(); } };
    return;
  }
  video.style.visibility = "hidden";

  const VERT = "attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }";
  const FRAG = `precision mediump float;
  uniform sampler2D uTex; uniform vec2 uRes, uVid; uniform float uD, uZ, uT; varying vec2 vUv;
  vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return -1. + 2. * fract(sin(p) * 43758.5453); }
  float gnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
    return mix(mix(dot(h2(i), f), dot(h2(i + vec2(1., 0.)), f - vec2(1., 0.)), u.x),
               mix(dot(h2(i + vec2(0., 1.)), f - vec2(0., 1.)), dot(h2(i + vec2(1., 1.)), f - vec2(1., 1.)), u.x), u.y) * .5 + .5; }
  void main(){
    // "cover": el video llena la pantalla sin deformarse; además avanza (zoom) con el scroll
    float ra = uRes.x / uRes.y, rv = uVid.x / uVid.y;
    vec2 uv = vUv - .5;
    if (ra > rv) uv.y *= rv / ra; else uv.x *= ra / rv;
    uv = uv + .5;
    vec3 col = texture2D(uTex, uv).rgb;
    // brillo suavizado (4 muestras) para que el borde de la máscara no siga el ruido del video
    vec2 o = 5. / uRes;
    float l = 0.;
    l += dot(texture2D(uTex, uv + vec2(o.x, o.y)).rgb, vec3(.299, .587, .114));
    l += dot(texture2D(uTex, uv + vec2(-o.x, o.y)).rgb, vec3(.299, .587, .114));
    l += dot(texture2D(uTex, uv + vec2(o.x, -o.y)).rgb, vec3(.299, .587, .114));
    l += dot(texture2D(uTex, uv + vec2(-o.x, -o.y)).rgb, vec3(.299, .587, .114));
    l *= .25;
    // un poco de ruido grande y lento: rompe las zonas parejas para que el borde sea de nube
    vec2 q = vUv * vec2(ra, 1.) * 2.2 + vec2(uT * .02, -uT * .015);
    float n = gnoise(q) * .65 + gnoise(q * 2.3 + 4.1) * .35;
    float v = l * .72 + n * .28;
    float e = mix(1.02, -.35, uD);
    float a = smoothstep(e - .14, e + .14, v) * smoothstep(0., .05, uD);
    float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
    gl_FragColor = vec4((col + g / 200.) * a, a);
  }`;
  const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
  } catch (e) { console.warn("Nube real: WebGL no disponible", e); canvas.remove(); video.style.visibility = ""; window.AcquaNubeReal = { set(d, z, t) { T = t || 0; video.style.opacity = d.toFixed(3); seek(); } }; return; }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const U = { res: gl.getUniformLocation(prog, "uRes"), vid: gl.getUniformLocation(prog, "uVid"), d: gl.getUniformLocation(prog, "uD"), z: gl.getUniformLocation(prog, "uZ"), t: gl.getUniformLocation(prog, "uT") };

  // media resolución alcanza: la nube es suave (y el video es de 1280)
  const SCALE = Math.min(1, 0.6 * (devicePixelRatio || 1));
  const resize = () => {
    const w = Math.max(2, Math.round(canvas.clientWidth * SCALE)), h = Math.max(2, Math.round(canvas.clientHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  let hasFrame = false;
  const t0 = performance.now();
  const draw = () => {
    raf = 0;
    if (D <= 0.001) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); canvas.style.visibility = "hidden"; return; }
    seek();
    if (video.readyState >= 2) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); hasFrame = true; }
    if (hasFrame) {
      canvas.style.visibility = "visible";
      resize();
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform2f(U.vid, video.videoWidth || 16, video.videoHeight || 9);
      gl.uniform1f(U.d, D); gl.uniform1f(U.z, Z); gl.uniform1f(U.t, (performance.now() - t0) / 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    raf = requestAnimationFrame(draw);
  };
  window.AcquaNubeReal = { set(d, z, t) { D = d; Z = z; T = t || 0; if (!raf) raf = requestAnimationFrame(draw); } };
})();
