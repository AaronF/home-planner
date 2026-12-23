// Turns a part of a piece of furniture (see furniture.js) into 3D geometry. Parts are in cm, geometry in
// metres. Every geometry has the same make-up (no index; position, normal, uv), so parts can be joined.
import * as THREE from 'three';

const M = 0.01, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

// Collects triangles. A corner is [x, y, z, nx, ny, nz]; each triangle is turned to face its normals.
function collector() {
  const pos = [], nor = [];
  const tri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) return; // no area: the point of a cone, a seam
    const mx = a[3] + b[3] + c[3], my = a[4] + b[4] + c[4], mz = a[5] + b[5] + c[5];
    for (const p of nx * mx + ny * my + nz * mz < 0 ? [a, c, b] : [a, b, c]) {
      pos.push(p[0], p[1], p[2]);
      nor.push(p[3], p[4], p[5]);
    }
  };
  return {
    tri,
    quad: (a, b, c, d) => { tri(a, b, c); tri(a, c, d); },
    done() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      return geo;
    },
  };
}

// Where to cut one side of a box, so its rounded edges are smooth: k cuts round each edge, m along the middle.
function cuts(half, r, k, m) {
  const edge = Array.from({ length: k + 1 }, (_, i) => half - r + r * Math.tan((Math.PI / 4) * (1 - i / k))); // from the corner in
  const mid = Array.from({ length: Math.max(0, m - 1) }, (_, i) => lerp(half - r, r - half, (i + 1) / m));
  const all = [...edge, ...mid, ...edge.map(v => -v).reverse()];
  return all.filter((v, i) => !i || Math.abs(v - all[i - 1]) > 1e-6);
}

// A box with rounded edges. r: how rounded; puff: how far each face bulges, one number or [x, y, z]; bend:
// how far the middle curves back (-z) from the ends; crease: soft wrinkles, that deep.
function roundedBox({ box: [x0, x1, y0, y1, z0, z1], r, puff = 0, bend = 0, crease = 0 }) {
  const half = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const R = Math.min(r, half[0] * 0.999, half[1] * 0.999, half[2] * 0.999), puffs = [puff].flat().length === 3 ? puff : [puff, puff, puff];
  const soft = !!(puff || bend || crease), k = R < 1 ? 1 : R < 4 ? 2 : 3, m = soft ? 6 : 1;
  const lines = half.map(h => cuts(h, R, k, m)), inner = half.map(h => h - R), out = collector();
  const place = q => {
    const i = q.map((v, a) => Math.min(inner[a], Math.max(-inner[a], v))), d = q.map((v, a) => v - i[a]), len = Math.hypot(...d) || 1;
    const n = d.map(v => v / len), p = i.map((v, a) => v + n[a] * R);
    if (!soft) return [...p, ...n];
    const t = p.map((v, a) => v / half[a]), bulge = t.map(v => Math.max(0, 1 - v * v));
    const wave = crease && crease * (Math.sin(p[0] * 0.13 + p[2] * 0.05) * Math.sin(p[2] * 0.09 - p[0] * 0.04 + 1) + 0.5 * Math.sin(p[0] * 0.05 + p[2] * 0.21));
    return [
      p[0] + t[0] * puffs[0] * bulge[1] * bulge[2],
      p[1] + t[1] * puffs[1] * bulge[0] * bulge[2] + (t[1] > 0 ? wave * bulge[0] * bulge[2] : 0),
      p[2] + t[2] * puffs[2] * bulge[0] * bulge[1] - bend * bulge[0],
      ...n,
    ];
  };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const [b, c] = [(a + 1) % 3, (a + 2) % 3], U = lines[b], V = lines[c];
    const grid = U.map(u => V.map(v => { const q = []; q[a] = s * half[a]; q[b] = u; q[c] = v; return place(q); }));
    if (soft) grid.forEach((row, i) => row.forEach((p, j) => { // the bulged surface's own direction, away from its edges
      if (!i || !j || i === U.length - 1 || j === V.length - 1) return;
      const e = grid[i + 1][j].map((v, n) => v - grid[i - 1][j][n]), f = grid[i][j + 1].map((v, n) => v - grid[i][j - 1][n]);
      const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], len = Math.hypot(...n) || 1, side = n[0] * p[3] + n[1] * p[4] + n[2] * p[5] < 0 ? -1 : 1;
      p.n = n.map(v => (v / len) * side);
    }));
    if (soft) grid.forEach(row => row.forEach(p => p.n && p.splice(3, 3, ...p.n)));
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) out.quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
  }
  return out.done().translate(...mid);
}

