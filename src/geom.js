// Plan geometry shared by the 2D plan and the 3D view. All units are cm.
// A room is a polygon of points; wall i runs from points[i] to points[i + 1].

export const WALL_T = 10; // wall thickness, drawn outward from the room outline

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const area = pts =>
  pts.reduce((s, [x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    return s + x * y2 - x2 * y;
  }, 0) / 2;

// Per-wall direction d and unit inward normal n (pointing into the room).
export function wallInfo(pts) {
  const sign = Math.sign(area(pts)) || 1;
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const len = dist(a, b) || 1e-6;
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { a, b, len, d, n: [-d[1] * sign, d[0] * sign] };
  });
}

// Outer corners of the wall ring: each edge offset outward by its own thickness, mitred.
// ends: thickness at the far end of each wall, if it's different from the start (a partly shared wall).
export function outerPoints(pts, ts = WALL_T, ends = ts) {
  const w = wallInfo(pts), T = (a, i) => (Array.isArray(a) ? a[i] : a);
  return pts.map((p, i) => { const j = (i - 1 + w.length) % w.length; return miter(p, w[j].n, w[i].n, T(ends, j), T(ts, i)); });
}

// Where the outside faces of two walls meet at corner p (normals n1, n2, thicknesses t1, t2), or null if
// they're in line (then there's no corner, just a step if the thicknesses differ).
function miter(p, n1, n2, t1, t2, orNull) {
  const det = n1[0] * n2[1] - n1[1] * n2[0];
  if (Math.abs(det) < 0.05) return orNull ? null : [p[0] - n2[0] * t2, p[1] - n2[1] * t2]; // (nearly) straight on
  // solve x·n1 = -t1, x·n2 = -t2, capped so very sharp corners don't spike out
  const x = [(-t1 * n2[1] + n1[1] * t2) / det, (-n1[0] * t2 + t1 * n2[0]) / det];
  const k = Math.min(1, (4 * Math.max(t1, t2)) / Math.hypot(...x));
  return [p[0] + x[0] * k, p[1] + x[1] * k];
}

// Each wall's footprint, as quads per stretch of thickness: inside face, then out to the outside face,
// mitred at the room's corners (square where walls run on in line, or where the thickness steps).
// spans[i]: [[u0, u1, thickness], ...] along wall i (see linkWalls), or one number per wall.
export function wallQuads(pts, spans) {
  const w = wallInfo(pts), n = pts.length;
  const S = i => (Array.isArray(spans[i]) ? spans[i] : [[0, w[i].len, spans[i]]]);
  return w.map((wi, i) => {
    const prev = w[(i - 1 + n) % n], next = w[(i + 1) % n], segs = S(i);
    const at = (u, t) => [wi.a[0] + wi.d[0] * u - wi.n[0] * t, wi.a[1] + wi.d[1] * u - wi.n[1] * t];
    return segs.map(([u0, u1, t], k) => {
      const start = (k === 0 && miter(wi.a, prev.n, wi.n, S((i - 1 + n) % n).at(-1)[2], t, true)) || at(u0, t);
      const end = (k === segs.length - 1 && miter(wi.b, wi.n, next.n, t, S((i + 1) % n)[0][2], true)) || at(u1, t);
      return [at(u0, 0), at(u1, 0), end, start];
    });
  });
}

// Thickness of a (linked) wall at distance u along it.
export const thicknessAt = (link, u) => (link.spans.find(([u0, u1]) => u >= u0 - 0.01 && u <= u1 + 0.01) || link.spans[0])[2];
export const roomOuter = room => outerPoints(room.points, room.walls.map(w => w.thickness));

export function centroid(pts) {
  const A = area(pts);
  if (Math.abs(A) < 1e-6) return pts[0];
  let cx = 0, cy = 0;
  pts.forEach(([x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length], f = x * y2 - x2 * y;
    cx += (x + x2) * f;
    cy += (y + y2) * f;
  });
  return [cx / (6 * A), cy / (6 * A)];
}

