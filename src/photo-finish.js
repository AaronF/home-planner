// Turns the path tracer's grainy picture into a finished photo: grain is averaged out along each
// surface (using what the scene already knows: colour, direction and distance at every pixel), then
// it's drawn at full screen sharpness, with the brightness set as a camera would.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const JITTERS = 16; // edges in the guides are smoothed by drawing them this many times
const BASE = '0.04'; // added to a surface's colour before dividing by it, so black isn't a divide by zero

const target = (w, h, type = THREE.HalfFloatType, count = 1) => new THREE.WebGLRenderTarget(w, h, {
  count, type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false,
});
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COMMON = `
  varying vec2 vUv;
  float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  uniform vec2 lens; // tan of half the view, across and up
  vec3 place(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * lens, -1.0) * z; } // where a pixel is, seen from the camera
  // 1 for the same flat surface, towards 0 for a different one. a, b: direction (xyz) and distance (w)
  float same(vec4 a, vec3 pa, vec4 b, vec3 pb, float sharp) {
    if (a.w < 0.01 || b.w < 0.01) return a.w < 0.01 && b.w < 0.01 ? 1.0 : 0.0; // the sky
    float n = pow(max(0.0, dot(normalize(a.xyz + 1e-5), normalize(b.xyz + 1e-5))), sharp);
    return n * exp(-abs(dot(normalize(a.xyz + 1e-5), pb - pa)) / (0.006 * a.w + 0.002));
  }`;
const pass = (uniforms, fragmentShader, extra) => new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
  vertexShader: VERT, fragmentShader: COMMON + fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra,
}));

// Every pixel's surface colour (a: 1 where there's something of the house) and direction + distance.
const guideMaterial = m => {
  if (m.userData.window) return new THREE.ShaderMaterial({ // the garden shows here
    glslVersion: THREE.GLSL3, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; void main() { a = b = vec4(0.0); }',
  });
  const map = m.emissiveMap || m.map, lit = m.emissiveIntensity > 0 && m.emissive.getHex() > 0;
  map?.updateMatrix();
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: m.side,
    uniforms: { colour: { value: lit ? new THREE.Color(1, 1, 1) : m.color }, map: { value: map }, uvT: { value: map ? map.matrix : new THREE.Matrix3() }, house: { value: m.userData.backdrop ? 0 : 1 } },
    vertexShader: `out vec2 vUv; out vec3 vN; out float vZ; uniform mat3 uvT;
      void main() { vUv = (uvT * vec3(uv, 1.0)).xy; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vZ = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
      in vec2 vUv; in vec3 vN; in float vZ; uniform vec3 colour; uniform sampler2D map; uniform float house;
      void main() { a = vec4(colour${map ? ' * texture(map, vUv).rgb' : ''}, house); b = vec4(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), vZ); }`,
  });
};