// The outline of a ring: points round it, each with the way it faces. a, b: half its width and depth;
// c: corner radius (an oval without one); big: the front right corner's own radius.
function outline(a, b, c, big) {
  if (c == null) {
    const n = Math.max(a, b) < 4 ? 14 : 36;
    return Array.from({ length: n }, (_, i) => {
      const t = (i / n) * TAU, x = Math.cos(t), z = Math.sin(t), nx = x * b, nz = z * a, len = Math.hypot(nx, nz) || 1;
      return [a * x, b * z, nx / len, nz / len];
    });
  }
  const pts = [];
  for (let q = 0; q < 4; q++) for (let i = 0, k = big && !q ? 18 : c > 5 ? 8 : 4, r = Math.min(big && !q ? big : c, 2 * a, 2 * b); i <= k; i++) {
    const t = ((q + i / k) / 4) * TAU, [sx, sz] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q];
    pts.push([sx * (a - r) + r * Math.cos(t), sz * (b - r) + r * Math.sin(t), Math.cos(t), Math.sin(t)]);
  }
  return pts;
}

// A shape made of level rings, joined one to the next: turned legs, lampshades, basins, baths. Each ring is
// [inset, y, { z, b, c }]: how far in from the full size (null: closed to a point); z: moved front or back;
// b: its own inset front to back; c: its own corner radius. a, b, corner: the full size, as for outline.
function rings({ at: [x, z], a, b, corner: size, big, rings: list }) {
  const out = collector();
  const all = list.map(([inset, y, o = {}]) => {
    const dz = o.z || 0, ra = inset == null ? 0 : a - inset, rb = inset == null ? 0 : b - (o.b ?? inset);
    const rc = size == null ? null : inset == null ? 0 : o.c ?? Math.max(0.3, size - inset);
    // (a point has as many points as the ring it closes, all in one place)
    return { y, dz, r: ra, pts: inset == null ? null : outline(Math.max(ra, 0.01), Math.max(rb, 0.01), rc, big && big - inset) };
  });
  const count = Math.max(...all.map(g => g.pts?.length || 0));
  for (const g of all) {
    g.pts ??= Array.from({ length: count }, () => [0, 0, 0, 0]);
    if (g.pts.length !== count) g.pts = Array.from({ length: count }, (_, i) => g.pts[Math.floor((i / count) * g.pts.length)]);
  }
  // each band's slope; where two bands meet at a gentle angle, they share the direction between them
  const slope = all.slice(1).map((g, i) => { const dy = g.y - all[i].y, din = all[i].r - g.r, len = Math.hypot(dy, din) || 1; return [dy / len, din / len]; });
  const flat = i => (!all[i].r || !all[i + 1].r) && Math.abs(slope[i][0]) < 0.05; // a level top or bottom stays flat right to its edge
  const blend = (i, j) => {
    const p = slope[i], q = slope[j];
    if (!q || flat(i) || p[0] * q[0] + p[1] * q[1] < 0.72) return p;
    const s = [p[0] + q[0], p[1] + q[1]], len = Math.hypot(...s) || 1;
    return [s[0] / len, s[1] / len];
  };
  for (let i = 0; i < slope.length; i++) {
    const [lo, hi] = [all[i], all[i + 1]], nl = blend(i, i - 1), nh = blend(i, i + 1);
    const at = (g, other, n, k) => { const [px, pz, fx, fz] = g.pts[k], [ox, oz] = fx || fz ? [fx, fz] : other.pts[k].slice(2); return [px + x, g.y, pz + z + g.dz, ox * n[0], n[1], oz * n[0]]; };
    for (let k = 0; k < count; k++) {
      const l = (k + 1) % count;
      out.quad(at(lo, hi, nl, k), at(lo, hi, nl, l), at(hi, lo, nh, l), at(hi, lo, nh, k));
    }
  }
  return out.done();
}