// A point inside the room: the centroid, unless that falls outside (thin L-shapes etc.), in which case
// the middle of the widest horizontal stretch across the room.
export function interiorPoint(pts) {
  const c = centroid(pts);
  if (pointInPolygon(c, pts)) return c;
  const ys = [...new Set(pts.map(p => p[1]))].sort((a, b) => a - b);
  let best = c, widest = 0;
  for (let k = 0; k < ys.length - 1; k++) {
    const y = (ys[k] + ys[k + 1]) / 2, xs = [];
    pts.forEach(([x1, y1], i) => {
      const [x2, y2] = pts[(i + 1) % pts.length];
      if (y1 > y !== y2 > y) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
    });
    xs.sort((a, b) => a - b);
    for (let j = 0; j + 1 < xs.length; j += 2) {
      if (xs[j + 1] - xs[j] > widest) { widest = xs[j + 1] - xs[j]; best = [(xs[j] + xs[j + 1]) / 2, y]; }
    }
  }
  return best;
}

export function pointInPolygon([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Opening rectangle in wall coordinates: u along the wall, v up from the floor.
export function resolveOpening(o, len, h) {
  const u0 = clamp(o.offset, 0, Math.max(0, len - o.width));
  const v0 = o.type === 'door' ? 0 : clamp(o.sill, 0, h);
  return { u0, u1: Math.min(len, u0 + o.width), v0, v1: Math.min(h, v0 + o.height) };
}

// A bay window's outline in plan: it juts out from the wall's outside face (t thick) across the
// opening [u0, u1], d deep, with 45° sides if angled. The wall below the sill stays straight.
export function bayOutline(w, t, { u0, u1 }, op) {
  const d = op.bayDepth ?? 45, c = op.bay === 'angled' ? Math.max(0, Math.min(d, (u1 - u0) / 2 - 10)) : 0;
  const at = (u, s) => [w.a[0] + w.d[0] * u - w.n[0] * s, w.a[1] + w.d[1] * u - w.n[1] * s];
  return [at(u0, t), at(u0 + c, t + d), at(u1 - c, t + d), at(u1, t)];
}

// Split a wall face into solid rectangles around its openings. `splits` are extra
// heights to cut at (e.g. the dado line) so each cell has a single paint colour.
// ucuts: extra places along the wall to cut at (e.g. where its thickness changes).
export function wallCells(len, h, openings, splits = [], ucuts = []) {
  const ops = openings.map(o => resolveOpening(o, len, h));
  const uniq = a => [...new Set(a)].sort((x, y) => x - y);
  const us = uniq([0, len, ...ops.flatMap(o => [o.u0, o.u1]), ...ucuts.filter(u => u > 0 && u < len)]);
  const vs = uniq([0, h, ...ops.flatMap(o => [o.v0, o.v1]), ...splits.filter(s => s > 0 && s < h)]);
  const cells = [];
  for (let j = 0; j < vs.length - 1; j++) {
    let run = null;
    for (let i = 0; i < us.length - 1; i++) {
      const cu = (us[i] + us[i + 1]) / 2, cv = (vs[j] + vs[j + 1]) / 2;
      const hole = ops.some(o => cu > o.u0 && cu < o.u1 && cv > o.v0 && cv < o.v1);
      if (hole) run = null;
      else if (run) run.u1 = us[i + 1];
      else cells.push((run = { u0: us[i], u1: us[i + 1], v0: vs[j], v1: vs[j + 1] }));
    }
  }
  return cells;
}

// Parts of [0, len] not blocked by openings that overlap the band [v0, v1].
export function railSegments(len, h, openings, v0, v1) {
  const blocks = openings.map(o => resolveOpening(o, len, h))
    .filter(o => o.v0 < v1 && o.v1 > v0)
    .sort((a, b) => a.u0 - b.u0);
  const segs = [];
  let u = 0;
  for (const o of blocks) {
    if (o.u0 > u) segs.push([u, o.u0]);
    u = Math.max(u, o.u1);
  }
  if (u < len) segs.push([u, len]);
  return segs;
}

// The rail along a wall's dado line (or picture rail, higher up): how tall it is and how far it sticks out.
export const RAIL_H = 7, RAIL_D = 2;
// Where a room's walls have one: per wall, its stretches between the doors and windows and its height, or null.
// links: the room's walls from linkWalls, for openings placed from the other side.
export const wallRails = (room, links) => wallInfo(room.points).map((w, i) => {
  const { dado } = room.walls[i];
  if (!dado?.on || dado.noRail) return null;
  const v0 = dado.height - RAIL_H / 2, v1 = dado.height + RAIL_H / 2;
  return { v0, v1, segs: railSegments(w.len, room.height, links[i].openings, v0, v1) };
});
// How far a rail on wall w holds this piece off it: its depth if they'd overlap, or 0.
export function railGap(it, w, rail) {
  const lo = it.elev || 0;
  if (!rail || lo >= rail.v1 || lo + it.h <= rail.v0) return 0;
  const u = (it.x - w.a[0]) * w.d[0] + (it.y - w.a[1]) * w.d[1], ext = itemExtent(it, w.d) - 0.1; // (just touching the end is fine)
  return rail.segs.some(([u0, u1]) => u + ext > u0 && u - ext < u1) ? RAIL_D : 0;
}

// Furniture footprint. rot is in degrees, clockwise on the plan; local +y is the item's front.
export function itemAxes(it) {
  const r = (it.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return { ax: [c, s], ay: [-s, c] };
}
export function itemCorners(it) {
  const { ax, ay } = itemAxes(it);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [
    it.x + (ax[0] * i * it.w + ay[0] * j * it.d) / 2,
    it.y + (ax[1] * i * it.w + ay[1] * j * it.d) / 2,
  ]);
}
export function inItem(p, it) {
  const { ax, ay } = itemAxes(it), dx = p[0] - it.x, dy = p[1] - it.y;
  return Math.abs(dx * ax[0] + dy * ax[1]) <= it.w / 2 && Math.abs(dx * ay[0] + dy * ay[1]) <= it.d / 2;
}
// Half the item's extent along direction n.
export function itemExtent(it, n) {
  const { ax, ay } = itemAxes(it);
  return Math.abs((it.w / 2) * (ax[0] * n[0] + ax[1] * n[1])) + Math.abs((it.d / 2) * (ay[0] * n[0] + ay[1] * n[1]));
}

const MAX_T = 60; // thickest wall we treat as shared between two rooms

// Walls that back onto another room's wall across a gap are two faces of one physical wall.
// Per room, per wall: its thickness along its length as spans [[u0, u1, t], ...] (the gap where it's
// shared, its own thickness elsewhere), and the openings to cut, including ones placed from the
// other side (marked foreign, with src pointing at the owner).
// ponytail: checks every wall pair, fine for a house; index by direction if plans get huge.
export function linkWalls(rooms) {
  const info = rooms.map(r => wallInfo(r.points));
  const out = rooms.map(r => r.walls.map(w => ({ own: w.thickness, shared: [], openings: w.openings, partners: [] })));
  rooms.forEach((A, ai) => info[ai].forEach((wa, i) => {
    rooms.forEach((B, bi) => {
      if (bi === ai) return;
      info[bi].forEach((wb, j) => {
        if (wa.d[0] * wb.d[0] + wa.d[1] * wb.d[1] > -0.999 || wa.n[0] * wb.n[0] + wa.n[1] * wb.n[1] > -0.999) return;
        const rx = wb.a[0] - wa.a[0], ry = wb.a[1] - wa.a[1];
        const gap = -(rx * wa.n[0] + ry * wa.n[1]);
        if (gap < 0.5 || gap > MAX_T) return;
        const c = rx * wa.d[0] + ry * wa.d[1]; // B's wall start, in A's wall coordinates (B runs backwards)
        const lo = Math.max(0, c - wb.len), hi = Math.min(wa.len, c);
        if (hi - lo < 1) return;
        const link = out[ai][i];
        link.partners.push({ room: B, wall: j, gap });
        link.shared.push([lo, hi, Math.min(link.own, gap)]);
        for (const op of B.walls[j].openings) {
          const r = resolveOpening(op, wb.len, B.height), u0 = c - r.u1;
          if (u0 + (r.u1 - r.u0) <= lo || u0 >= hi) continue;
          link.openings = [...link.openings, {
            ...op, offset: u0, width: r.u1 - r.u0, sill: r.v0, height: r.v1 - r.v0,
            foreign: true, src: { room: B, wall: j, op },
          }];
        }
      });
    });
  }));
  // thickness spans: cut the wall wherever a shared stretch starts or ends
  out.forEach((walls, ri) => walls.forEach((link, i) => {
    const len = info[ri][i].len, cuts = [...new Set([0, len, ...link.shared.flatMap(([lo, hi]) => [lo, hi])])].sort((a, b) => a - b);
    link.spans = [];
    for (let k = 0; k < cuts.length - 1; k++) {
      const mid = (cuts[k] + cuts[k + 1]) / 2, t = Math.min(link.own, ...link.shared.filter(([lo, hi]) => mid > lo && mid < hi).map(s => s[2]));
      const last = link.spans.at(-1);
      if (last && last[2] === t) last[1] = cuts[k + 1];
      else link.spans.push([cuts[k], cuts[k + 1], t]);
    }
  }));
  return out;
}

// The sun's own time (12 = when it's highest) for a time by the clock, in hours. summer: hours the clock
// is put forward that month. The rest is the equation of time: the sun runs up to 16 minutes fast or slow
// over the year. ponytail: no longitude, so up to 25 minutes out in the far west of the UK.
export function solarTime(month, clock, summer = 0) {
  const b = (2 * Math.PI * (MID_MONTH[month - 1] - 81)) / 364;
  return clock - summer + (9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)) / 60;
}
// Hours this computer's clock is put forward in the middle of a month (UK: 1 from April to October).
export function summerTime(month, year = new Date().getFullYear()) {
  const offset = m => new Date(year, m - 1, 15).getTimezoneOffset();
  return (Math.max(offset(1), offset(7)) - offset(month)) / 60;
}
const MID_MONTH = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349]; // day of the year

