import { area, bayOutline, clamp, interiorPoint, dist, inItem, itemAxes, itemCorners, itemExtent, labelSpot, linkWalls, pointInPolygon, railGap, resolveOpening, roomOuter, shorten, thicknessAt, wallInfo, wallQuads, wallRails } from './geom.js';
import { stand } from './stacking.js';
import { BY_TYPE, ELECTRICS, bifoldPanels } from './furniture.js';
import { deep, drawSymbol, paler } from './symbols.js';
import { RUG_COLOUR2, rugCanvas } from './textures.js';
import { allSwings, checkLayout, itemsInWalls } from './checks.js';
import { SOCKET_CLEAR, ZONE2, wetAreas } from './electrics.js';
import { getModel } from './models.js';

// What the plan's drawn with, light and dark (see use()). Anything printed or saved is always light.
const LIGHT = {
  ACCENT: '#1b5bd0', ON_ACCENT: '#ffffff', INK: '#34383c', WALL: '#34383c', TEXT: '#1d2023', MUTED: '#5a6167', PAPER: '#f2f3f4', RED: '#d92d20', DEEP_RED: '#b3261e',
  GAP: '#ffffff', GLASS: '#e6eef3', PATCH: '#ffffffd9', SIZE: '#4a5157', ROOF: '#8a6a5c', EDGE: '#5d646a', SOFT: '#7b838a', FAINT: '#b4babf', BELOW: '#a9b0b6',
  GRID: ['#e8eaec', '#d8dbde'], NOTE: '#fff7d6', NOTE_EDGE: '#a16207', ZONE: '#1d4ed8', ORANGE: '#c2410c', DIAL: '#ffffff', DIAL_EDGE: '#c3c8cc', DIAL_TAIL: '#9aa1a7',
};
const DARK = {
  ACCENT: '#82aeff', ON_ACCENT: '#10203a', INK: '#a9b0b7', WALL: '#5c636a', TEXT: '#e9ebed', MUTED: '#a4abb2', PAPER: '#16181a', RED: '#ff6b5e', DEEP_RED: '#ff8f85',
  GAP: '#2b2e31', GLASS: '#2c3b46', PATCH: '#16181ad9', SIZE: '#c6cbd0', ROOF: '#c49a87', EDGE: '#a3abb2', SOFT: '#8d959c', FAINT: '#5b6268', BELOW: '#5b6268',
  GRID: ['#1f2225', '#2d3135'], NOTE: '#463c1c', NOTE_EDGE: '#d9a93a', ZONE: '#9dbdff', ORANGE: '#ff9a62', DIAL: '#272a2e', DIAL_EDGE: '#474d53', DIAL_TAIL: '#6d747b',
};
let ACCENT, ON_ACCENT, INK, WALL, TEXT, MUTED, PAPER, RED, DEEP_RED, GAP, GLASS, PATCH, SIZE, ROOF, EDGE, SOFT, FAINT, BELOW, GRID, NOTE, NOTE_EDGE, ZONE, ORANGE, DIAL, DIAL_EDGE, DIAL_TAIL, night;
function use(dark) {
  night = dark;
  ({ ACCENT, ON_ACCENT, INK, WALL, TEXT, MUTED, PAPER, RED, DEEP_RED, GAP, GLASS, PATCH, SIZE, ROOF, EDGE, SOFT, FAINT, BELOW, GRID, NOTE, NOTE_EDGE, ZONE, ORANGE, DIAL, DIAL_EDGE, DIAL_TAIL } = dark ? DARK : LIGHT);
}
use(false);
// What to do next with each tool, shown over the plan
const HINTS = {
  draw: 'Click each corner of the room. To set a length exactly, type it and press Enter.',
  drawing: 'Type a length and press Enter (300<30 adds an angle). Click the first corner to finish, Backspace to undo one, Esc to stop.',
  rect: 'Click one corner of the room, then the opposite one.',
  recting: 'Click the opposite corner, or type the size, like 400x350, and press Enter.',
  door: 'Click a wall to add a door.',
  window: 'Click a wall to add a window.',
  measure: 'Click two points to measure between them. Esc clears.',
  note: 'Click where the note goes, or drag from the thing it’s about to add an arrow.',
  scale: 'Click both ends of a wall you know the length of, on the picture.',
  traceMove: 'Drag the picture to move it. Press Esc when it’s in place.',
};
const TOUCH_HINTS = {
  draw: 'Tap a corner of the room, or slide to the exact spot and lift.',
  drawing: 'Tap the next corner. To close the room, tap the first one or press Finish.',
  rect: 'Drag from one corner of the room to the opposite one.',
  recting: 'Tap the opposite corner.',
  door: 'Tap a wall to add a door.',
  window: 'Tap a wall to add a window.',
  measure: 'Drag from one point to another to measure between them.',
  note: 'Tap where the note goes, or drag from the thing it’s about to add an arrow.',
  scale: 'Drag along a wall you know the length of, on the picture.',
  traceMove: 'Drag the picture to move it. Press Done when it’s in place.',
};

const round1 = v => Math.round(v * 10) / 10;
const roundTo = (v, s) => Math.round(v / s) * s;
const add = (p, d, k = 1) => [p[0] + d[0] * k, p[1] + d[1] * k];
const norm360 = a => ((a % 360) + 360) % 360;
const deg = r => (r * 180) / Math.PI;
const isRug = it => BY_TYPE[it.type]?.shape === 'rug' && !it.elev;
const isRoof = it => BY_TYPE[it.type]?.roof;
// What Lock walls stops being dragged
const FIXED = new Set(['room', 'wall', 'vertex', 'opening']);