// A round bar along a path. r: its radius, or [start, end]; curve: bends smoothly through the points.
function tube({ tube: pts, r, curve }) {
  const v = pts.map(p => new THREE.Vector3(...p)), [r0, r1] = [r].flat().length === 2 ? r : [r, r], sides = Math.max(r0, r1) < 1.2 ? 8 : 12, out = collector();
  const path = curve ? new THREE.CatmullRomCurve3(v, false, 'centripetal') : null;
  const line = path ? path.getPoints((pts.length - 1) * 4) : v, frames = [];
  let side = null;
  line.forEach((p, i) => {
    const t = line[Math.min(i + 1, line.length - 1)].clone().sub(line[Math.max(i - 1, 0)]).normalize();
    side = side ? side.clone().addScaledVector(t, -side.dot(t)).normalize() : new THREE.Vector3(...(Math.abs(t.y) > 0.9 ? [1, 0, 0] : [0, 1, 0])).cross(t).normalize();
    const other = t.clone().cross(side), rad = lerp(r0, r1, i / (line.length - 1));
    frames.push(Array.from({ length: sides }, (_, k) => {
      const n = side.clone().multiplyScalar(Math.cos((k / sides) * TAU)).addScaledVector(other, Math.sin((k / sides) * TAU));
      return [...p.clone().addScaledVector(n, rad).toArray(), ...n.toArray()];
    }));
    for (const [end, s] of [[0, -1], [line.length - 1, 1]]) if (i === end) frames.at(-1).forEach((c, k, ring) => {
      const n = t.clone().multiplyScalar(s).toArray(), d = ring[(k + 1) % sides];
      out.tri([...p.toArray(), ...n], [...c.slice(0, 3), ...n], [...d.slice(0, 3), ...n]);
    });
  });
  for (let i = 0; i < frames.length - 1; i++) for (let k = 0; k < sides; k++) { const l = (k + 1) % sides; out.quad(frames[i][k], frames[i][l], frames[i + 1][l], frames[i + 1][k]); }
  return out.done();
}

// An upright sheet following a line on the floor, [x, z] to [x, z]: curved glass and its rails.
function strip({ strip: path, y0, y1, thick }) {
  const out = collector(), unit = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], len = Math.hypot(x, z) || 1; return [-z / len, x / len]; };
  const across = path.map((p, i) => { // which way is out, at each point
    const u = unit(path[Math.max(i - 1, 0)], p), v = unit(p, path[Math.min(i + 1, path.length - 1)]), n = [u[0] + v[0], u[1] + v[1]], len = Math.hypot(...n) || 1;
    return [n[0] / len, n[1] / len];
  });
  const at = (i, s, y, up = 0) => { const [nx, nz] = across[i], k = (s * thick) / 2; return [path[i][0] + nx * k, y, path[i][1] + nz * k, up ? 0 : s * nx, up, up ? 0 : s * nz]; };
  for (let i = 0; i < path.length - 1; i++) {
    for (const s of [-1, 1]) out.quad(at(i, s, y0), at(i + 1, s, y0), at(i + 1, s, y1), at(i, s, y1));
    for (const [y, up] of [[y0, -1], [y1, 1]]) out.quad(at(i, -1, y, up), at(i + 1, -1, y, up), at(i + 1, 1, y, up), at(i, 1, y, up));
  }
  return out.done();
}