// Where the sun is: altitude above the horizon and azimuth clockwise from north (radians), for a
// latitude, month (1-12, taken as the 15th) and solar time in hours. Good to a degree or two.
export function sunPosition(lat, month, hour) {
  const day = MID_MONTH[month - 1];
  const rad = Math.PI / 180, phi = lat * rad, H = (hour - 12) * 15 * rad;
  const dec = 23.44 * rad * Math.sin((2 * Math.PI * (284 + day)) / 365);
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;
  return { alt, az: az % (2 * Math.PI) };
}

// When the sun rises and sets by the clock in the middle of a month, { rise, set } in hours. Where it never
// does one or the other, the day is 24 or 0 hours long, about midday.
export function sunTimes(lat, month, summer = 0) {
  const noon = 12 - solarTime(month, 0, summer), dec = (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI * (284 + MID_MONTH[month - 1])) / 365);
  const half = Math.acos(Math.min(1, Math.max(-1, -Math.tan((lat * Math.PI) / 180) * Math.tan(dec)))) * 12 / Math.PI;
  return { rise: noon - half, set: noon + half };
}

// Text cut to fit max wide, ending in "…"; '' if there's no room for even a few letters. measure(text) -> width
export function shorten(text, max, measure) {
  if (measure(text) <= max) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) { // the most letters that fit
    const n = Math.ceil((lo + hi) / 2);
    measure(text.slice(0, n).trimEnd() + '…') <= max ? (lo = n) : (hi = n - 1);
  }
  return lo < 3 ? '' : text.slice(0, lo).trimEnd() + '…';
}

