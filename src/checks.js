// Layout checks for one floor: furniture in the way of a door swing, and walkways that are too
// tight. Pure: rooms in, issues out (each with what to draw on the plan). Units are cm.
import { itemCorners, itemExtent, linkWalls, pointInPolygon, resolveOpening, thicknessAt, wallInfo, wallQuads } from './geom.js';
import { BY_TYPE } from './furniture.js';
import { electricChecks } from './electrics.js';

export const WALKWAY = 60; // narrower than this is a squeeze

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function segmentsCross(a, b, c, d) {
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}
export function polygonsOverlap(p, q) {
  if (p.some(v => pointInPolygon(v, q)) || q.some(v => pointInPolygon(v, p))) return true;
  return p.some((a, i) => q.some((c, j) => segmentsCross(a, p[(i + 1) % p.length], c, q[(j + 1) % q.length])));
}

// The areas a door sweeps as it opens, on the side it opens into: one quarter circle from the hinge,
// two half-size ones for French doors, none for sliding, bi-fold and garage doors (in the frame / fold flat / overhead).
export function doorSwings(w, t, o, op) {
  if (op.style === 'sliding' || op.style === 'bifold' || op.style === 'garage') return [];
  const side = op.out ? -1 : 1, face = op.out ? t : 0;
  const at = u => [w.a[0] + w.d[0] * u - w.n[0] * face, w.a[1] + w.d[1] * u - w.n[1] * face];
  const into = [w.n[0] * side, w.n[1] * side], back = [-w.d[0], -w.d[1]];
  const quarter = (hinge, along, r) => [hinge, ...Array.from({ length: 9 }, (_, k) => {
    const a = (k / 8) * (Math.PI / 2);
    return [hinge[0] + (along[0] * Math.cos(a) + into[0] * Math.sin(a)) * r, hinge[1] + (along[1] * Math.cos(a) + into[1] * Math.sin(a)) * r];
  })];
  const W = (o.u1 - o.u0) * 0.97;
  if (op.style === 'french') return [quarter(at(o.u0), w.d, W / 2), quarter(at(o.u1), back, W / 2)];
  return [op.flip ? quarter(at(o.u1), back, W) : quarter(at(o.u0), w.d, W)];
}

// (not sockets and switches on the wall, or rugs and shower trays you walk on)
const solid = it => !BY_TYPE[it.type]?.roof && !BY_TYPE[it.type]?.wall && !['rug', 'tray'].includes(BY_TYPE[it.type]?.shape) && (it.elev || 0) < 190;
// furniture you have to walk round, not past or over
const bulky = it => solid(it) && !(it.elev > 30) && it.h >= 50 && Math.min(it.w, it.d) >= 40 && it.w * it.d >= 3500 && !BY_TYPE[it.type]?.ceiling;
const box = it => {
  const c = itemCorners(it), xs = c.map(p => p[0]), ys = c.map(p => p[1]);
  return { lo: [Math.min(...xs), Math.min(...ys)], hi: [Math.max(...xs), Math.max(...ys)] };
};

// Furniture that goes into a wall (on one floor), as a Set of item ids. Pieces flush against a wall
// only touch it, so each is shrunk by half a centimetre before testing.
export function itemsInWalls(rooms) {
  const links = linkWalls(rooms), quads = rooms.flatMap((r, ri) => wallQuads(r.points, links[ri].map(l => l.spans)).flat());
  const hits = new Set();
  for (const r of rooms) for (const it of r.items) {
    if (BY_TYPE[it.type]?.roof) continue;
    const body = itemCorners({ ...it, w: Math.max(0.1, it.w - 1), d: Math.max(0.1, it.d - 1) });
    if (quads.some(q => polygonsOverlap(body, q))) hits.add(it.id);
  }
  return hits;
}

// Each issue: { kind: 'wall' | 'door' | 'gap' | 'electric', text, roomId, itemId, shape or line (to draw) } and,
// for the list in the side panel, key (the same while it's the same problem, so it can be hidden), name,
// room, how, said (its label on the plan) and small (a gap nobody would mean to walk through).
const GAP = 25; // narrower than this is just space between things
const low = t => (/^[A-Z][A-Z0-9]/.test(t) ? t : t[0].toLowerCase() + t.slice(1)); // ("TV" stays as it is)
const measured = gap => ({ how: `${Math.round(gap)} cm`, said: `Only ${Math.round(gap)} cm`, small: gap < GAP });

