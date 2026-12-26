// One wall drawn flat, as you'd see it standing in the room (an elevation): its doors and windows, what
// stands against it, and every socket, switch and wall light measured from the corner and the floor.
// Bathroom zones show on walls beside a bath or shower. Returns a canvas, for showing and printing.
import { itemCorners, itemExtent, linkWalls, resolveOpening, wallInfo } from './geom.js';
import { BY_TYPE, ELECTRICS } from './furniture.js';
import { SOCKET_CLEAR, ZONE_TOP, distToPolygon, wetAreas, zoneAt } from './electrics.js';

const NEAR = 25; // furniture this close to the wall (cm) shows on it
const LIGHT = { INK: '#1d2023', LINE: '#34383c', DIM: '#7b838a', PAPER: '#ffffff', WALL: '#f4f5f6', SKIRTING: '#c3c8cc', GLASS: '#e6eef3', SMALL: '#5a6167', NAME: '#4a5157', DOTS: '#b4babf', ZONE: '#1d4ed8', RED: '#b91c1c' };
const DARK = { INK: '#e9ebed', LINE: '#9aa2aa', DIM: '#8d959c', PAPER: '#1c1e21', WALL: '#2b2f33', SKIRTING: '#5b6268', GLASS: '#2c3b46', SMALL: '#a4abb2', NAME: '#d5d9dc', DOTS: '#5b6268', ZONE: '#9dbdff', RED: '#ff8f85' };