// Where to write something w x h inside a polygon, clear of obstacles (polygons): the free place nearest
// its middle, at least `margin` from the walls if it can be. Null if there's no room for it anywhere.
export function labelSpot(points, w, h, obstacles, margin = 0) {
  const c = interiorPoint(points), xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const boxes = obstacles.map(o => ({ o, x0: Math.min(...o.map(p => p[0])), x1: Math.max(...o.map(p => p[0])), y0: Math.min(...o.map(p => p[1])), y1: Math.max(...o.map(p => p[1])) }));
  const rect = (x, y, m) => [[x - w / 2 - m, y - h / 2 - m], [x + w / 2 + m, y - h / 2 - m], [x + w / 2 + m, y + h / 2 + m], [x - w / 2 - m, y + h / 2 + m]];
  const spots = [c], N = 14;
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) spots.push([x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * j) / N]);
  spots.sort((a, b) => dist(a, c) - dist(b, c));
  for (const m of margin ? [margin, 0] : [0]) for (const [x, y] of spots) {
    if (overlapping(rect(x, y, m), points, true)) continue;
    const r = rect(x, y, 0);
    if (!boxes.some(b => b.x0 < x + w / 2 && b.x1 > x - w / 2 && b.y0 < y + h / 2 && b.y1 > y - h / 2 && overlapping(r, b.o))) return [x, y];
  }
  return null;
}
// Do two polygons overlap? within: does a stick out of b at all?
function overlapping(a, b, within) {
  const side = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const cross = a.some((p, i) => b.some((r, j) => {
    const q = a[(i + 1) % a.length], s = b[(j + 1) % b.length];
    return side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0;
  }));
  return within ? cross || !a.every(p => pointInPolygon(p, b)) : cross || a.some(p => pointInPolygon(p, b)) || b.some(p => pointInPolygon(p, a));
}