// A leaf, from its stalk out: [x, y, z], how long and wide, which way it points, how steeply it rises and how
// far it droops (degrees). Both sides are drawn, a hair apart.
function leaf({ leaf: [x, y, z], len, wide, turn, rise, droop }) {
  const out = collector(), n = 7, spine = [];
  let px = 0, py = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, ang = ((rise - droop * t) * Math.PI) / 180;
    spine.push([px, py, (wide / 2) * Math.sin(Math.PI * Math.pow(t, 0.75)) ** 0.8, ang]);
    px += (Math.cos(ang) * len) / n;
    py += (Math.sin(ang) * len) / n;
  }
  const T = (turn * Math.PI) / 180, cos = Math.cos(T), sin = Math.sin(T);
  for (const s of [1, -1]) {
    const pt = ([u, v, w, ang], e) => { // the edges sit a little higher than the middle
      const up = v + Math.abs(e) * w * 0.25 + s * 0.04, nu = -Math.sin(ang), nv = Math.cos(ang), tip = -e * 0.35;
      return [x + u * cos - e * w * sin, y + up, z + u * sin + e * w * cos, s * (nu * cos - tip * sin), s * nv, s * (nu * sin + tip * cos)];
    };
    for (let i = 0; i < n; i++) for (const e of [-1, 1]) out.quad(pt(spine[i], 0), pt(spine[i + 1], 0), pt(spine[i + 1], e), pt(spine[i], e));
  }
  return out.done();
}

// Lay a texture on in metres, from whichever way each triangle faces. The grain runs along the part's
// longest side, or side to side if along is 'x'.
function metreUVs(geo, along) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2), size = [0, 1, 2].map(a => {
    let lo = Infinity, hi = -Infinity;
    for (let i = a; i < p.array.length; i += 3) { lo = Math.min(lo, p.array[i]); hi = Math.max(hi, p.array[i]); }
    return hi - lo;
  });
  const main = along === 'x' ? 0 : size.indexOf(Math.max(...size)), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    const n = b.cross(c).toArray().map(Math.abs), face = n.indexOf(Math.max(...n)), rest = [0, 1, 2].filter(v => v !== face);
    const [u, v] = rest[1] === main ? [rest[1], rest[0]] : rest;
    for (let k = i; k < i + 3; k++) { uv[k * 2] = p.array[k * 3 + u] * M; uv[k * 2 + 1] = p.array[k * 3 + v] * M; }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// The geometry for one part. wrap: a picture covers the top once (a patterned rug) or the face (a screen).
export function solid(p, wrap) {
  let geo;
  if (p.box && (wrap || !(p.r > 0))) {
    const [x0, x1, y0, y1, z0, z1] = p.box;
    geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed().translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  } else if (p.box) geo = roundedBox(p);
  else if (p.rings) geo = rings(p);
  else if (p.tube) geo = tube(p);
  else if (p.leaf) geo = leaf(p);
  else if (p.strip) geo = strip(p);
  else if (p.cyl) {
    const [x, z, r0, r1, y0, y1] = p.cyl; // r0 at the top
    geo = new THREE.CylinderGeometry(r0, r1, y1 - y0, wrap ? 64 : 32).toNonIndexed().translate(x, (y0 + y1) / 2, z);
  } else if (p.ball) {
    const [x, y, z, rx, ry = rx, rz = rx] = p.ball;
    geo = new THREE.SphereGeometry(1, 20, 14).toNonIndexed().scale(rx, ry, rz).translate(x, y, z);
  } else { // roofs: open surfaces
    geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p.tris.flat(), 3));
    geo.computeVertexNormals();
  }
  if (p.face) geo.rotateX(Math.PI / 2).translate(...p.face); // made lying down, then stood up to face the front
  if (p.lean) { // tipped back, [degrees, y, z] about a line from side to side
    const [deg, y, z] = p.lean;
    geo.translate(0, -y, -z).rotateX((-deg * Math.PI) / 180).translate(0, y, z);
  }
  if (p.spin) { // turned on the spot, [degrees, x, z] about an upright line
    const [deg, x, z] = p.spin;
    geo.translate(-x, 0, -z).rotateY((deg * Math.PI) / 180).translate(x, 0, z);
  }
  if (!wrap) metreUVs(geo, p.along);
  return geo.scale(M, M, M);
}