export function createFinish(renderer, scene, camera, [w, h], [W, H], { mood, tint }, garden) {
  const lens = new THREE.Vector2(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, Math.tan((camera.fov * Math.PI) / 360));
  const px = new THREE.Vector2(1 / w, 1 / h), bin = [];
  const keep = o => (bin.push(o), o);
  const draw = (quad, to) => { renderer.setRenderTarget(to); quad.render(renderer); };

  const add = keep(pass({ a: null, b: null }, '', {
    glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `layout(location = 0) out vec4 x; layout(location = 1) out vec4 y; in vec2 vUv; uniform sampler2D a, b;
      void main() { x = texture(a, vUv); y = texture(b, vUv); if (y.w == 0.0) x.rgb = vec3(1.0 - ${BASE}); x /= ${JITTERS}.0; y /= ${JITTERS}.0; }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  }));
  const tidy = keep(pass({ a: null, b: null }, '', {
    glslVersion: THREE.GLSL3, vertexShader: add.material.vertexShader,
    fragmentShader: `layout(location = 0) out vec4 x; layout(location = 1) out vec4 y; in vec2 vUv; uniform sampler2D a, b;
      void main() { x = texture(a, vUv); y = texture(b, vUv);
        if (x.a < 0.02) y = vec4(0.0); else { x.rgb = max(x.rgb - (1.0 - x.a) * (1.0 - ${BASE}), 0.0) / x.a; y /= x.a; } }`,
  }));
  function guides(gw, gh) {
    const one = target(gw, gh, THREE.HalfFloatType, 2), sum = keep(target(gw, gh, THREE.HalfFloatType, 2)), swapped = [], made = new Map();
    one.depthBuffer = true;
    scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      swapped.push([o, o.material]);
      if (o.material.userData.surface === 'glass' && !o.material.userData.window) return (o.visible = false); // looked through, not at
      if (!made.has(o.material)) made.set(o.material, guideMaterial(o.material));
      o.material = made.get(o.material);
    });
    const { background, environment } = scene, eye = camera.clone();
    scene.background = scene.environment = null;
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(sum);
    renderer.clear();
    for (let k = 1; k <= JITTERS; k++) {
      const halton = b => { let f = 1, r = 0; for (let i = k; i; i = Math.floor(i / b)) r += (f /= b) * (i % b); return r - 0.5; };
      eye.setViewOffset(gw, gh, halton(2), halton(3), gw, gh);
      renderer.setRenderTarget(one);
      renderer.clear();
      renderer.render(scene, eye);
      [add.material.uniforms.a.value, add.material.uniforms.b.value] = one.textures;
      renderer.autoClear = false;
      draw(add, sum);
      renderer.autoClear = true;
    }
    Object.assign(scene, { background, environment });
    for (const [o, m] of swapped) Object.assign(o, { material: m, visible: true });
    for (const m of made.values()) m.dispose();
    one.dispose();
    if (!garden) return sum.textures;
    // where a pixel's part window, part frame, keep just the frame's own colour and distance (a says how much)
    const own = keep(target(gw, gh, THREE.HalfFloatType, 2));
    [tidy.material.uniforms.a.value, tidy.material.uniforms.b.value] = sum.textures;
    draw(tidy, own);
    return own.textures;
  }
  const [loA, loB] = guides(w, h), [hiA, hiB] = w === W ? [loA, loB] : guides(W, H);

  // The garden, a little out of focus: the camera's focused on the room
  const outdoors = garden && keep(target(W, H));
  if (garden) {
    const sharp = target(W, H), auto = renderer.shadowMap.enabled;
    Object.assign(sharp, { samples: 4, depthBuffer: true });
    renderer.shadowMap.enabled = true;
    renderer.setRenderTarget(sharp);
    renderer.render(garden, camera);
    renderer.shadowMap.enabled = auto;
    const blur = pass({ map: sharp.texture, spread: new THREE.Vector2(0.0028, (0.0028 * W) / H), haze: garden.userData.haze }, `
      uniform sampler2D map; uniform vec2 spread; uniform vec3 haze;
      void main() {
        vec3 sum = vec3(0.0); float s = 0.0;
        for (int i = 0; i < 48; i++) { // an even disc, as a lens makes; bright points stay bright
          float k = (float(i) + 0.5) / 48.0, t = float(i) * 2.399963;
          vec3 c = texture2D(map, vUv + sqrt(k) * vec2(cos(t), sin(t)) * spread).rgb; float w = 0.4 + lum(c);
          sum += c * w; s += w;
        }
        vec3 c = sum / s;
        gl_FragColor = vec4(mix(vec3(lum(c)), c, haze.y) * haze.x + haze.z, 1.0); // brighter and paler than indoors, as a camera set for the room sees it
      }`);
    draw(blur, outdoors);
    blur.material.dispose(); blur.dispose(); sharp.dispose();
    renderer.setRenderTarget(null);
  }

  let [now, next] = [keep(target(w, h)), keep(target(w, h))];
  let [half, older] = [keep(target(w, h, THREE.FloatType)), keep(target(w, h, THREE.FloatType))]; // earlier versions of the picture
  let halfN = 0, olderN = 0;
  const copy = keep(pass({ map: null }, 'uniform sampler2D map; void main() { gl_FragColor = texture2D(map, vUv); }'));
  // Light falling on each surface (its colour divided out), and in a how unsure it is: how far the picture
  // has moved since it had fewer passes. Lone bright specks are held to their neighbours.
  const light = keep(pass({ map: null, before: null, A: loA, B: loB, px, lens, k: 0, sky: garden ? 1 : 0 }, `
    uniform sampler2D map, before, A, B; uniform vec2 px; uniform float k, sky;
    vec3 own(vec2 q) { vec4 a = texture2D(A, q); return sky < 0.5 ? a.rgb + ${BASE} : a.a < 0.02 ? vec3(1.0) : (a.rgb + ${BASE}) * max(a.a, 0.2); }
    void main() {
      vec3 c = texture2D(map, vUv).rgb, d = own(vUv), e = c / d;
      float top = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) if (x != 0 || y != 0) {
        vec2 q = vUv + vec2(x, y) * px;
        top = max(top, lum(texture2D(map, q).rgb / own(q)));
      }
      float l = lum(e), moved = k > 0.0 ? lum(abs(c - texture2D(before, vUv).rgb) / d) : l;
      if (l > top * 1.3) { e *= top * 1.3 / l; moved = min(moved, top); }
      gl_FragColor = vec4(e, k > 0.0 ? moved * moved * k : moved * moved);
    }`));
  const steady = keep(pass({ map: null, B: loB, px, lens, passes: 1 }, `
    uniform sampler2D map, B; uniform vec2 px; uniform float passes;
    void main() {
      vec4 c = texture2D(map, vUv), g = texture2D(B, vUv); vec3 p = place(vUv, g.w); float v = 0.0, s = 0.0;
      for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
        vec2 q = vUv + vec2(x, y) * px; vec4 gq = texture2D(B, q);
        float t = same(g, p, gq, place(q, gq.w), 16.0) + 1e-4;
        v += texture2D(map, q).a * t; s += t;
      }
      float l = lum(c.rgb); gl_FragColor = vec4(c.rgb, max(v / s, l * l * 0.2 / passes)); // (never quite sure early on)
    }`));
  const smooth = keep(pass({ map: null, B: loB, px, lens, step_: 1 }, `
    uniform sampler2D map, B; uniform vec2 px; uniform float step_;
    void main() {
      vec4 c = texture2D(map, vUv), g = texture2D(B, vUv); vec3 p = place(vUv, g.w);
      float l = lum(c.rgb), give = 4.5 * sqrt(c.a) + 1e-4, s = 1.0; vec3 sum = c.rgb; float v = c.a;
      for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) if (x != 0 || y != 0) {
        vec2 q = vUv + vec2(x, y) * px * step_;
        if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
        vec4 cq = texture2D(map, q), gq = texture2D(B, q);
        float t = exp(-float(x * x + y * y) * 0.4) * same(g, p, gq, place(q, gq.w), 48.0) * exp(-abs(lum(cq.rgb) - l) / give);
        sum += cq.rgb * t; v += cq.a * t * t; s += t;
      }
      gl_FragColor = vec4(sum / s, v / (s * s));
    }`));
  const meter = keep(pass({ map: null, A: loA, lens }, 'uniform sampler2D map, A; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, texture2D(A, vUv).a); }'));
  const metered = keep(target(96, 54, THREE.FloatType)), readings = new Float32Array(96 * 54 * 4);
  const show = keep(pass({ map: null, A: hiA, B: hiB, loA, loB, size: new THREE.Vector2(w, h), lens, gain: new THREE.Vector3(), outdoors: outdoors?.texture, bright: 1, sky: garden ? 1 : 0 }, `
    uniform sampler2D map, A, B, loA, loB, outdoors; uniform vec2 size; uniform vec3 gain; uniform float bright, sky;
    vec3 film(vec3 c) { // true colours up to a point, then highlights ease off to white
      float top = max(c.r, max(c.g, c.b)); const float a = 0.62;
      if (top < a) return c;
      float to = 1.0 - (1.0 - a) * (1.0 - a) / (top + 1.0 - 2.0 * a);
      return mix(c * to / top, vec3(to), 1.0 - 1.0 / (0.12 * (top - to) + 1.0));
    }
    void main() {
      vec4 a = texture2D(A, vUv), g = texture2D(B, vUv);
      vec3 p = place(vUv, g.w), e = vec3(0.0), beyond = vec3(0.0); float s = 0.0, sb = 0.0;
      vec2 at = vUv * size - 0.5, f = fract(at); ivec2 o = ivec2(floor(at));
      for (int y = -2; y <= 3; y++) for (int x = -2; x <= 3; x++) {
        ivec2 i = clamp(o + ivec2(x, y), ivec2(0), ivec2(size) - 1); vec2 q = (vec2(i) + 0.5) / size, d = vec2(x, y) - f;
        vec4 gq = texelFetch(loB, i, 0); float full = texelFetch(loA, i, 0).a;
        vec3 c = texelFetch(map, i, 0).rgb; float near = exp(-dot(d, d) * 1.3);
        // (pixels across an edge are a mix of two surfaces, so only used if there's nothing better)
        float whole = gq.w > 0.01 ? length(gq.xyz) * (sky > 0.5 ? (full < 0.25 ? 0.0 : 0.85 + 0.15 * full) : 1.0) : 1.0;
        float t = near * (same(g, p, gq, place(q, gq.w), 24.0) * pow(whole, 24.0) + 1e-6);
        if (sky > 0.5 && full < 0.01) { beyond += c * near; sb += near; }
        t /= 1.0 + 2.0 * lum(c * gain); // so one dazzling neighbour doesn't swamp the rest
        e += c * t; s += t;
      }
      e *= gain / s;
      e *= pow(max(lum(e), 1.0), -0.45); // eased off where it's strong (sun on a floor), as a photographer would
      vec3 c = e * (a.rgb + ${BASE});
      if (sky > 0.5 && a.a < 0.999) { // the view outside, or an edge against it
        vec3 view = texture2D(outdoors, vUv).rgb * bright + (sb > 0.0 ? beyond / sb * gain : vec3(0.0)); // and the room, faintly, in the glass
        c = a.a < 0.02 ? view : mix(view, c, a.a);
      }
      c = film(max(c, 0.0));
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      float speck = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5; // hides bands on plain walls
      gl_FragColor = vec4(c + speck / 255.0, 1.0);
    }`));

  let gain = 1;
  const balance = new THREE.Vector3(1, 1, 1);
  function present(brightness) {
    const u = show.material.uniforms;
    u.gain.value.copy(balance).multiplyScalar(gain * brightness);
    u.bright.value = brightness;
    u.map.value = now.texture;
    draw(show, null);
  }
  return {
    present,
    // Call after every whole pass, so there's always a picture with about half the passes to compare with.
    remember(picture, n) {
      if (n & (n - 1)) return; // 1, 2, 4, 8…
      [half, older] = [older, half];
      [halfN, olderN] = [n, halfN];
      copy.material.uniforms.map.value = picture;
      draw(copy, half);
      renderer.setRenderTarget(null);
    },
    develop(picture, n, brightness) {
      const [before, m] = halfN < n ? [half, halfN] : [older, olderN];
      const useOlder = halfN < n && halfN > n * 0.7 && olderN; // too close to now to tell
      const [b, bn] = useOlder ? [older, olderN] : [before, m];
      Object.assign(light.material.uniforms.map, { value: picture });
      light.material.uniforms.before.value = b.texture;
      light.material.uniforms.k.value = bn ? bn / (n - bn) : 0;
      const swap = () => ([now, next] = [next, now]);
      draw(light, next); swap();
      steady.material.uniforms.map.value = now.texture;
      steady.material.uniforms.passes.value = n;
      draw(steady, next); swap();
      for (const s of n < 48 ? [1, 2, 4, 8, 16, 32] : [1, 2, 4, 8, 16]) {
        smooth.material.uniforms.map.value = now.texture;
        smooth.material.uniforms.step_.value = s;
        draw(smooth, next); swap();
      }
      // Brightness: set so typical surfaces look their own colour (the light on them comes out at `mood`)
      meter.material.uniforms.map.value = now.texture;
      draw(meter, metered);
      renderer.readRenderTargetPixels(metered, 0, 0, 96, 54, readings);
      const inside = [], sum = [0, 0, 0];
      for (let i = 0; i < readings.length; i += 4) {
        const l = readings[i] * 0.2126 + readings[i + 1] * 0.7152 + readings[i + 2] * 0.0722;
        if (!Number.isFinite(l) || readings[i + 3] < 0.5) continue;
        inside.push(l);
        if (l > 0) for (let k = 0; k < 3; k++) sum[k] += readings[i + k] / l;
      }
      const mid = (a, at) => a.sort((x, y) => x - y)[Math.floor(a.length * at)];
      if (inside.length) gain = mood / Math.max(1e-4, mid(inside, 0.55));
      // and most of any colour cast taken out, so paint looks like its swatch
      balance.set(...sum.map(v => (v > 0 ? (inside.length / v) ** tint : 1)));
      present(brightness);
    },
    dispose() { for (const o of bin) { o.material?.dispose(); o.dispose(); } },
  };
}
