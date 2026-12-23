// The garden seen through the windows in a photo: a lawn, a fence, planting, trees and a sky, lit by the
// same sun as the room. It's drawn the quick way (not path traced) and shows behind the glass, slightly
// out of focus, so it adds next to nothing to the time a photo takes.
import * as THREE from 'three';
import { rng } from './textures.js';

const DOWN = -0.12; // the ground, just below the floor inside (metres)
const GAP = 8; // from the house to the fence

const canvasTexture = (w, h, draw, [rx, ry]) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.repeat.set(rx, ry);
  return t;
};
const matte = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });

// Leaf colours by month: [trees and shrubs, how much they vary towards the second colour]
function leaves(month) {
  if (month === 10 || month === 11) return [['#7d7a35', '#a8762c', '#5f7038'], '#8f5a24'];
  if (month === 12 || month <= 2) return [['#667a4b', '#747d54', '#5b7148'], '#8a8058']; // evergreens, dull
  if (month <= 5) return [['#6f9440', '#83a34c', '#5d8840'], '#a5bd62'];
  return [['#54783a', '#658742', '#486c38'], '#87a052'];
}

// box: the house { x0, x1, z0, z1 } in metres. walls: its outside walls { a, b, n, y0, y1, openings: [{ a, b,
// y0, y1 }] }; roofs: { points, y }. sun: { dir, colour, strength } (dir points to it; none at night).
export function createGarden({ box, walls, roofs, sun, night, cloudy, month, glow }) {
  const scene = new THREE.Scene();
  scene.userData.haze = night ? new THREE.Vector3(1, 0.9, 0) : new THREE.Vector3(1.45, 0.72, 0.07); // brightness, strength of colour, mist
  const r = rng(20261), between = (a, b) => a + r() * (b - a);
  const mesh = (geo, material, cast = true) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = cast; m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2;
  const edge = { x0: box.x0 - GAP, x1: box.x1 + GAP, z0: box.z0 - GAP, z1: box.z1 + GAP };

  // Light. White in full sun comes out about twice as bright as white in the room: outside always is.
  const low = sun ? Math.max(0, 1 - sun.dir.y / 0.45) : 0; // the sun's low: warmer, hazier
  const horizon = new THREE.Color(night ? '#1d2942' : '#dfe8ee').lerp(new THREE.Color('#f3dfc8'), night ? 0 : low * 0.5).multiplyScalar(night ? 1.7 : 1.1);
  const zenith = new THREE.Color(night ? '#0a1226' : '#5f95d6').multiplyScalar(night ? 1.7 : 1);
  scene.fog = new THREE.Fog(horizon, night ? 8 : 18, 120);
  scene.add(new THREE.HemisphereLight(night ? '#51689c' : '#dfeaf7', night ? '#0c1016' : '#7f8560', night ? 2.6 : cloudy ? 4 : 3.4));
  if (sun) {
    const s = new THREE.DirectionalLight(sun.colour, sun.strength);
    s.position.set(cx, 0, cz).addScaledVector(sun.dir, 60);
    s.target.position.set(cx, 0, cz);
    s.castShadow = true;
    const R = Math.hypot(edge.x1 - edge.x0, edge.z1 - edge.z0) / 2 + 6;
    Object.assign(s.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 140 });
    s.shadow.mapSize.set(4096, 4096);
    s.shadow.bias = -0.0005;
    s.shadow.normalBias = 0.04;
    scene.add(s, s.target);
  }
  for (const p of glow || []) { // lamplight falling out of the windows
    const l = new THREE.PointLight('#ffc88c', 5, 9, 1.6);
    l.position.copy(p);
    scene.add(l);
  }

  // Sky, with soft cloud
  const sky = mesh(new THREE.SphereGeometry(150, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { zenith: { value: zenith }, horizon: { value: horizon }, sunAt: { value: sun ? sun.dir : new THREE.Vector3(0, -1, 0) }, cloud: { value: new THREE.Color(night ? '#232c40' : '#ffffff').multiplyScalar(night ? 1.4 : 1.3) }, cover: { value: cloudy ? 0.62 : 0.42 } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 zenith, horizon, sunAt, cloud; uniform float cover;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 v = normalize(d); float up = max(v.y, 0.0);
        vec3 c = mix(horizon, zenith, pow(smoothstep(0.0, 0.9, up), 0.65));
        c += vec3(1.0, 0.85, 0.6) * pow(max(dot(v, sunAt), 0.0), 24.0) * 0.6;
        vec2 p = v.xz / (up + 0.16) * 1.1; float n = 0.0, k = 0.5;
        for (int i = 0; i < 5; i++) { n += noise(p) * k; p = p * 2.1 + 7.3; k *= 0.5; }
        c = mix(c, cloud * mix(0.86, 1.0, n), smoothstep(1.0 - cover - 0.06, 1.0 - cover + 0.28, n) * smoothstep(0.0, 0.12, up) * 0.85);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }), false);
  sky.position.set(cx, 0, cz);
  sky.receiveShadow = false;
  sky.renderOrder = -1;

  // Ground: grass, and paving round the house
  const grass = canvasTexture(512, 512, (g, N) => {
    g.fillStyle = month >= 11 || month <= 2 ? '#73804f' : '#75903f';
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < 26000; i++) {
      g.strokeStyle = r() < 0.5 ? `rgba(40,62,20,${r() * 0.35})` : `rgba(178,192,110,${r() * 0.3})`;
      const x = r() * N, y = r() * N;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + between(-3, 3), y - between(2, 8)); g.stroke();
    }
  }, [100, 100]);
  mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), matte('#ffffff', { map: grass }), false).position.set(cx, DOWN - 0.02, cz);
  const slabs = canvasTexture(256, 256, (g, N) => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const v = between(168, 192); g.fillStyle = `rgb(${v},${v - 5},${v - 14})`; g.fillRect((x * N) / 2, (y * N) / 2, N / 2, N / 2); }
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,66,58' : '225,220,208'},${r() * 0.25})`; g.fillRect(r() * N, r() * N, 2, 2); }
    g.fillStyle = '#7d786d'; for (const at of [0, N / 2]) { g.fillRect(at, 0, 3, N); g.fillRect(0, at, N, 3); }
  }, [(box.x1 - box.x0 + 4) / 1.2, (box.z1 - box.z0 + 4) / 1.2]);
  mesh(new THREE.PlaneGeometry(box.x1 - box.x0 + 4, box.z1 - box.z0 + 4).rotateX(-Math.PI / 2), matte('#ffffff', { map: slabs }), false).position.set(cx, DOWN, cz);

  // Fence: boarded panels between posts, on a gravel board
  const boards = canvasTexture(512, 256, (g, w, h) => {
    for (let k = 0; k < 14; k++) {
      const x = (k * w) / 14, v = between(0.82, 1.08);
      g.fillStyle = `rgb(${168 * v},${138 * v},${104 * v})`; g.fillRect(x, 0, w / 14 + 1, h);
      for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(80,56,34,${r() * 0.2})`; g.fillRect(x + (r() * w) / 14, 0, 1, h); }
      g.fillStyle = 'rgba(44,30,18,0.65)'; g.fillRect(x, 0, 3, h);
    }
  }, [1, 1]);
  const panel = matte('#ffffff', { map: boards }), timber = matte('#8f7454'), concrete = matte('#a9a59b');
  const run = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.9)), turn = Math.atan2(-(z1 - z0), x1 - x0);
    const bit = (w, h, d, t, y, m) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x0 + (x1 - x0) * t, DOWN + y, z0 + (z1 - z0) * t); o.rotation.y = turn; };
    for (let k = 0; k <= n; k++) {
      bit(0.1, 1.95, 0.1, k / n, 0.97, timber);
      if (k === n) break;
      bit(len / n - 0.1, 1.6, 0.03, (k + 0.5) / n, 1.0, panel);
      bit(len / n - 0.1, 0.18, 0.05, (k + 0.5) / n, 0.09, concrete);
      bit(len / n - 0.1, 0.04, 0.07, (k + 0.5) / n, 1.82, timber);
    }
  };
  run(edge.x0, edge.z0, edge.x1, edge.z0); run(edge.x1, edge.z0, edge.x1, edge.z1);
  run(edge.x1, edge.z1, edge.x0, edge.z1); run(edge.x0, edge.z1, edge.x0, edge.z0);

  // Planting: every leaf is a small card facing roughly outwards from its clump
  const [greens, other] = leaves(month), cards = [], cores = [], trunk = matte('#6d5b49');
  const clump = (x, y, z, rx, ry, rz, colour, size) => {
    cores.push({ x, y, z, rx: rx * 0.86, ry: ry * 0.86, rz: rz * 0.86, colour });
    const area = 4 * Math.PI * ((rx * ry + ry * rz + rx * rz) / 3), n = Math.min(2600, Math.round((area / (size * size)) * 1.6));
    for (let i = 0; i < n; i++) {
      const u = between(-1, 1), t = r() * Math.PI * 2, q = Math.sqrt(1 - u * u), out = between(0.84, 1.1);
      cards.push({ x: x + q * Math.cos(t) * rx * out, y: y + u * ry * out, z: z + q * Math.sin(t) * rz * out, nx: q * Math.cos(t), ny: u, nz: q * Math.sin(t), size: size * between(0.7, 1.4), colour, deep: 0.62 + 0.24 * (u + 1) * 0.8 });
    }
  };
  const green = () => new THREE.Color(greens[Math.floor(r() * greens.length)]);
  const tree = (x, z, h, spread, size) => {
    const stem = mesh(new THREE.CylinderGeometry(h * 0.012, h * 0.026, h * 0.6, 8), trunk);
    stem.position.set(x, DOWN + h * 0.3, z);
    const colour = green(), lean = between(-0.12, 0.12) * h;
    for (let k = 0, n = 15; k < n; k++) { // boughs of all sizes: widest low down, a ragged top
      const up = 0.26 + 0.62 * ((k + r()) / n), t = k * 2.4 + r() * 1.2, out = Math.sin(Math.PI * Math.min(1, (up + 0.05) / 0.98)) * spread, s = spread * between(0.38, 0.6) * (1.1 - up * 0.3);
      const wide = out * between(0.25, 0.7);
      clump(x + lean * up + Math.cos(t) * wide, DOWN + h * up, z + Math.sin(t) * wide, s * between(0.9, 1.3), s * between(0.8, 1.05), s, colour.clone().multiplyScalar(between(0.85, 1.12)), size);
    }
  };
  // a border of shrubs along the fence, and the odd lower plant in front
  const sides = [[edge.x0, edge.z0, 1, 0, 0, 1], [edge.x1, edge.z0, 0, 1, -1, 0], [edge.x1, edge.z1, -1, 0, 0, -1], [edge.x0, edge.z1, 0, -1, 1, 0]];
  for (const [x, z, dx, dz, nx, nz] of sides) {
    const len = dx ? edge.x1 - edge.x0 : edge.z1 - edge.z0;
    for (let s = 1; s < len - 0.6; s += between(0.9, 2.6)) {
      const h = between(0.35, 0.95), w = between(0.45, 0.85), off = 0.35 + w * 0.8;
      clump(x + dx * s + nx * off, DOWN + h * 0.75, z + dz * s + nz * off, w, h, w * 0.85, green(), 0.11);
    }
    // a tree inside the fence, near a corner so it frames the view instead of blocking it, and some beyond
    if (r() < 0.8) { const s = len * between(0.1, 0.24); tree(x + dx * s + nx * 1.9, z + dz * s + nz * 1.9, between(3.6, 4.8), 1.25, 0.12); }
    for (let s = between(-4, 2); s < len + 5; s += between(4.5, 9)) { const off = between(4, 13); tree(x + dx * s - nx * off, z + dz * s - nz * off, between(6, 10.5), between(2, 3.1), 0.24); }
  }
  // hedges and thickets beyond the fence, so from upstairs it isn't bare grass
  for (const [reach, n, most] of [[17, 44, 1.7], [30, 60, 2.8]]) for (let k = 0; k < n; k++) {
    if (r() < 0.12) continue; // gaps
    const t = ((k + r() * 0.7) / n) * Math.PI * 2, s = most * between(0.55, 1), W = (box.x1 - box.x0) / 2 + reach + between(-1, 1), D = (box.z1 - box.z0) / 2 + reach + between(-1, 1);
    clump(cx + Math.cos(t) * W, DOWN + s * 0.6, cz + Math.sin(t) * D, s * 1.5, s, s * 1.3, green(), 0.34);
  }
  // far trees, all the way round, fading into the haze
  for (let k = 0; k < 46; k++) {
    const t = ((k + r() * 0.8) / 46) * Math.PI * 2, d = between(46, 72), s = between(3.5, 6);
    clump(cx + Math.cos(t) * d, DOWN + s * 0.75, cz + Math.sin(t) * d, s * 1.25, s, s * 1.25, green(), 0.95);
  }
  const at = new THREE.Object3D(), tint = new THREE.Color(other), c = new THREE.Color();
  const leaf = new THREE.BufferGeometry(); // two halves, slightly folded
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.5, 0, 0.32, 0, 0.1, 0, 0.5, 0, 0, -0.5, 0, 0, 0.5, 0, -0.32, 0, 0.1], 3));
  leaf.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0.4, 0, 0.9, 0, 0, 1, 0, 0, 1, 0, 0, 1, -0.4, 0, 0.9], 3));
  const foliage = new THREE.InstancedMesh(leaf, matte('#ffffff', { side: THREE.DoubleSide }), cards.length);
  cards.forEach((l, i) => {
    at.position.set(l.x, l.y, l.z);
    at.lookAt(l.x + l.nx + between(-0.8, 0.8), l.y + l.ny + between(-0.4, 0.9), l.z + l.nz + between(-0.8, 0.8));
    at.rotateZ(r() * 6.3);
    at.scale.setScalar(l.size);
    at.updateMatrix();
    foliage.setMatrixAt(i, at.matrix);
    foliage.setColorAt(i, c.copy(l.colour).lerp(tint, r() * 0.45).multiplyScalar(l.deep * between(0.8, 1.2)));
  });
  const heart = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), matte('#ffffff'), cores.length); // so you can't see right through
  at.rotation.set(0, 0, 0);
  cores.forEach((l, i) => {
    at.position.set(l.x, l.y, l.z); at.scale.set(l.rx, l.ry, l.rz); at.updateMatrix();
    heart.setMatrixAt(i, at.matrix);
    heart.setColorAt(i, c.copy(l.colour).multiplyScalar(0.38));
  });
  for (const m of [foliage, heart]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }

  // The house's own outside walls, for when you can see round a corner to them. They face outwards only,
  // so from indoors they're never in the way.
  const render = matte('#d8cfc0', { shadowSide: THREE.DoubleSide }), frame = matte('#f4f3ee'), roof = matte('#6b6a68');
  const pane = night ? new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc98f').multiplyScalar(0.75) }) : new THREE.MeshStandardMaterial({ color: '#4d5a66', roughness: 0.3 });
  const quad = (a, b, y0, y1, n, off, material) => {
    const p = [a, b].map(q => [q[0] + n[0] * off, q[1] + n[1] * off]), geo = new THREE.BufferGeometry();
    const v = [[...p[0], y0], [...p[1], y0], [...p[1], y1], [...p[0], y0], [...p[1], y1], [...p[0], y1]];
    const facing = (p[1][1] - p[0][1]) * -n[0] + (p[1][0] - p[0][0]) * n[1]; // keep the front outwards
    if (facing < 0) [v[1], v[2], v[4], v[5]] = [v[2], v[1], v[5], v[4]];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v.flatMap(([x, z, y]) => [x, y, z]), 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(v.flatMap(() => [n[0], 0, n[1]]), 3));
    mesh(geo, material);
  };
  for (const w of walls) {
    quad(w.a, w.b, w.y0, w.y1, w.n, 0, render);
    for (const o of w.openings) {
      quad(o.a, o.b, o.y0, o.y1, w.n, 0.01, frame);
      const dx = o.b[0] - o.a[0], dz = o.b[1] - o.a[1], l = Math.hypot(dx, dz) || 1, e = Math.min(0.06, l / 5);
      quad([o.a[0] + (dx / l) * e, o.a[1] + (dz / l) * e], [o.b[0] - (dx / l) * e, o.b[1] - (dz / l) * e], o.y0 + e, o.y1 - e, w.n, 0.02, pane);
    }
  }
  for (const f of roofs) mesh(new THREE.ShapeGeometry(new THREE.Shape(f.points.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), roof).position.y = f.y;

  return {
    scene,
    dispose() {
      scene.traverse(o => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
        if (o.isInstancedMesh) o.dispose();
        o.shadow?.dispose?.();
      });
    },
  };
}