// dark: to look at in dark mode; what's printed or saved is always light.
export function elevationImage(room, i, rooms, dark) {
  const { INK, LINE, DIM, PAPER, WALL, SKIRTING, GLASS, SMALL, NAME, DOTS, ZONE, RED } = dark ? DARK : LIGHT;
  const w = wallInfo(room.points)[i], wall = room.walls[i], H = room.height, link = linkWalls(rooms)[rooms.indexOf(room)][i];
  // from inside, the wall's start is on the left, unless the room was drawn the other way round
  const flip = w.n[1] * w.d[0] - w.n[0] * w.d[1] < 0;
  const L = 100, R = 70, T = 150, B = 170, s = Math.min((1400 - L - R) / w.len, 600 / H);
  const W = Math.max(1150, Math.ceil(L + R + w.len * s)), HT = Math.round(T + H * s + B); // short walls: no wide empty margin
  const X = u => L + (flip ? w.len - u : u) * s, Y = v => T + (H - v) * s;
  const out = document.createElement('canvas');
  out.width = W * 2;
  out.height = HT * 2;
  const g = out.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, HT);
  const text = (t, x, y, { font = '11px system-ui', colour = INK, align = 'center', angle = 0 } = {}) => {
    g.save(); g.translate(x, y); g.rotate(angle);
    g.font = font; g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'middle';
    g.fillText(t, 0, 0);
    g.restore();
  };
  const line = (x0, y0, x1, y1, colour = DIM, width = 1) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  // dimension lines with end ticks: across (label above) and up (label to the right)
  const across = (x0, x1, y, t) => {
    if (Math.abs(x1 - x0) < 1) return;
    line(x0, y, x1, y); line(x0, y - 5, x0, y + 5); line(x1, y - 5, x1, y + 5);
    if (Math.abs(x1 - x0) > 16) text(t, (x0 + x1) / 2, y - 9, { font: '600 11px system-ui' });
  };
  const up = (x, y0, y1, t) => { line(x, y0, x, y1); line(x - 4, y0, x + 4, y0); line(x - 4, y1, x + 4, y1); text(t, x + 5, (y0 + y1) / 2, { font: '600 11px system-ui', align: 'left' }); };

  text(`${room.name}: wall ${i + 1} of ${room.walls.length}`, 24, 34, { font: '600 20px system-ui', align: 'left' });
  text(`${Math.round(w.len)} cm long, ${H} cm high, seen from inside the room. Sockets, switches and wall lights are measured to their middle, from the left-hand corner and from the floor.`, 24, 58, { font: '12px system-ui', colour: SMALL, align: 'left' });

  // where along the wall each bathroom zone (and the 3 m no-socket area) reaches it
  const wet = wetAreas(room), runs = test => {
    const out = [];
    for (let u = 0; u <= w.len; u += 2) {
      const q = [w.a[0] + w.d[0] * u + w.n[0], w.a[1] + w.d[1] * u + w.n[1]], on = test(q), last = out.at(-1);
      if (on && last && last[1] >= u - 1) last[1] = Math.min(u + 1, w.len); else if (on) out.push([Math.max(0, u - 1), Math.min(u + 1, w.len)]); // each sample stands for 2 cm
    }
    return out;
  };
  const zone2 = wet.length ? runs(q => zoneAt(wet, q, 0) === 2) : [], zone1 = wet.length ? runs(q => zoneAt(wet, q, 0) === 1) : [];
  const noSockets = wet.length ? runs(q => Math.min(...wet.map(z => distToPolygon(q, z.z1))) < SOCKET_CLEAR) : [];

  // the wall, skirting and dado
  g.fillStyle = WALL;
  g.fillRect(X(0) < X(w.len) ? X(0) : X(w.len), Y(H), w.len * s, H * s);
  if (wall.skirting.on) line(X(0), Y(wall.skirting.height), X(w.len), Y(wall.skirting.height), SKIRTING);
  if (wall.dado.on) { g.setLineDash([6, 4]); line(X(0), Y(wall.dado.height), X(w.len), Y(wall.dado.height), DIM); g.setLineDash([]); }
  g.strokeStyle = LINE;
  g.lineWidth = 2;
  g.strokeRect(Math.min(X(0), X(w.len)), Y(H), w.len * s, H * s);

  // doors and windows (also ones put in from the room on the other side)
  const cuts = [0, w.len];
  for (const op of link.openings) {
    const o = resolveOpening(op, w.len, H), x0 = Math.min(X(o.u0), X(o.u1)), x1 = Math.max(X(o.u0), X(o.u1));
    cuts.push(o.u0, o.u1);
    g.fillStyle = op.type === 'window' ? GLASS : PAPER;
    g.fillRect(x0, Y(o.v1), x1 - x0, (o.v1 - o.v0) * s);
    g.strokeStyle = LINE; g.lineWidth = 1.5;
    g.strokeRect(x0, Y(o.v1), x1 - x0, (o.v1 - o.v0) * s);
    if (op.type === 'window') line((x0 + x1) / 2, Y(o.v1), (x0 + x1) / 2, Y(o.v0), LINE);
    text(`${op.type === 'window' ? 'Window' : 'Door'} ${Math.round(o.u1 - o.u0)} × ${Math.round(o.v1 - o.v0)}${op.type === 'window' ? `, sill ${Math.round(o.v0)}` : ''}`, (x0 + x1) / 2, Y((o.v0 + o.v1) / 2), { colour: SMALL });
  }

  // bathroom zones, see-through over whatever's against the wall
  function zones() {
    for (const [runs, colour, name] of [[zone2, '#2563eb1f', 'Zone 2'], [zone1, '#2563eb40', 'Zone 1']]) {
      for (const [u0, u1] of runs) {
        g.fillStyle = colour;
        const x0 = Math.min(X(u0), X(u1)), x1 = Math.max(X(u0), X(u1));
        g.fillRect(x0, Y(ZONE_TOP), x1 - x0, ZONE_TOP * s);
        if (x1 - x0 > 50) text(name, (x0 + x1) / 2, Y(ZONE_TOP) + 12, { font: '600 11px system-ui', colour: ZONE });
      }
    }
    if (zone1.length || zone2.length) { g.setLineDash([6, 4]); line(X(0), Y(ZONE_TOP), X(w.len), Y(ZONE_TOP), ZONE); g.setLineDash([]); text(`${ZONE_TOP} cm: top of the zones`, X(flip ? w.len : 0) + 6, Y(ZONE_TOP) - 8, { colour: ZONE, align: 'left' }); }
  }

  // what stands against the wall: its outline from the side we're looking at, nearest drawn last
  const near = [];
  for (const it of room.items) {
    const def = BY_TYPE[it.type];
    if (def?.roof || def?.ceiling || def?.shape === 'rug') continue;
    const rx = it.x - w.a[0], ry = it.y - w.a[1], depth = rx * w.n[0] + ry * w.n[1], gap = depth - itemExtent(it, w.n);
    if (depth < 0 || gap > NEAR) continue;
    const us = itemCorners(it).map(([x, y]) => (x - w.a[0]) * w.d[0] + (y - w.a[1]) * w.d[1]);
    const u0 = Math.max(0, Math.min(...us)), u1 = Math.min(w.len, Math.max(...us));
    if (u1 - u0 > 0.5) near.push({ it, def, gap, u0, u1, electric: ELECTRICS.has(it.type) });
  }
  near.sort((a, b) => a.electric - b.electric || b.gap - a.gap); // sockets and switches over the furniture
  const wired = [];
  let zonesDrawn = false;
  for (const { it, def, u0, u1, electric } of near) {
    const top = (it.elev || 0) + it.h + (def.worktop && def.shape !== 'worktop' ? 4 : 0); // units: up to the top of the worktop
    const x0 = Math.min(X(u0), X(u1)), x1 = Math.max(X(u0), X(u1)), y0 = Y(top), y1 = Y(it.elev || 0);
    if (electric && !zonesDrawn) { zones(); zonesDrawn = true; } // over the furniture, under the sockets
    if (electric) {
      g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 1.5;
      g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      const n = def.shape === 'socket' || def.shape === 'switch' ? Math.max(1, Math.round(it.w / 8)) : 0;
      for (let k = 0; k < n; k++) { const cx = x0 + ((k + 0.5) * (x1 - x0)) / n, cy = (y0 + y1) / 2; g.strokeRect(cx - 2.5, cy - 3, 5, 6); }
      text(it.name, (x0 + x1) / 2, y0 - 9, { font: '10px system-ui' });
      wired.push({ x: (x0 + x1) / 2, right: x1, mid: (it.elev || 0) + it.h / 2 });
    } else {
      g.fillStyle = it.colour + '55'; g.strokeStyle = DIM; g.lineWidth = 1;
      g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      if (x1 - x0 > it.name.length * 6 && y1 - y0 > 14) text(it.name, (x0 + x1) / 2, (y0 + y1) / 2, { colour: NAME });
    }
  }

  if (!zonesDrawn) zones();

  // measurements: sockets and switches along the top and up from the floor; doors and windows,
  // then the whole wall, along the bottom; the height up the left
  const left = Math.min(X(0), X(w.len)), right = Math.max(X(0), X(w.len));
  const xs = [left, ...wired.map(e => e.x).sort((a, b) => a - b), right];
  if (wired.length) for (let k = 0; k < xs.length - 1; k++) across(xs[k], xs[k + 1], T - 30, `${Math.round((xs[k + 1] - xs[k]) / s)}`);
  for (const e of wired) { g.setLineDash([2, 3]); line(e.x, T - 30, e.x, Y(e.mid), DOTS); g.setLineDash([]); up(e.right + 7, Y(0), Y(e.mid), `${Math.round(e.mid)}`); }
  const us = [...new Set(cuts.map(u => Math.round(u * 10) / 10))].map(X).sort((a, b) => a - b);
  if (us.length > 2) for (let k = 0; k < us.length - 1; k++) across(us[k], us[k + 1], Y(0) + 34, `${Math.round((us[k + 1] - us[k]) / s)}`);
  across(left, right, Y(0) + 64, `${Math.round(w.len)}`);
  up(left - 40, Y(0), Y(H), `${H}`);
  for (const [u0, u1] of noSockets) { // the 3 m rule, as a red bar under the floor line
    const x0 = Math.min(X(u0), X(u1)), x1 = Math.max(X(u0), X(u1));
    g.fillStyle = '#dc262640';
    g.fillRect(x0, Y(0) + 6, x1 - x0, 6);
    if (x1 - x0 > 160) text('no sockets: within 3 m of the bath or shower', (x0 + x1) / 2, Y(0) + 20, { colour: RED, font: '10px system-ui' });
  }
  // floor line and scale bar
  line(left - 20, Y(0), right + 20, Y(0), LINE, 2);
  const m = [2, 1, 0.5].find(k => k * 100 * s <= 200) || 0.5, len = m * 100 * s, by = HT - 30;
  g.fillStyle = INK;
  g.fillRect(24, by, len, 4); g.fillRect(24, by - 6, 2, 16); g.fillRect(24 + len - 2, by - 6, 2, 16);
  text(m >= 1 ? `${m} m` : `${m * 100} cm`, 24 + len + 8, by + 2, { font: '12px system-ui', align: 'left' });
  return out;
}