export function createPlan(canvas, app) {
  let ctx = canvas.getContext('2d'); // swapped for an offscreen one while exporting
  const status = document.getElementById('status'), coords = document.getElementById('coords');
  let view = { x: -150, y: -150, s: 1 }; // world cm at the top-left, pixels per cm
  let bare = false; // drawing just the walls and their measurements, to print and write on
  let size = null, mouse = [0, 0], cursor = null, drag = null, draft = [], rectStart = null, typed = '', guide = null, shift = false, measure = null;

  const toScreen = ([x, y]) => [(x - view.x) * view.s, (y - view.y) * view.s];
  const toWorld = e => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / view.s + view.x, (e.clientY - r.top) / view.s + view.y];
  };
  let ghost = null; // the piece being placed from the Furnish tab, where the pointer would put it
  let reach = null; // snapping distance in cm while dragging in the 3D view, where the plan's zoom doesn't count
  // (a phone shows a whole home at once, where 9 pixels could be half a metre)
  const tol = () => reach ?? (app.touch ? Math.min(9 / view.s, 15) : 9 / view.s);
  const near = () => (app.touch ? 20 : 9) / view.s; // how close counts as on a handle or a corner: fingers need more
  // Snapping (grid, walls, corners, other furniture, 45° steps) follows the Snap switch; holding
  // Shift while dragging does the opposite for that move.
  const snapping = () => app.snapOn !== shift;
  const snapGrid = p => [roundTo(p[0], app.snap), roundTo(p[1], app.snap)];
  const selRoom = () => app.state.rooms.find(r => r.id === app.sel?.roomId);
  const selItem = () => selRoom()?.items.find(i => i.id === app.sel.itemId);
  const notes = () => app.state.levels.find(l => l.id === app.level)?.notes || [];
  // furniture in hit/draw order: rugs underneath
  // (roofs only while the Roof option is on, so they don't clutter the plan)
  // and higher things over lower ones, e.g. a lamp on a side table
  const itemsOf = r => [...r.items.filter(isRug), ...r.items.filter(i => !isRug(i) && (app.showRoof || !isRoof(i))).sort((a, b) => (a.elev || 0) - (b.elev || 0))];

  // Nearest room corner (inside or outside face) within snapping distance.
  function snapVertex(p, skip, withItems) {
    let best = null, bd = tol();
    for (const r of [...app.levelRooms(), ...app.roomsBelow()]) { // corners downstairs too, to line walls up
      if (r === skip) continue;
      const pts = [...r.points, ...roomOuter(r), ...(withItems ? r.items.flatMap(itemCorners) : [])];
      for (const q of pts) {
        const d = dist(p, q);
        if (d < bd) { bd = d; best = q.map(round1); }
      }
    }
    return best;
  }

  // Nearest point on any wall face (inside or outside) within snapping distance.
  function snapEdge(p, skip, outerOnly) {
    let best = null, bd = tol();
    for (const r of app.levelRooms()) {
      if (r === skip) continue;
      for (const [i, w] of wallInfo(r.points).entries()) {
        for (const off of outerOnly ? [r.walls[i].thickness] : [0, r.walls[i].thickness]) {
          const a = add(w.a, w.n, -off);
          const u = clamp((p[0] - a[0]) * w.d[0] + (p[1] - a[1]) * w.d[1], 0, w.len);
          const q = add(a, w.d, u), d = dist(p, q);
          if (d < bd) { bd = d; best = q.map(round1); }
        }
      }
    }
    return best;
  }

  function hitTest(p) {
    const t = (app.touch ? 13 : 9) / view.s, room = selRoom(), it = selItem();
    if (it && dist(p, rotateHandle(it)) < near()) return { kind: 'rotate', room, it };
    const [sx, sy] = toScreen(p);
    for (const note of [...notes()].reverse()) {
      if (note.to && app.sel?.noteId === note.id && dist(p, note.to) < near()) return { kind: 'noteTip', note };
      const b = noteBox(note);
      if (sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1) return { kind: 'note', note };
    }
    if (room && !it) for (const [i, q] of room.points.entries()) if (dist(p, q) < near()) return { kind: 'vertex', room, i };
    const level = app.levelRooms(), rooms = [...level].reverse();
    // a roof covers everything under it, so it's only picked up by its edge
    // (and something tiny, like a socket, by its symbol)
    const hitItem = i => isRoof(i) ? inItem(p, { ...i, w: i.w + 2 * t, d: i.d + 2 * t }) && !inItem(p, { ...i, w: i.w - 2 * t, d: i.d - 2 * t })
      : inItem(p, i) || (Math.max(i.w, i.d) * view.s < 18 && dist(p, symbolAt(i)) < t);
    for (const r of rooms) for (const i of itemsOf(r).reverse()) if (hitItem(i)) return { kind: 'item', room: r, it: i };
    // a shared wall is under the pointer twice; take the side whose face is nearest
    const links = linkWalls(level);
    let best = null, bestOut = Infinity;
    for (const r of rooms) {
      const link = links[level.indexOf(r)];
      for (const [i, w] of wallInfo(r.points).entries()) {
        const rx = p[0] - w.a[0], ry = p[1] - w.a[1];
        const u = rx * w.d[0] + ry * w.d[1], out = -(rx * w.n[0] + ry * w.n[1]);
        if (u < 0 || u > w.len || out < -t || out > thicknessAt(link[i], u) + t || Math.abs(out) >= bestOut) continue;
        bestOut = Math.abs(out);
        best = { kind: 'wall', room: r, i, u, w };
        for (const op of link[i].openings) {
          const o = resolveOpening(op, w.len, r.height);
          if (u < o.u0 || u > o.u1) continue;
          if (!op.foreign) { best = { kind: 'opening', room: r, i, op, u, w }; break; }
          // placed from the other side: hand back the owner's opening, in its wall's coordinates
          const { room, wall, op: own } = op.src, wo = wallInfo(room.points)[wall];
          best = { kind: 'opening', room, i: wall, op: own, u: (p[0] - wo.a[0]) * wo.d[0] + (p[1] - wo.a[1]) * wo.d[1], w: wo };
          break;
        }
      }
    }
    if (best) return best;
    for (const r of rooms) if (pointInPolygon(p, r.points)) return { kind: 'room', room: r };
    return null;
  }

  const rotateHandle = it => add([it.x, it.y], itemAxes(it).ay, it.d / 2 + 22 / view.s);

  // How far the item's face is from wall w's face at rotation rot (negative: poking into the wall), or from
  // the face of its rail if that's in the way (sockets and wall lights go on the wall itself),
  // or null if the item isn't alongside that wall on the room's side.
  function wallGap(it, c, w, rot) {
    const rx = c[0] - w.a[0], ry = c[1] - w.a[1], u = rx * w.d[0] + ry * w.d[1], s = rx * w.n[0] + ry * w.n[1];
    if (u < 0 || u > w.len || s < 0) return null;
    const at = { ...it, x: c[0], y: c[1], rot };
    return s - itemExtent(at, w.n) - (BY_TYPE[it.type]?.wall ? 0 : railGap(at, w, w.rail));
  }
  const levelWalls = () => {
    const rooms = app.levelRooms(), links = linkWalls(rooms);
    return rooms.flatMap((r, ri) => { const rails = wallRails(r, links[ri]); return wallInfo(r.points).map((w, i) => ({ ...w, rail: rails[i] })); });
  };

  // Is the item turned at an angle to this wall (not square to it)? Angled pieces are left where
  // they're put, and get a warning if they go into the wall, rather than being moved or turned.
  const angledTo = (it, w, rot = it.rot) => {
    const rel = norm360(rot - deg(Math.atan2(-w.n[0], w.n[1]))) % 90;
    return Math.min(rel, 90 - rel) > 1;
  };

  // Square to a wall: push the item back out of it if it overlaps (and flush if it's nearly touching,
  // so corners fit).
  function pushOut(it, c, skip) {
    const t = tol() * 1.5;
    for (const w of levelWalls()) {
      const g = w === skip || angledTo(it, w) ? null : wallGap(it, c, w, it.rot);
      if (g != null && g < t) c = add(c, w.n, -g);
    }
    return c.map(round1);
  }

  // Line an item up with nearby furniture: edges and centres, or butted against a side it sits next to.
  // Only for items square to the plan; leaves guide lines to draw while dragging.
  let guides = [];
  const bounds = it => {
    const c = itemCorners(it), xs = c.map(p => p[0]), ys = c.map(p => p[1]);
    return { lo: [Math.min(...xs), Math.min(...ys)], hi: [Math.max(...xs), Math.max(...ys)] };
  };
  function alignToItems(it, c) {
    guides = [];
    if (it.rot % 90) return c;
    const t = tol(), me = bounds({ ...it, x: c[0], y: c[1] });
    const others = app.levelRooms().flatMap(r => r.items).filter(o => o !== it && o.rot % 90 === 0 && !isRoof(o) && !isRug(o) && !app.picked?.has(o.id));
    for (const k of [0, 1]) {
      let best = null;
      for (const o of others) {
        const b = bounds(o), j = 1 - k, mid = v => (v.lo[k] + v.hi[k]) / 2;
        const cands = [[b.lo[k] - me.lo[k], b.lo[k]], [b.hi[k] - me.hi[k], b.hi[k]], [mid(b) - mid(me), mid(b)]];
        if (me.lo[j] < b.hi[j] && me.hi[j] > b.lo[j]) cands.push([b.lo[k] - me.hi[k], b.lo[k]], [b.hi[k] - me.lo[k], b.hi[k]]); // side by side: butt up
        for (const [d, at] of cands) if (Math.abs(d) < t && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at };
      }
      if (best) { c[k] += best.d; guides.push({ k, at: best.at }); }
    }
    return c;
  }

  // Dropped half through a wall from outside every room (e.g. into the notch of an L): bring it back in.
  function bringIn(it, c) {
    if (app.levelRooms().some(r => pointInPolygon(c, r.points))) return c;
    let best = null;
    for (const w of levelWalls()) {
      const rx = c[0] - w.a[0], ry = c[1] - w.a[1], u = rx * w.d[0] + ry * w.d[1], s = rx * w.n[0] + ry * w.n[1];
      const ext = itemExtent(it, w.n);
      if (u >= 0 && u <= w.len && s < 0 && -s < ext && (!best || s > best.s)) best = { w, s, ext };
    }
    return best ? add(c, best.w.n, best.ext - best.s) : c;
  }

  // Where an item ends up: inside a room, backed onto any wall it's near, never through one.
  const settle = (it, c) => snapToWalls(it, bringIn(it, c));

  // Near a wall it's square to, turn the item's back to it (or keep it as it was, if that's what fits)
  // and push it flush. Pieces at an angle to the wall are left alone.
  function snapToWalls(it, c) {
    const t = tol() * 1.5;
    for (const w of levelWalls()) {
      if (angledTo(it, w)) continue;
      const back = deg(Math.atan2(-w.n[0], w.n[1])); // rotation with the back against this wall
      const kept = norm360(back + Math.round(norm360(it.rot - back) / 90) * 90);
      const rot = [norm360(back), kept].find(r => Math.abs(wallGap(it, c, w, r) ?? Infinity) < t);
      if (rot == null) continue;
      it.rot = rot;
      c = add(c, w.n, -wallGap(it, c, w, rot));
      return pushOut(it, c, w);
    }
    return pushOut(it, c);
  }

  // Move one piece to c, snapping: to other furniture first; walls then win, so a piece against a wall
  // stays flush.
  function moveItem(it, c) {
    if (snapping()) c = snapGrid(c);
    else { c = c.map(round1); guides = []; }
    if (snapping() && !isRoof(it)) c = settle(it, alignToItems(it, c));
    [it.x, it.y] = c;
  }
  // The same, standing it on what it's over. If that changes its height it may meet a rail, or clear one.
  function moveAndStand(it, c) {
    moveItem(it, c);
    if (stand(it, app.levelRooms())) moveItem(it, c);
  }
  // The piece chosen in the Furnish tab, as it'd be if placed at p: flush to walls it's near, or on the
  // nearest wall if that's where it goes (sockets and switches). room: null if it's outside every room.
  function placedAt(p) {
    const def = app.placing, rooms = app.levelRooms();
    const it = { type: def.type, x: p[0], y: p[1], w: def.w, d: def.d, h: def.h, rot: 0, elev: def.elev || 0, colour: def.colour };
    let room = rooms.find(r => pointInPolygon(p, r.points));
    if (def.wall && room) {
      let best = null;
      for (const w of wallInfo(room.points)) {
        const rx = p[0] - w.a[0], ry = p[1] - w.a[1], half = Math.min(it.w / 2, w.len / 2);
        const u = clamp(rx * w.d[0] + ry * w.d[1], half, w.len - half), q = add(w.a, w.d, u), away = dist(p, q);
        if (!best || away < best.away) best = { w, q, away };
      }
      [it.x, it.y] = add(best.q, best.w.n, it.d / 2).map(round1);
      it.rot = norm360(Math.round(deg(Math.atan2(-best.w.n[0], best.w.n[1]))));
    } else if (!def.wall) {
      if (def.ceiling && room) it.elev = room.height - it.h;
      moveAndStand(it, p);
      room = rooms.find(r => pointInPolygon([it.x, it.y], r.points));
    }
    return { it, room: room || null };
  }
  // Move several pieces together. g: { items: [{ it }], orig: [[x, y]] }
  function moveGroup(g, dx, dy) {
    [dx, dy] = [dx, dy].map(v => (snapping() ? roundTo(v, app.snap) : round1(v)));
    g.items.forEach(({ it }, k) => { it.x = g.orig[k][0] + dx; it.y = g.orig[k][1] + dy; });
  }
  // Anything dropped into another room belongs there now.
  function rehome(list) {
    for (const { room, it } of list) {
      const to = app.levelRooms().find(r => r !== room && pointInPolygon([it.x, it.y], r.points));
      if (!to || room.level !== to.level) continue;
      room.items.splice(room.items.indexOf(it), 1);
      to.items.push(it);
      if (app.sel?.itemId === it.id) app.sel = { roomId: to.id, itemId: it.id };
    }
  }
  // Dragging the selection somewhere else (the 3D view), with the same snapping as here. id: the piece
  // it's held by. to: how far it's come in cm; end: it's been let go.
  app.moving = id => {
    const items = app.picked ? app.pickedItems() : app.state.rooms.flatMap(room => room.items.filter(it => it.id === id).map(it => ({ room, it })));
    const g = { items, orig: items.map(({ it }) => [it.x, it.y]) };
    return {
      to(dx, dy, shiftKey) {
        shift = shiftKey;
        reach = 10;
        if (items.length > 1) moveGroup(g, dx, dy);
        else moveAndStand(items[0].it, add(g.orig[0], [dx, dy]));
        reach = null;
        app.refresh();
      },
      end() {
        guides = [];
        shift = false;
        rehome(items);
        app.commit();
      },
    };
  };

  // Where the next corner goes while drawing: close / corner snap / 45° steps / grid length.
  function draftPoint(raw) {
    guide = null;
    if (draft.length >= 3 && dist(raw, draft[0]) < near()) return [...draft[0]]; // closing always snaps
    if (!snapping()) return raw.map(round1);
    const v = snapVertex(raw);
    if (v) return v;
    const last = draft.at(-1);
    if (!last) return snapGrid(raw);
    const step = Math.PI / 4;
    const ang = Math.round(Math.atan2(raw[1] - last[1], raw[0] - last[0]) / step) * step;
    const d = [Math.cos(ang), Math.sin(ang)];
    const len = roundTo(Math.max(0, (raw[0] - last[0]) * d[0] + (raw[1] - last[1]) * d[1]), app.snap);
    const p = add(last, d, len).map(round1);
    const f = draft[0]; // line up with the first corner so the room closes square
    if (Math.abs(d[1]) < 1e-6 && Math.abs(p[0] - f[0]) < tol()) { p[0] = f[0]; guide = f; }
    if (Math.abs(d[0]) < 1e-6 && Math.abs(p[1] - f[1]) < tol()) { p[1] = f[1]; guide = f; }
    return p;
  }

  function placeDraft(p) {
    if (draft.length >= 3 && dist(p, draft[0]) < 0.5) return finishDraft();
    if (draft.length && dist(p, draft.at(-1)) < 0.5) return;
    draft.push(p);
  }

  function finishDraft() {
    if (draft.length >= 3 && Math.abs(area(draft)) > 1) app.addRoom(draft);
    draft = [];
    typed = '';
  }

  function makeRect(a, b) {
    if (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1) return;
    app.addRoom([a, [b[0], a[1]], b, [a[0], b[1]]]);
    rectStart = null;
    typed = '';
  }

  function cursorPoint(raw) {
    if (app.tool === 'draw') return draftPoint(raw);
    if (app.tool === 'rect') return !snapping() ? raw.map(round1) : snapVertex(raw) || snapGrid(raw);
    if (app.tool === 'measure') return !snapping() ? raw.map(round1) : snapVertex(raw, null, true) || snapEdge(raw) || snapGrid(raw);
    return raw;
  }

  // ---- pointer handling ----

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // The mouse presses, moves and lets go directly. A finger goes through the touch part below, which
  // decides what it meant first.
  function press(e) {
    const p = toWorld(e);
    shift = e.shiftKey;
    if (e.button !== 0) return (drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y });

    if (app.tool === 'draw') { placeDraft(cursorPoint(p)); typed = ''; return draw(); }
    if (app.tool === 'rect') {
      const c = cursorPoint(p);
      rectStart ? makeRect(rectStart, c) : (rectStart = c);
      return draw();
    }
    if (app.tool === 'measure') {
      const c = cursorPoint(p);
      measure = !measure || measure.b ? { a: c, b: null } : { ...measure, b: c };
      return draw();
    }
    if (app.tool === 'scale') { // two points on the trace image; the panel asks for the real length
      if (!app.scaleLine || app.scaleLine.b) app.scaleLine = { a: p, b: null };
      else { app.scaleLine.b = p; app.onScaleLine(); }
      return draw();
    }
    if (app.tool === 'traceMove' && app.trace()) {
      const t = app.trace();
      return (drag = { kind: 'trace', sx: e.clientX, sy: e.clientY, p0: p, orig: [t.x, t.y], moved: false });
    }
    if (app.tool === 'place') {
      const { it, room } = placedAt(p);
      guides = [];
      if (room) app.addItem(room, app.placing, it);
      return;
    }
    if (app.tool === 'note') return (drag = { kind: 'newNote', sx: e.clientX, sy: e.clientY, p0: p, p1: p, moved: false });
    if (app.tool === 'door' || app.tool === 'window') {
      const hit = hitTest(p);
      if (hit?.kind === 'wall' || hit?.kind === 'opening') app.addOpening(hit.room, hit.i, app.tool, hit.u);
      return;
    }

    const hit = hitTest(p);
    const start = { sx: e.clientX, sy: e.clientY, p0: p, moved: false };
    if (e.shiftKey && hit?.kind === 'item') return app.togglePick(hit.room, hit.it);
    // a piece in a group picks up the whole group (unless that one piece was chosen on its own)
    if (hit?.kind === 'item' && hit.it.group && app.sel?.itemId !== hit.it.id && !app.picked?.has(hit.it.id)) app.selectGroup(hit.it.group);
    if (e.shiftKey && (!hit || hit.kind === 'room')) return (drag = { ...start, kind: 'marquee', p1: p });
    if (hit?.kind === 'item' && app.picked?.has(hit.it.id)) { // move the whole selection together
      const items = app.pickedItems();
      return (drag = { ...start, kind: 'group', items, orig: items.map(({ it }) => [it.x, it.y]) });
    }
    if (!hit) {
      app.select(null);
      drag = { ...start, kind: 'pan', vx: view.x, vy: view.y };
    } else if (hit.kind === 'note' || hit.kind === 'noteTip') {
      app.select({ noteId: hit.note.id });
      drag = { ...start, ...hit, off: [hit.note.x - p[0], hit.note.y - p[1]] };
    } else if (app.wallsLocked && FIXED.has(hit.kind)) { // still selectable, but dragging pans
      app.select({ roomId: hit.room.id, ...(hit.kind === 'vertex' ? { vertex: hit.i } : hit.kind === 'opening' ? { wall: hit.i, opId: hit.op.id } : hit.kind === 'wall' ? { wall: hit.i } : {}) });
      drag = { ...start, kind: 'pan', vx: view.x, vy: view.y };
    } else if (hit.kind === 'rotate') {
      drag = { ...start, ...hit };
    } else if (hit.kind === 'item') {
      app.select({ roomId: hit.room.id, itemId: hit.it.id });
      drag = { ...start, ...hit, off: [hit.it.x - p[0], hit.it.y - p[1]] };
    } else if (hit.kind === 'vertex') {
      app.select({ roomId: hit.room.id, vertex: hit.i });
      drag = { ...start, ...hit };
    } else if (hit.kind === 'opening') {
      app.select({ roomId: hit.room.id, wall: hit.i, opId: hit.op.id });
      drag = { ...start, ...hit, grab: hit.u - resolveOpening(hit.op, hit.w.len, hit.room.height).u0 };
    } else if (hit.kind === 'wall') {
      app.select({ roomId: hit.room.id, wall: hit.i });
      drag = { ...start, ...hit, orig: [hit.w.a, hit.w.b] };
    } else {
      app.select({ roomId: hit.room.id });
      drag = { ...start, ...hit, orig: hit.room.points.map(q => [...q]), origItems: hit.room.items.map(i => [i.x, i.y]) };
    }
  }

  canvas.addEventListener('dblclick', e => app.touch || doublePress(e));
  function doublePress(e) {
    if (app.tool !== 'select') return;
    const hit = hitTest(toWorld(e));
    if (hit?.kind === 'wall' && !app.wallsLocked) app.splitWall(hit.room, hit.i, hit.u);
    else if (hit?.kind === 'room') app.setFocus(hit.room.id);
  }

  function move(e) {
    const p = (mouse = toWorld(e));
    shift = e.shiftKey;
    cursor = cursorPoint(p);
    ghost = app.tool === 'place' ? placedAt(p) : null;
    if (!drag) {
      updateCursorStyle(p);
      return draw();
    }
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 3) return;
    drag.moved = true;

    if (drag.kind === 'pan') {
      view.x = drag.vx - (e.clientX - drag.sx) / view.s;
      view.y = drag.vy - (e.clientY - drag.sy) / view.s;
      return draw();
    }
    if (drag.kind === 'trace') {
      const t = app.trace();
      [t.x, t.y] = [drag.orig[0] + p[0] - drag.p0[0], drag.orig[1] + p[1] - drag.p0[1]];
      return draw();
    }
    if (drag.kind === 'marquee' || drag.kind === 'newNote') {
      drag.p1 = p;
      return draw();
    }
    if (drag.kind === 'note') {
      [drag.note.x, drag.note.y] = [p[0] + drag.off[0], p[1] + drag.off[1]].map(round1);
      return draw();
    }
    if (drag.kind === 'noteTip') {
      drag.note.to = (snapping() ? snapVertex(p, null, true) || snapEdge(p) || p : p).map(round1); // point at a corner or wall exactly
      return draw();
    }
    if (drag.kind === 'group') {
      moveGroup(drag, p[0] - drag.p0[0], p[1] - drag.p0[1]);
      return app.refresh();
    }
    const { room } = drag;
    if (drag.kind === 'item') {
      moveAndStand(drag.it, [p[0] + drag.off[0], p[1] + drag.off[1]]);
    } else if (drag.kind === 'rotate') {
      const a = deg(Math.atan2(p[1] - drag.it.y, p[0] - drag.it.x)) - 90;
      drag.it.rot = norm360(!snapping() ? Math.round(a) : roundTo(a, 15));
      if (snapping() && !isRoof(drag.it)) [drag.it.x, drag.it.y] = pushOut(drag.it, bringIn(drag.it, [drag.it.x, drag.it.y]));
    } else if (drag.kind === 'vertex') {
      const pts = room.points, n = pts.length;
      const q = !snapping() ? p.map(round1) : snapVertex(p, room) || snapGrid(p);
      if (snapping()) for (const nb of [pts[(drag.i - 1 + n) % n], pts[(drag.i + 1) % n]]) {
        if (Math.abs(q[0] - nb[0]) < tol()) q[0] = nb[0];
        if (Math.abs(q[1] - nb[1]) < tol()) q[1] = nb[1];
      }
      pts[drag.i] = q;
    } else if (drag.kind === 'wall') {
      const { n } = drag.w;
      const along = (p[0] - drag.p0[0]) * n[0] + (p[1] - drag.p0[1]) * n[1], k = snapping() ? roundTo(along, app.snap) : along;
      const len = room.points.length;
      room.points[drag.i] = add(drag.orig[0], n, k).map(round1);
      room.points[(drag.i + 1) % len] = add(drag.orig[1], n, k).map(round1);
    } else if (drag.kind === 'room') {
      const step = v => (snapping() ? roundTo(v, app.snap) : round1(v));
      let dx = step(p[0] - drag.p0[0]), dy = step(p[1] - drag.p0[1]);
      // snap to another room's corner, or failing that slide up against its outside wall face
      const snapTo = f => drag.orig.some(q => {
        const s = f([q[0] + dx, q[1] + dy]);
        if (s) { dx = s[0] - q[0]; dy = s[1] - q[1]; }
        return s;
      });
      if (snapping()) snapTo(q => snapVertex(q, room)) || snapTo(q => snapEdge(q, room, true));
      room.points = drag.orig.map(q => [round1(q[0] + dx), round1(q[1] + dy)]);
      room.items.forEach((it, i) => { it.x = round1(drag.origItems[i][0] + dx); it.y = round1(drag.origItems[i][1] + dy); });
    } else if (drag.kind === 'opening') {
      const w = wallInfo(room.points)[drag.i];
      const u = (p[0] - w.a[0]) * w.d[0] + (p[1] - w.a[1]) * w.d[1] - drag.grab;
      drag.op.offset = Math.round(clamp(u, 0, Math.max(0, w.len - drag.op.width)));
    }
    app.refresh();
  }

  function release() {
    guides = [];
    if (drag?.kind === 'newNote') { // a drag: the arrow points where it started
      const { p0, p1, moved } = drag;
      drag = null;
      return app.addNote(moved ? p1 : p0, moved ? p0 : undefined);
    }
    if (drag?.kind === 'marquee') {
      const [a, b] = [drag.p0, drag.p1], lo = [Math.min(a[0], b[0]), Math.min(a[1], b[1])], hi = [Math.max(a[0], b[0]), Math.max(a[1], b[1])];
      const inside = app.levelRooms().flatMap(r => itemsOf(r).map(it => ({ room: r, it })))
        .filter(({ it }) => it.x >= lo[0] && it.x <= hi[0] && it.y >= lo[1] && it.y <= hi[1]);
      drag = null;
      return app.setPicked(inside);
    }
    if (drag?.moved && drag.kind !== 'pan') {
      if (drag.kind === 'group') rehome(drag.items);
      if (drag.kind === 'item') rehome([{ room: drag.room, it: drag.it }]);
      app.commit();
    }
    drag = null;
  }
  // Something else took over (a second finger, or the system): put back whatever was being moved.
  function abandon() {
    const undo = drag?.moved && !['pan', 'marquee', 'newNote'].includes(drag.kind);
    drag = null;
    guides = [];
    ghost = null;
    if (undo) app.revert();
    draw();
  }

  // ---- touch: one finger pans, unless it starts on what's selected; two fingers zoom ----
  // Tools that put something down wait for the finger to lift, so it can slide to the exact spot and a
  // pinch doesn't leave anything behind.
  const LINES = { rect: () => !!rectStart, measure: () => !!measure && !measure.b, scale: () => !!app.scaleLine && !app.scaleLine.b }; // drawn end to end: is the first end down?
  const touches = new Map(); // pointer id: [x, y] on the page
  let finger = null, pinch = null, lastTap = null;

  // Is what's under the finger already selected (or a handle, which only shows on what is)?
  function held(hit) {
    const s = app.sel;
    if (!hit) return false;
    if (hit.kind === 'item') return s?.itemId === hit.it.id || !!app.picked?.has(hit.it.id);
    if (hit.kind === 'note') return s?.noteId === hit.note.id;
    if (hit.kind === 'opening') return s?.opId === hit.op.id;
    if (hit.kind === 'wall') return s?.roomId === hit.room.id && s.wall === hit.i && !s.opId;
    if (hit.kind === 'room') return s?.roomId === hit.room.id && s.wall == null && s.vertex == null && !s.itemId;
    return true;
  }
  function touchDown(e) {
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size > 1) return startPinch();
    if (pinch) return;
    shift = false;
    const hit = app.tool === 'select' ? hitTest(toWorld(e)) : null;
    finger = { down: e, moved: false, hit };
    if (app.tool === 'traceMove' || app.tool === 'note' || held(hit)) return press(e);
    if (app.tool !== 'select') return move(e); // show where it would go
    if (hit?.kind === 'item') { // press and hold: add it to, or take it out of, what's selected
      const f = finger;
      f.timer = setTimeout(() => { f.held = true; app.togglePick(hit.room, hit.it); }, 500);
    }
  }
  function touchMove(e) {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch) return movePinch();
    const f = finger, far = f && Math.hypot(e.clientX - f.down.clientX, e.clientY - f.down.clientY);
    if (!f || f.held || (!f.moved && far < 8)) return;
    if (!f.moved) {
      f.moved = true;
      clearTimeout(f.timer);
      if (app.tool === 'select' && !drag) {
        drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
        if (f.hit?.kind === 'item') app.onDragUnselected();
      }
    }
    if (!f.began && far > 24 && LINES[app.tool] && !LINES[app.tool]()) { // dragging from one end to the other
      f.began = true;
      press(f.down);
    }
    move(e);
  }
  function touchUp(e) {
    if (!touches.delete(e.pointerId)) return;
    if (pinch) { if (!touches.size) pinch = null; return; } // (the last finger of a pinch does nothing)
    const f = finger;
    finger = null;
    if (!f) return;
    clearTimeout(f.timer);
    if (f.held) return (drag = null);
    if (app.tool !== 'select' && !drag) { // put it down here
      const at = f.moved && (f.began || !LINES[app.tool] || LINES[app.tool]()) ? e : f.down;
      press(at);
      if (app.tool === 'draw') { cursor = null; draw(); } // (nothing's pointing at the next corner yet)
      return;
    }
    if (!f.moved && app.tool === 'select' && !drag) press(f.down);
    release();
    if (f.moved) return;
    const twice = lastTap && e.timeStamp - lastTap.at < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
    lastTap = twice ? null : { at: e.timeStamp, x: e.clientX, y: e.clientY };
    if (twice) doublePress(e);
  }
  function startPinch() {
    if (finger) {
      clearTimeout(finger.timer);
      if (finger.began) { rectStart = null; measure = null; app.scaleLine = null; }
      finger = null;
      cursor = rectStart;
      abandon();
    }
    const [a, b] = [...touches.values()], r = canvas.getBoundingClientRect(), mid = [(a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top];
    pinch = { d: Math.max(dist(a, b), 1), s: view.s, x: mid[0] / view.s + view.x, y: mid[1] / view.s + view.y }; // x, y: the spot on the plan between the fingers
  }
  function movePinch() {
    if (touches.size < 2) return;
    const [a, b] = [...touches.values()], r = canvas.getBoundingClientRect();
    view.s = clamp((pinch.s * dist(a, b)) / pinch.d, 0.05, 20);
    view.x = pinch.x - ((a[0] + b[0]) / 2 - r.left) / view.s;
    view.y = pinch.y - ((a[1] + b[1]) / 2 - r.top) / view.s;
    draw();
  }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    e.pointerType === 'mouse' ? press(e) : touchDown(e);
  });
  canvas.addEventListener('pointermove', e => (e.pointerType === 'mouse' ? move(e) : touchMove(e)));
  canvas.addEventListener('pointerup', e => (e.pointerType === 'mouse' ? release() : touchUp(e)));
  canvas.addEventListener('pointercancel', e => {
    touches.delete(e.pointerId);
    if (!touches.size) pinch = null;
    clearTimeout(finger?.timer);
    finger = null;
    abandon();
  });

  // What the keyboard does while drawing, as buttons (see #touchbar in index.html).
  const bar = document.getElementById('touchbar'), part = name => bar.querySelector(`[data-bar=${name}]`), lastWall = part('length').querySelector('input');
  part('undo').onclick = () => { draft.pop(); cursor = null; draw(); };
  part('finish').onclick = () => { finishDraft(); draw(); };
  part('stop').onclick = () => app.setTool('select');
  lastWall.onchange = () => { // make the last wall drawn this long
    const [a, b] = draft.slice(-2), len = +lastWall.value, l = b && dist(a, b);
    if (len > 0 && l) draft[draft.length - 1] = add(a, [(b[0] - a[0]) / l, (b[1] - a[1]) / l], len).map(round1);
    cursor = null;
    draw();
  };
  function showBar() {
    bar.hidden = !app.touch || app.tool === 'select';
    if (bar.hidden) return;
    const n = app.tool === 'draw' ? draft.length : 0;
    part('length').hidden = n < 2;
    part('undo').hidden = n < 1;
    part('finish').hidden = n < 3;
    part('stop').textContent = app.tool === 'traceMove' || app.tool === 'measure' ? 'Done' : 'Cancel';
    if (n > 1 && document.activeElement !== lastWall) lastWall.value = Math.round(dist(...draft.slice(-2)));
  }

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const wx = mx / view.s + view.x, wy = my / view.s + view.y;
    view.s = clamp(view.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), 0.05, 20);
    view.x = wx - mx / view.s;
    view.y = wy - my / view.s;
    draw();
  }, { passive: false });

  function updateCursorStyle(p) {
    if (app.tool === 'traceMove') return (canvas.style.cursor = 'move');
    if (app.tool !== 'select') return (canvas.style.cursor = 'crosshair');
    const hit = hitTest(p);
    canvas.style.cursor = !hit || (app.wallsLocked && FIXED.has(hit.kind)) ? 'grab' : hit.kind === 'room' || hit.kind === 'item' || hit.kind === 'note' ? 'move' : 'pointer';
  }

  // Keys while drawing: typed lengths/angles, Enter, Backspace, Escape. Returns true if handled.
  function key(e) {
    shift = e.shiftKey;
    if (app.tool === 'measure' && measure && e.key === 'Escape') { measure = null; draw(); return true; }
    const drawing = app.tool === 'draw' ? draft.length > 0 : app.tool === 'rect' && rectStart;
    if (!drawing) return false;
    if ((app.tool === 'rect' ? /^[0-9.x,* ]$/ : /^[0-9.<-]$/).test(e.key)) typed += e.key;
    else if (e.key === 'Backspace') typed ? (typed = typed.slice(0, -1)) : draft.pop();
    else if (e.key === 'Escape') { draft = []; rectStart = null; typed = ''; }
    else if (e.key === 'Enter') {
      if (app.tool === 'rect') {
        const [w, h] = typed.split(/[x,* ]+/).map(Number);
        if (w > 0 && h > 0) {
          const c = cursor || rectStart; // grow towards the mouse
          makeRect(rectStart, [rectStart[0] + w * (c[0] < rectStart[0] ? -1 : 1), rectStart[1] + h * (c[1] < rectStart[1] ? -1 : 1)]);
        }
      } else if (typed) {
        const [lenText, angText] = typed.split('<'), last = draft.at(-1), c = cursor || last;
        let dir;
        if (angText) {
          const r = (+angText * Math.PI) / 180; // degrees anticlockwise from east, like CAD
          dir = [Math.cos(r), -Math.sin(r)];
        } else {
          const l = dist(c, last);
          if (l > 0) dir = [(c[0] - last[0]) / l, (c[1] - last[1]) / l];
        }
        const len = lenText ? +lenText : dir && (c[0] - last[0]) * dir[0] + (c[1] - last[1]) * dir[1];
        if (dir && len > 0) placeDraft(add(last, dir, len).map(round1));
        typed = '';
      } else finishDraft();
    } else return false;
    draw();
    return true;
  }

  function cancel() {
    draft = [];
    rectStart = null;
    typed = '';
    measure = null;
    ghost = null;
    guides = [];
    draw();
  }

  function fit() {
    const pts = app.levelRooms().flatMap(roomOuter);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!pts.length && app.touch && W && W < 600) { // nothing drawn yet, on a phone: enough space across for a big room
      view = { x: -100, y: -100, s: W / 900 };
      return draw();
    }
    if (!pts.length || !W) return;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const top = 16, bottom = 56; // clear of the floor buttons
    view.s = clamp(Math.min(W / (x1 - x0 + 100), (H - top - bottom) / (y1 - y0 + 100)), 0.05, 20);
    view.x = (x0 + x1) / 2 - W / 2 / view.s;
    view.y = (y0 + y1) / 2 - (H + top - bottom) / 2 / view.s;
    draw();
  }

  // Bring what's selected back into sight if it's gone off the edge (the panel on a phone takes half the screen).
  function reveal() {
    draw(); // (the pane may have just changed size)
    const it = selItem(), room = selRoom(), pts = it ? itemCorners(it) : room ? roomOuter(room) : [];
    const W = canvas.clientWidth, H = canvas.clientHeight, top = 24, bottom = 64, side = 24;
    if (!W || !pts.length || pts.map(toScreen).every(([x, y]) => x >= 0 && x <= W && y >= 0 && y <= H - bottom)) return;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    view.s = clamp(Math.min(view.s, (W - 2 * side) / (x1 - x0), (H - top - bottom) / (y1 - y0)), 0.05, 20);
    view.x = (x0 + x1) / 2 - W / 2 / view.s;
    view.y = (y0 + y1) / 2 - (H + top - bottom) / 2 / view.s;
    draw();
  }

  // ---- drawing ----

  function path(pts, close = true) {
    pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...toScreen(p)));
    if (close) ctx.closePath();
  }

  function label(text, p, angle = 0, color = MUTED) {
    if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;
    ctx.save();
    ctx.translate(...toScreen(p));
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // White on blue, so a selected wall's length stands out from the drawing.
  function pill(text, p, angle) {
    if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;
    ctx.save();
    ctx.translate(...toScreen(p));
    ctx.rotate(angle);
    const w = ctx.measureText(text).width + 10;
    ctx.fillStyle = ACCENT;
    ctx.beginPath(); ctx.roundRect(-w / 2, -8, w, 16, 4); ctx.fill();
    ctx.fillStyle = ON_ACCENT;
    ctx.fillText(text, 0, 0.5);
    ctx.restore();
  }

  // A dimension line from a to b with end ticks and its length in the middle.
  function dimension(a, b, text, color, line = color) {
    const l = dist(a, b);
    if (l < 0.5) return;
    const d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], tick = [-d[1] * 5 / view.s, d[0] * 5 / view.s];
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    path([a, b], false);
    path([add(a, tick), add(a, tick, -1)], false);
    path([add(b, tick), add(b, tick, -1)], false);
    ctx.stroke();
    if (l * view.s > 22) label(text ?? `${Math.round(l)}`, add(add(a, d, l / 2), tick, 1.8), Math.atan2(d[1], d[0]), color);
  }

  function grid(W, H) {
    for (const [step, color] of [[view.s * 10 >= 8 ? 10 : 50, GRID[0]], [100, GRID[1]]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = Math.floor(view.x / step) * step; x < view.x + W / view.s; x += step) {
        const sx = Math.round((x - view.x) * view.s) + 0.5;
        ctx.moveTo(sx, 0); ctx.lineTo(sx, H);
      }
      for (let y = Math.floor(view.y / step) * step; y < view.y + H / view.s; y += step) {
        const sy = Math.round((y - view.y) * view.s) + 0.5;
        ctx.moveTo(0, sy); ctx.lineTo(W, sy);
      }
      ctx.stroke();
    }
  }

  function drawRoom(room, link, forPrint) {
    const pts = room.points, quads = wallQuads(pts, link.map(l => l.spans)), ws = wallInfo(pts);
    const sel = app.sel?.roomId === room.id ? app.sel : null;

    if (!bare) {
      ctx.fillStyle = app.trace() && !forPrint ? room.floor.colour + '59' : night ? deep(room.floor.colour, 0.25, 0.39, 1) : paler(room.floor.colour, 0.66); // (so a picture being traced shows through)
      ctx.beginPath(); path(pts); ctx.fill();
    }

    ctx.fillStyle = WALL;
    ctx.strokeStyle = WALL; // hairline stroke closes the seams between neighbouring wall pieces
    ctx.lineWidth = 1;
    ctx.beginPath(); quads.flat(1).forEach(q => path(q)); ctx.fill(); ctx.stroke();

    ws.forEach((w, i) => {
      const wall = room.walls[i], T = Math.min(...link[i].spans.map(s => s[2])), px = 1 / view.s;
      if (!bare) { // paint colour stripe on the room side of the wall
        ctx.strokeStyle = wall.paint;
        ctx.lineWidth = Math.min(4, T * view.s * 0.45);
        ctx.beginPath(); path([add(w.a, w.n, -2.5 * px), add(w.b, w.n, -2.5 * px)], false); ctx.stroke();
      }

      for (const op of link[i].openings) {
        const o = resolveOpening(op, w.len, room.height), T = thicknessAt(link[i], (o.u0 + o.u1) / 2);
        const a = add(w.a, w.d, o.u0), b = add(w.a, w.d, o.u1);
        const quad = [a, b, add(b, w.n, -T), add(a, w.n, -T)];
        ctx.fillStyle = GAP;
        ctx.beginPath(); path(quad); ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        if (op.type === 'window' && op.bay && !op.foreign) { // drawn by the room it belongs to
          ctx.fillStyle = GLASS;
          ctx.beginPath(); path(bayOutline(w, T, o, op), false); ctx.fill(); ctx.stroke();
        }
        if (op.type === 'window' && op.treatment && !op.foreign && !bare) { // curtain pole / blind, just inside
          ctx.save();
          ctx.strokeStyle = op.treatment.colour;
          ctx.lineWidth = 3;
          const ext = op.treatment.type === 'curtains' ? 30 : 3, k = (op.treatment.type === 'curtains' ? 9 : 3) + 3 / view.s;
          ctx.beginPath(); path([add(add(w.a, w.d, o.u0 - ext), w.n, k), add(add(w.a, w.d, o.u1 + ext), w.n, k)], false); ctx.stroke();
          ctx.restore();
        }
        if (op.type === 'window') {
          ctx.beginPath();
          path([add(a, w.n, -T / 3), add(b, w.n, -T / 3)], false);
          path([add(a, w.n, -T * 2 / 3), add(b, w.n, -T * 2 / 3)], false);
          ctx.stroke();
        } else if (!op.foreign) { // the owning room draws the door, on whichever side it opens
          drawDoor(op, w, T, a, b, o.u1 - o.u0);
        }
        if (sel?.opId === op.id && !op.foreign) {
          ctx.strokeStyle = ACCENT; ctx.lineWidth = 2;
          ctx.beginPath(); path(quad); ctx.stroke();
        }
      }

      if (sel && sel.wall === i && !sel.opId) {
        ctx.strokeStyle = ACCENT; ctx.lineWidth = 2;
        ctx.beginPath(); quads[i].forEach(q => path(q)); ctx.stroke();
      }

      // on paper, each wall's length goes outside it (inside, if the outside is another room)
      if (forPrint && w.len * view.s > 30 && !bare) {
        const mid = add(add(w.a, w.d, w.len / 2), w.n, link[i].partners.length ? 12 / view.s : -T - 12 / view.s);
        label(`${Math.round(w.len)}`, mid, Math.atan2(w.d[1], w.d[0]));
      }
    });

    if (sel && !sel.itemId) {
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5;
      ctx.beginPath(); path(pts); ctx.stroke();
      pts.forEach((p, i) => {
        const [x, y] = toScreen(p);
        ctx.fillStyle = sel.vertex === i ? ACCENT : '#fff';
        ctx.fillRect(x - 4, y - 4, 8, 8);
        ctx.strokeRect(x - 4, y - 4, 8, 8);
      });
    }
  }

  // On screen, only the selected room's walls show their lengths.
  function drawLengths(links) {
    const room = selRoom(), link = links[app.levelRooms().indexOf(room)];
    if (!link || app.sel.itemId) return;
    ctx.font = '600 11px system-ui';
    wallInfo(room.points).forEach((w, i) => {
      if (w.len * view.s < 34 || app.sel.wall === i) return; // (a selected wall has its own measurements)
      pill(`${Math.round(w.len)}`, add(add(w.a, w.d, w.len / 2), w.n, -Math.min(...link[i].spans.map(q => q[2])) / 2), Math.atan2(w.d[1], w.d[0]));
    });
  }

  // Dimension chain inside the selected wall: corner → each opening edge → corner.
  function drawWallDims(links) {
    const room = selRoom(), i = app.sel?.wall;
    if (!room || i == null || !room.walls[i]) return;
    ctx.font = '600 11px system-ui';
    wallDims(room, links[app.levelRooms().indexOf(room)][i], i, 24, ACCENT);
  }
  function wallDims(room, link, i, offPx, color, line) {
    const w = wallInfo(room.points)[i];
    const cuts = [0, w.len, ...link.openings.flatMap(op => { const o = resolveOpening(op, w.len, room.height); return [o.u0, o.u1]; })];
    const us = [...new Set(cuts.map(round1))].sort((x, y) => x - y), off = offPx / view.s;
    for (let k = 0; k < us.length - 1; k++) {
      dimension(add(add(w.a, w.d, us[k]), w.n, off), add(add(w.a, w.d, us[k + 1]), w.n, off), undefined, color, line);
    }
    return us.length > 2;
  }

  // Every wall measured inside its room: the gaps either side of doors and windows, then the whole
  // length (left out where the room is too narrow for both).
  function drawAllDims(rooms, links) {
    ctx.font = '600 11px system-ui';
    rooms.forEach((room, j) => wallInfo(room.points).forEach((w, i) => {
      const depth = Math.max(...room.points.map(p => (p[0] - w.a[0]) * w.n[0] + (p[1] - w.a[1]) * w.n[1])) * view.s;
      if (wallDims(room, links[j][i], i, 16, TEXT, FAINT) && depth > 150) dimension(add(w.a, w.n, 34 / view.s), add(w.b, w.n, 34 / view.s), undefined, TEXT, FAINT);
    }));
  }

  // Plan symbol for a door across a b (inside face of wall w, T thick): leaf and swing arc(s),
  // two panes for a slider, a zigzag of panels for a bi-fold.
  function drawDoor(op, w, T, a, b, width) {
    const side = op.out ? -1 : 1, face = op.out ? T : 0, d = [(b[0] - a[0]) / width, (b[1] - a[1]) / width];
    const at = (p, k) => add(add(p, w.n, -face), w.n, side * k);
    const leafArc = (hinge, other, r) => {
      const leaf = add(hinge, w.n, side * r), [hx, hy] = toScreen(hinge);
      const a0 = Math.atan2(side * w.n[1], side * w.n[0]), a1 = Math.atan2(other[1] - hinge[1], other[0] - hinge[0]);
      let diff = a1 - a0;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      ctx.beginPath(); path([hinge, leaf], false); ctx.stroke();
      ctx.save(); // the swing, in round dots
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([0, 4]);
      ctx.beginPath(); ctx.arc(hx, hy, r * view.s, a0, a1, diff < 0); ctx.stroke();
      ctx.restore();
    };
    if (op.style === 'french') {
      const mid = add(a, d, width / 2);
      leafArc(at(a, 0), at(mid, 0), width / 2);
      leafArc(at(b, 0), at(mid, 0), width / 2);
    } else if (op.style === 'sliding') { // two overlapping panes in the frame, arrow on the sliding one
      const mid = width / 2, k1 = -T / 3, k2 = (-2 * T) / 3;
      ctx.lineWidth = 2;
      ctx.beginPath();
      path([add(add(a, w.n, k1), d, 0), add(add(a, w.n, k1), d, mid + 6)], false);
      path([add(add(a, w.n, k2), d, mid - 6), add(add(a, w.n, k2), d, width)], false);
      ctx.stroke();
      ctx.lineWidth = 1;
      const tip = add(add(a, w.n, 9 + 3 / view.s), d, mid - 22), tail = add(add(a, w.n, 9 + 3 / view.s), d, mid + 22);
      ctx.beginPath(); path([tail, tip], false);
      path([add(add(tip, d, 6), w.n, 4), tip, add(add(tip, d, 6), w.n, -4)], false);
      ctx.stroke();
    } else if (op.style === 'garage') { // door across the opening, overhead track dashed inside
      ctx.lineWidth = 3;
      ctx.beginPath(); path([add(a, w.n, -T / 2), add(b, w.n, -T / 2)], false); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); path([a, add(a, w.n, Math.min(width, 250)), add(b, w.n, Math.min(width, 250)), b], false); ctx.stroke();
      ctx.setLineDash([]);
    } else if (op.style === 'bifold') { // panels shown part-folded, zigzagging into the room
      const n = bifoldPanels(width), p = width / n, pts = [];
      for (let k = 0; k <= n; k++) pts.push(at(add(a, d, k * p), k % 2 ? p * 0.45 : 0));
      ctx.beginPath(); path(pts, false); ctx.stroke();
    } else {
      const [hinge, other] = op.flip ? [b, a] : [a, b];
      leafArc(at(hinge, 0), at(other, 0), width);
    }
  }

  // A room's name and size, somewhere furniture isn't covering (rugs don't count); if it's all covered,
  // on a pale patch in the middle.
  const labelled = new Map(); // room -> where its label went
  function drawRoomLabel(room, shown, swings) {
    const size = `${(Math.abs(area(room.points)) / 10000).toFixed(1)} m²`;
    ctx.font = '600 12px system-ui';
    const w = Math.max(ctx.measureText(room.name).width, 36) + 6, h = 34;
    const things = shown.filter(it => !isRug(it) && !isRoof(it) && !BY_TYPE[it.type]?.ceiling).map(itemCorners), find = (o, margin) => labelSpot(room.points, w / view.s, h / view.s, o, margin);
    const spot = find([...things, ...swings], 6 / view.s) || find(things, 0); // clear of the doors too, if there's room
    const c = spot || interiorPoint(room.points);
    labelled.set(room, c);
    if (!spot) {
      const [x, y] = toScreen(c);
      ctx.fillStyle = PATCH;
      ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 5); ctx.fill();
    }
    label(room.name, add(c, [0, -8 / view.s]), 0, TEXT);
    ctx.font = '11px system-ui';
    label(size, add(c, [0, 8 / view.s]), 0, SIZE); // (dark enough on any floor)
  }

  function drawItem(it, inWall) {
    const single = app.sel?.itemId === it.id, selected = single || !!app.picked?.has(it.id), corners = itemCorners(it), { ax, ay } = itemAxes(it);
    if (isRoof(it)) { // outline and ridge only, so the rooms underneath stay visible
      ctx.strokeStyle = selected ? ACCENT : ROOF;
      ctx.lineWidth = selected ? 2 : 1.5;
      ctx.setLineDash([8, 4]);
      ctx.beginPath(); path(corners);
      if (it.type !== 'flatroof') {
        const r = it.type === 'hip' ? Math.max(0, it.w / 2 - it.d / 2) : it.w / 2, mid = [it.x, it.y];
        path([add(mid, ax, -r), add(mid, ax, r)], false);
        if (it.type === 'hip') for (const [i, j] of [[0, -1], [1, 1], [2, 1], [3, -1]]) path([corners[i], add(mid, ax, j * r)], false);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (selected) {
        const h = rotateHandle(it), [x, y] = toScreen(h);
        ctx.beginPath(); path([add([it.x, it.y], ay, it.d / 2), h], false); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      }
      return;
    }
    const def = BY_TYPE[it.type];
    if (def?.wall) drawWired(it, selected ? ACCENT : inWall ? RED : INK);
    else drawShape(it, inWall, selected, corners, ax, ay);
    if (single) {
      const h = rotateHandle(it), front = add([it.x, it.y], ay, it.d / 2);
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5;
      ctx.beginPath(); path([front, h], false); ctx.stroke();
      const [x, y] = toScreen(h);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }
  }

  function drawShape(it, inWall, selected, corners, ax, ay) {
    const def = BY_TYPE[it.type], round = def?.round, px = 1 / view.s, [cx, cy] = toScreen([it.x, it.y]);
    const outline = () => {
      ctx.beginPath();
      if (round) ctx.ellipse(cx, cy, Math.max(4, (it.w / 2) * view.s), Math.max(4, (it.d / 2) * view.s), (it.rot * Math.PI) / 180, 0, 2 * Math.PI);
      else path(corners);
    };
    let known = true;
    if (def?.rug) {
      ctx.fillStyle = night ? deep(it.colour, 0.3, 0.48, 0.8) : paler(it.colour, 0.45);
      outline(); ctx.fill();
      if (it.pattern && it.pattern !== 'plain') { // the rug's own pattern, inside its outline
        ctx.save();
        ctx.clip();
        ctx.translate(cx, cy);
        ctx.rotate((it.rot * Math.PI) / 180);
        ctx.globalAlpha = 0.6;
        ctx.drawImage(rugCanvas(it.pattern, it.colour, it.colour2 || RUG_COLOUR2, it.d / it.w, !!round), (-it.w / 2) * view.s, (-it.d / 2) * view.s, it.w * view.s, it.d * view.s);
        ctx.restore();
      }
      ctx.strokeStyle = SOFT;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((it.rot * Math.PI) / 180);
      ctx.scale(view.s, view.s);
      ctx.strokeStyle = EDGE;
      ctx.lineJoin = 'round';
      ctx.lineWidth = clamp(2.2 * view.s, 0.8, 1.6) * px;
      if (it.elev && !def?.ceiling) ctx.setLineDash([4 * px, 3 * px]); // wall-mounted / raised
      if (inWall) ctx.globalAlpha = 0.5;
      known = drawSymbol(ctx, it, def, px, night);
      ctx.restore();
    }
    if (inWall || selected) {
      ctx.strokeStyle = inWall && !selected ? RED : ACCENT;
      ctx.lineWidth = 2;
      outline(); ctx.stroke();
    }
    // things without a symbol of their own say what they are
    if (!known && it.w * view.s > 44 && it.d * view.s > 14) {
      ctx.font = '11px system-ui';
      label(shorten(it.name, it.w * view.s - 8, t => ctx.measureText(t).width), [it.x, it.y], Math.atan2(ax[1], ax[0]), night ? '#ffffff' : TEXT); // within its outline
    }
  }

  // Where a wall-mounted thing's symbol sits: just off the wall, in front of the item's back.
  const symbolAt = it => {
    if (!BY_TYPE[it.type]?.wall) return [it.x, it.y];
    const { ay } = itemAxes(it);
    return add(add([it.x, it.y], ay, -it.d / 2), ay, 7 / view.s);
  };

  // Sockets, switches, TV / network points and wall lights as the usual electrical symbols, a fixed
  // size on screen and drawn out from the wall (local x along the wall, y into the room).
  function drawWired(it, colour) {
    const { ax, ay } = itemAxes(it), shape = BY_TYPE[it.type].shape, n = Math.max(1, Math.round(it.w / 8));
    ctx.save();
    ctx.translate(...toScreen(add([it.x, it.y], ay, -it.d / 2)));
    ctx.rotate(Math.atan2(ax[1], ax[0]));
    ctx.strokeStyle = colour;
    ctx.fillStyle = GAP;
    ctx.lineWidth = 1.5;
    const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    if (shape === 'socket') { // a half circle on the wall, a stalk per outlet
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (const a of n > 1 ? [Math.PI / 2 - 0.5, Math.PI / 2 + 0.5] : [Math.PI / 2]) line(7 * Math.cos(a), 7 * Math.sin(a), 12 * Math.cos(a), 12 * Math.sin(a));
    } else if (shape === 'switch') { // a small circle with a tail per light
      ctx.beginPath(); ctx.arc(0, 8, 3.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      for (const a of n > 1 ? [0.25, 0.75] : [0.5]) line(3.5 * Math.cos(a), 8 + 3.5 * Math.sin(a), 11 * Math.cos(a), 8 + 11 * Math.sin(a));
    } else if (shape === 'dataport') { // a triangle
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(0, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else { // wall light: a crossed circle on a short bracket
      line(0, 0, 0, 5);
      ctx.beginPath(); ctx.arc(0, 11, 6, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      const k = 6 * Math.SQRT1_2;
      line(-k, 11 - k, k, 11 + k); line(k, 11 - k, -k, 11 + k);
    }
    ctx.restore();
  }

  // ---- notes: text on the plan, a fixed size on screen, with an arrow to what it's about if wanted ----
  const NOTE_FONT = '12px system-ui', NOTE_LINE = 16;
  function noteBox(note) {
    ctx.save();
    ctx.font = NOTE_FONT;
    const lines = (note.text || 'Note').split('\n'), w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 14, h = lines.length * NOTE_LINE + 8;
    ctx.restore();
    const [x, y] = toScreen([note.x, note.y]);
    return { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2, lines };
  }
  function drawNotes(forPrint) {
    ctx.save();
    for (const note of notes()) {
      if (forPrint && !note.text?.trim()) continue;
      const b = noteBox(note), sel = app.sel?.noteId === note.id && !forPrint, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      ctx.strokeStyle = ctx.fillStyle = sel ? ACCENT : NOTE_EDGE;
      ctx.lineWidth = 1.5;
      if (note.to) { // from the edge of the note to the tip, with a head
        const [tx, ty] = toScreen(note.to), dx = tx - cx, dy = ty - cy, a = Math.atan2(dy, dx);
        const k = Math.min((b.x1 - cx) / Math.abs(dx || 1e-9), (b.y1 - cy) / Math.abs(dy || 1e-9)); // where it leaves the box
        if (k < 1) {
          ctx.beginPath(); ctx.moveTo(cx + dx * k, cy + dy * k); ctx.lineTo(tx, ty); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(tx, ty);
          ctx.lineTo(tx - 10 * Math.cos(a - 0.4), ty - 10 * Math.sin(a - 0.4)); ctx.lineTo(tx - 10 * Math.cos(a + 0.4), ty - 10 * Math.sin(a + 0.4));
          ctx.closePath(); ctx.fill();
        }
        if (sel) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(tx, ty, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
      }
      ctx.fillStyle = NOTE;
      ctx.lineWidth = sel ? 2 : 1;
      ctx.beginPath(); ctx.roundRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 4); ctx.fill(); ctx.stroke();
      ctx.font = NOTE_FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = note.text ? TEXT : SOFT;
      b.lines.forEach((l, i) => ctx.fillText(l, b.x0 + 7, b.y0 + 4 + NOTE_LINE * (i + 0.5)));
    }
    ctx.restore();
  }

  // Bathroom zones in blue (zone 1 over the bath or shower, zone 2 within 60 cm), and the area within
  // 3 m where sockets can't go. Each zone is the outline stroked wide with round joins, inside the room.
  // Only once there's something electrical on the floor to check.
  function drawZones(rooms) {
    if (!rooms.some(r => r.items.some(it => ELECTRICS.has(it.type)))) return;
    for (const room of rooms) {
      const wet = wetAreas(room);
      if (!wet.length) continue;
      ctx.save();
      ctx.beginPath(); path(room.points); ctx.clip();
      ctx.lineJoin = 'round';
      for (const [width, colour] of [[SOCKET_CLEAR, '#2563eb0d'], [ZONE2, '#2563eb26']]) {
        ctx.strokeStyle = ctx.fillStyle = colour;
        ctx.lineWidth = 2 * width * view.s;
        ctx.beginPath(); wet.forEach(w => path(w.z1)); ctx.stroke(); ctx.fill();
      }
      ctx.fillStyle = '#2563eb33';
      ctx.beginPath(); wet.forEach(w => path(w.z1)); ctx.fill();
      ctx.fillStyle = ZONE;
      ctx.font = '600 10px system-ui';
      const name = labelled.get(room), clear = p => pointInPolygon(p, room.points) && (Math.abs(p[0] - name[0]) * view.s > 60 || Math.abs(p[1] - name[1]) * view.s > 26);
      for (const { it } of wet) { // zone 2's label on a side with room for it, clear of the room's name
        const around = Array.from({ length: 16 }, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);
        const d = around.find(d => clear(add([it.x, it.y], d, itemExtent(it, d) + ZONE2 / 2)));
        label('Zone 1', [it.x, it.y + 12 / view.s], 0, ZONE);
        if (d) label('Zone 2', add([it.x, it.y], d, itemExtent(it, d) + ZONE2 / 2), 0, ZONE);
      }
      ctx.restore();
    }
  }

  // Blocked door swings and tight gaps, in red: the one picked in the side panel stands out.
  // app.checks: { list: what to show, hot: the picked one's key }
  function drawChecks(rooms) {
    drawZones(rooms);
    ctx.save();
    const { list, hot } = app.checks;
    for (const i of [...list.filter(c => c.key !== hot), ...list.filter(c => c.key === hot)]) {
      const on = i.key === hot;
      ctx.fillStyle = on ? RED + '59' : RED + '29';
      ctx.strokeStyle = on ? DEEP_RED : RED + '8c';
      ctx.lineWidth = on ? 2.5 : 1.5;
      ctx.beginPath(); path(i.shape || i.line, !!i.shape);
      if (i.shape) ctx.fill();
      ctx.stroke();
      if (!on) continue;
      const pts = (i.shape || i.line).map(toScreen), xs = pts.map(q => q[0]);
      ctx.font = '600 13px system-ui';
      const w = ctx.measureText(i.said).width + 18, x = clamp((Math.min(...xs) + Math.max(...xs)) / 2, w / 2 + 8, canvas.clientWidth - w / 2 - 8);
      const y = Math.max(22, Math.min(...pts.map(q => q[1])) - 22);
      ctx.fillStyle = '#b3261e';
      ctx.beginPath(); ctx.roundRect(x - w / 2, y - 13, w, 26, 6); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(i.said, x, y);
    }
    ctx.restore();
  }

  // A picture with its light and dark swapped and its colours kept: black lines on white turn white on black.
  // (Done with blending, as Safari can't do ctx.filter.)
  function darkened(img) {
    const out = document.createElement('canvas'), k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight)), g = out.getContext('2d');
    const w = (out.width = Math.max(1, Math.round(img.naturalWidth * k))), h = (out.height = Math.max(1, Math.round(img.naturalHeight * k)));
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    g.globalCompositeOperation = 'difference';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'color';
    g.drawImage(img, 0, 0, w, h);
    return out;
  }

  // The floor plan image being traced, if this floor has one.
  const images = new Map();
  function drawTrace() {
    const t = app.trace();
    if (!t) return;
    if (!images.has(t.imageId)) {
      images.set(t.imageId, null);
      getModel(t.imageId).then(rec => {
        if (!rec) return;
        const img = new Image();
        img.onload = () => { images.set(t.imageId, { img }); draw(); };
        img.src = URL.createObjectURL(new Blob([rec.data]));
      });
    }
    const known = images.get(t.imageId);
    if (!known) return;
    const { img } = known, shown = night ? (known.dark ??= darkened(img)) : img;
    const [x, y] = toScreen([t.x, t.y]);
    ctx.globalAlpha = t.opacity;
    ctx.drawImage(shown, x, y, img.naturalWidth * t.scale * view.s, img.naturalHeight * t.scale * view.s);
    ctx.globalAlpha = 1;
  }

  function drawOverlay() {
    ctx.font = '11px system-ui';
    ctx.strokeStyle = ACCENT;
    ctx.fillStyle = ACCENT;
    ctx.lineWidth = 2;

    if (app.tool === 'draw' && (cursor || draft.length)) {
      const pts = cursor ? [...draft, cursor] : draft;
      ctx.beginPath(); path(pts, false); ctx.stroke();
      for (const p of pts) { const [x, y] = toScreen(p); ctx.fillRect(x - 3, y - 3, 6, 6); }
      if (cursor && draft.length) {
        const last = draft.at(-1), ang = Math.round(norm360(deg(Math.atan2(last[1] - cursor[1], cursor[0] - last[0]))));
        const text = typed ? `${typed}…` : `${Math.round(dist(last, cursor))} · ${ang}°`;
        label(text, add(add(last, [(cursor[0] - last[0]) / 2, (cursor[1] - last[1]) / 2]), [0, -14 / view.s]), 0, ACCENT);
      }
      if (cursor && guide) {
        ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
        ctx.beginPath(); path([guide, cursor], false); ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (app.tool === 'rect' && cursor) {
      const a = rectStart || cursor, b = cursor;
      ctx.beginPath(); path([a, [b[0], a[1]], b, [a[0], b[1]]]); ctx.stroke();
      if (rectStart) {
        label(typed ? `${typed}…` : `${Math.round(Math.abs(b[0] - a[0]))} × ${Math.round(Math.abs(b[1] - a[1]))}`, add(b, [0, 16 / view.s]), 0, ACCENT);
      }
    }

    if (drag?.kind === 'newNote' && drag.moved) { // the arrow being drawn out
      ctx.save();
      ctx.strokeStyle = NOTE_EDGE; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      ctx.beginPath(); path([drag.p0, drag.p1], false); ctx.stroke();
      ctx.restore();
    }
    if (drag?.kind === 'marquee') {
      const [a, b] = [toScreen(drag.p0), toScreen(drag.p1)];
      ctx.save();
      ctx.fillStyle = '#1b5bd014'; ctx.strokeStyle = ACCENT; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      ctx.restore();
    }
    for (const g of guides) { // furniture lined up with furniture
      const [sx, sy] = toScreen(g.k ? [0, g.at] : [g.at, 0]);
      ctx.save();
      ctx.strokeStyle = '#d946ef'; ctx.lineWidth = 1; ctx.setLineDash([6, 4]);
      ctx.beginPath();
      if (g.k) { ctx.moveTo(0, sy); ctx.lineTo(canvas.clientWidth, sy); } else { ctx.moveTo(sx, 0); ctx.lineTo(sx, canvas.clientHeight); }
      ctx.stroke();
      ctx.restore();
    }
    if (ghost) {
      ctx.save();
      ctx.globalAlpha = ghost.room ? 0.9 : 0.35;
      drawItem(ghost.it, false);
      if (ghost.room && !BY_TYPE[ghost.it.type]?.wall) {
        ctx.strokeStyle = ACCENT; ctx.lineWidth = 2;
        ctx.beginPath(); path(itemCorners(ghost.it)); ctx.stroke();
      }
      ctx.restore();
    }
    if (app.scaleLine) {
      const a = app.scaleLine.a, b = app.scaleLine.b || (app.tool === 'scale' ? mouse : a);
      ctx.font = '600 12px system-ui';
      dimension(a, b, app.scaleLine.b ? 'How long?' : '', DEEP_RED);
    }
    if (app.tool === 'measure') {
      const a = measure?.a, b = measure?.b || cursor;
      if (cursor && !measure?.b) { const [x, y] = toScreen(cursor); ctx.strokeRect(x - 4, y - 4, 8, 8); }
      if (a && b) {
        ctx.font = '600 12px system-ui';
        dimension(a, b, `${Math.round(dist(a, b))} cm`, ORANGE);
        ctx.font = '11px system-ui';
        label(`↔ ${Math.round(Math.abs(b[0] - a[0]))}   ↕ ${Math.round(Math.abs(b[1] - a[1]))}`, add(b, [0, 16 / view.s]), 0, ORANGE);
      }
    }

    if ((app.tool === 'door' || app.tool === 'window') && mouse) {
      const hit = hitTest(mouse);
      if (hit?.w) {
        const width = app.tool === 'door' ? 83 : 120, T = hit.room.walls[hit.i].thickness;
        const u0 = clamp(hit.u - width / 2, 0, Math.max(0, hit.w.len - width));
        const a = add(hit.w.a, hit.w.d, u0), b = add(hit.w.a, hit.w.d, u0 + width);
        ctx.strokeStyle = ACCENT;
        ctx.beginPath(); path([a, b, add(b, hit.w.n, -T), add(a, hit.w.n, -T)]); ctx.stroke();
      }
    }
  }

  // North arrow in the top-right corner (site.north: degrees clockwise from the top of the plan to north).
  function compass(W) {
    const x = W - 34, y = 34, a = ((app.state.site?.north ?? 0) * Math.PI) / 180, tip = [Math.sin(a), -Math.cos(a)];
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = DIAL;
    ctx.strokeStyle = DIAL_EDGE;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.rotate(a);
    ctx.fillStyle = DEEP_RED;
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(5, 2); ctx.lineTo(-5, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = DIAL_TAIL;
    ctx.beginPath(); ctx.moveTo(0, 15); ctx.lineTo(5, 2); ctx.lineTo(-5, 2); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.font = '600 10px system-ui';
    ctx.fillStyle = DEEP_RED;
    ctx.fillText('N', x + tip[0] * 28, y + tip[1] * 28);
  }

  function draw() {
    const dpr = devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      if (size) { // keep the view centred when the pane resizes
        view.x -= (W - size[0]) / 2 / view.s;
        view.y -= (H - size[1]) / 2 / view.s;
      }
      size = [W, H];
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(W, H);
    showBar();
    const hint = app.tool === 'place' ? `${app.touch ? 'Tap' : 'Click'} the plan to place: ${app.placing.label}` : (app.touch ? TOUCH_HINTS : HINTS)[app.tool === 'draw' && draft.length ? 'drawing' : app.tool === 'rect' && rectStart ? 'recting' : app.tool];
    status.hidden = coords.hidden = !hint;
    if (hint && status.textContent !== hint) status.textContent = hint;
    coords.textContent = `${Math.round(mouse[0])}, ${Math.round(mouse[1])} cm`;
  }

  // Everything on the plan, W x H (css px) on the current ctx. forPrint leaves out the trace image,
  // tool overlays and selection.
  function paint(W, H, forPrint) {
    use(!!app.dark && !forPrint);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '11px system-ui';
    ctx.fillStyle = forPrint ? '#ffffff' : PAPER;
    ctx.fillRect(0, 0, W, H);
    if (!forPrint) drawTrace();
    if (!forPrint && ['draw', 'rect', 'measure'].includes(app.tool)) grid(W, H); // a grid while there's something to line up
    // the floor below, faintly, to trace upstairs walls over
    ctx.strokeStyle = BELOW;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    for (const r of bare ? [] : app.roomsBelow()) {
      ctx.beginPath(); path(r.points); path(roomOuter(r)); ctx.stroke();
      for (const st of r.items.filter(i => BY_TYPE[i.type]?.shape === 'stairs')) { ctx.beginPath(); path(itemCorners(st)); ctx.stroke(); }
    }
    ctx.setLineDash([]);
    const rooms = app.levelRooms(), links = linkWalls(rooms);
    rooms.forEach((r, i) => drawRoom(r, links[i], forPrint));
    const inWalls = itemsInWalls(rooms);
    if (bare) drawAllDims(rooms, links);
    // to write on: just the sockets, switches and lights
    const shown = r => itemsOf(r).filter(it => !bare || ELECTRICS.has(it.type));
    rooms.forEach(r => shown(r).forEach(it => drawItem(it, !bare && inWalls.has(it.id))));
    const swings = allSwings(rooms, links);
    rooms.forEach(r => drawRoomLabel(r, rooms.flatMap(shown), swings));
    drawNotes(forPrint);
    if (!forPrint) drawLengths(links);
    drawWallDims(links);
    if (app.checks && !forPrint) drawChecks(rooms);
    if (!forPrint) drawOverlay();
    compass(W);
  }

  // The current floor as an image for printing or saving: fitted, with a title and a scale bar.
  // Drawn at 2x so it's sharp; returns a canvas, or null if the floor is empty. outline: just the
  // walls, doors and windows, with every wall measured.
  function exportImage(title, outline) {
    const pts = app.levelRooms().flatMap(roomOuter);
    if (!pts.length) return null;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs) - 70, Math.max(...xs) + 70, Math.min(...ys) - 110, Math.max(...ys) + 90];
    const W = 1400, H = Math.round(Math.min(2000, Math.max(700, (W * (y1 - y0)) / (x1 - x0))));
    const saved = { ctx, view, sel: app.sel, scaleLine: app.scaleLine };
    const out = document.createElement('canvas');
    out.width = W * 2;
    out.height = H * 2;
    ctx = out.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const s = Math.min(W / (x1 - x0), H / (y1 - y0));
    view = { s, x: (x0 + x1) / 2 - W / 2 / s, y: (y0 + y1) / 2 - H / 2 / s };
    app.sel = null;
    app.scaleLine = null;
    bare = !!outline;
    try {
      paint(W, H, true);
      ctx.textAlign = 'left';
      ctx.fillStyle = TEXT;
      ctx.font = '600 20px system-ui';
      ctx.fillText(title, 24, 34);
      ctx.font = '12px system-ui';
      ctx.fillStyle = MUTED;
      ctx.fillText(outline ? 'All measurements in cm, inside each room' : 'All measurements in cm', 24, 56);
      // scale bar: the largest of 5, 2 or 1 m that fits in 200px
      const m = [5, 2, 1].find(k => k * 100 * s <= 200) || 1, len = m * 100 * s, bx = 24, by = H - 30;
      ctx.fillStyle = TEXT;
      ctx.fillRect(bx, by, len, 4);
      ctx.fillRect(bx, by - 6, 2, 16);
      ctx.fillRect(bx + len - 2, by - 6, 2, 16);
      ctx.fillText(`${m} m`, bx + len + 8, by + 3);
    } finally {
      Object.assign(app, { sel: saved.sel, scaleLine: saved.scaleLine });
      bare = false;
      ({ ctx, view } = saved);
    }
    return out;
  }

  new ResizeObserver(draw).observe(canvas);
  // Zoom to show the trace image (w x h cm, at the origin).
  function fitTrace(w, h) {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    view.s = clamp(Math.min(W / (w + 100), H / (h + 100)), 0.05, 20);
    view.x = w / 2 - W / 2 / view.s;
    view.y = h / 2 - H / 2 / view.s;
    draw();
  }

  return { draw, fit, reveal, fitTrace, key, cancel, exportImage, settle: it => settle(it, [it.x, it.y]) };
}