// Where every door on a floor opens.
export const allSwings = (rooms, links) => rooms.flatMap((room, ri) => wallInfo(room.points).flatMap((w, i) => room.walls[i].openings.filter(op => op.type === 'door').flatMap(op => {
  const o = resolveOpening(op, w.len, room.height);
  return doorSwings(w, thicknessAt(links[ri][i], (o.u0 + o.u1) / 2), o, op);
})));

export function checkLayout(rooms) {
  const issues = [], links = linkWalls(rooms);
  const items = rooms.flatMap(room => room.items.map(it => ({ room, it })));

  const inWalls = itemsInWalls(rooms);
  for (const { room, it } of items) {
    if (inWalls.has(it.id)) issues.push({ kind: 'wall', text: `${it.name} goes into a wall`, roomId: room.id, itemId: it.id, shape: itemCorners(it),
      key: `wall:${it.id}`, name: it.name, room: room.name, how: 'In the wall', said: `${it.name} goes into the wall` });
  }

  // doors
  rooms.forEach((room, ri) => wallInfo(room.points).forEach((w, i) => {
    for (const op of room.walls[i].openings) {
      if (op.type !== 'door') continue;
      const o = resolveOpening(op, w.len, room.height);
      for (const swing of doorSwings(w, thicknessAt(links[ri][i], (o.u0 + o.u1) / 2), o, op)) for (const { room: r, it } of items) {
        if (solid(it) && polygonsOverlap(itemCorners(it), swing)) {
          issues.push({ kind: 'door', text: `${it.name} is in the way of a door in ${room.name}`, roomId: r.id, itemId: it.id, shape: swing,
            key: `door:${op.id}:${it.id}`, name: it.name, room: room.name, how: 'Blocks the door', said: `${it.name} blocks this door` });
        }
      }
    }
  }));

  // gaps between bulky furniture, side by side or end to end (square-on pieces only)
  const big = items.filter(({ it }) => bulky(it) && it.rot % 90 === 0).map(p => ({ ...p, b: box(p.it) }));
  big.forEach((A, i) => big.slice(i + 1).forEach(B => {
    if (A.room !== B.room) return;
    for (const k of [0, 1]) {
      const j = 1 - k, lo = Math.max(A.b.lo[j], B.b.lo[j]), hi = Math.min(A.b.hi[j], B.b.hi[j]);
      if (hi - lo < 30) continue; // need to face each other properly
      const [first, second] = A.b.lo[k] < B.b.lo[k] ? [A, B] : [B, A], gap = second.b.lo[k] - first.b.hi[k];
      if (gap > 5 && gap < WALKWAY) {
        const m = (lo + hi) / 2, p = k ? [m, first.b.hi[k]] : [first.b.hi[k], m], q = k ? [m, second.b.lo[k]] : [second.b.lo[k], m];
        issues.push({ kind: 'gap', text: `Only ${Math.round(gap)} cm between ${A.it.name} and ${B.it.name}`, roomId: A.room.id, itemId: A.it.id, line: [p, q],
          key: `gap:${[A.it.id, B.it.id].sort().join(':')}`, name: `${A.it.name} and ${low(B.it.name)}`, room: A.room.name, ...measured(gap) });
      }
    }
  }));

  // gaps between bulky furniture and the walls of its room
  for (const { room, it } of items) {
    if (!bulky(it) || !pointInPolygon([it.x, it.y], room.points)) continue;
    for (const [i, w] of wallInfo(room.points).entries()) {
      const rx = it.x - w.a[0], ry = it.y - w.a[1], u = rx * w.d[0] + ry * w.d[1], s = rx * w.n[0] + ry * w.n[1];
      if (u < 0 || u > w.len || s < 0) continue;
      const ext = itemExtent(it, w.n), gap = s - ext;
      if (gap > 5 && gap < WALKWAY) {
        const face = [it.x - w.n[0] * ext, it.y - w.n[1] * ext];
        issues.push({ kind: 'gap', text: `Only ${Math.round(gap)} cm between ${it.name} and the wall`, roomId: room.id, itemId: it.id, line: [face, [face[0] - w.n[0] * gap, face[1] - w.n[1] * gap]],
          key: `gap:${it.id}:wall${i}`, name: `${it.name} and the wall`, room: room.name, ...measured(gap) });
      }
    }
  }
  return [...issues, ...electricChecks(rooms)];
}
