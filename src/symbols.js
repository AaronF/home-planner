// Plan symbols: furniture seen from above, the way an architect draws it. Each is drawn in the piece's own
// space, in cm: x across, y from the back (-d/2) to the front (d/2), at whatever size the piece is.
import { BY_TYPE, curveOf, stepCount } from './furniture.js';

const TAU = 2 * Math.PI;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// '#rrggbb' mixed with white: 0 leaves it alone, 1 is white.
export function paler(hex, k) {
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + 255 * k).toString(16).padStart(2, '0')).join('');
}

// The pen: fills and strokes with whatever's set on the canvas. px: one screen pixel in cm, so details too
// small to see can be left out.
function pen(g, px) {
  const shape = (draw, fill) => {
    g.beginPath();
    draw();
    if (fill) { g.fillStyle = fill; g.fill(); }
    g.stroke();
  };
  return {
    box: (x, y, w, d, r = 0, fill) => w > 0 && d > 0 && shape(() => g.roundRect(x, y, w, d, Array.isArray(r) ? r : clamp(r, 0, Math.min(w, d) / 2)), fill), // (r: or each corner's, from the back left round)
    oval: (x, y, rx, ry, fill, turn = 0) => shape(() => g.ellipse(x, y, Math.max(rx, px), Math.max(ry, px), turn, 0, TAU), fill),
    lines: (...ls) => shape(() => ls.forEach(([x0, y0, x1, y1]) => { g.moveTo(x0, y0); g.lineTo(x1, y1); })),
  };
}

// it: the piece. c: { main, soft (a second tone), wet (inside a bath or basin), dark }
const SYMBOLS = {
  sofa(p, it, c) {
    const { w, d } = it, X = -w / 2, Y = -d / 2, arm = Math.min(18, w * 0.15), back = Math.min(24, d * 0.27), n = clamp(Math.round((w - 2 * arm) / 60), 1, 6), cw = (w - 2 * arm) / n;
    p.box(X, Y, w, d, 10, c.soft);
    for (let i = 0; i < n; i++) p.box(X + arm + i * cw, Y + back, cw, d - back - 4, 6, c.main);
  },
  bed(p, it, c) {
    const { w, d } = it, X = -w / 2, Y = -d / 2, n = w >= 120 ? 2 : 1, gap = Math.min(10, w * 0.08), pw = (w - gap * (n + 1)) / n;
    p.box(X, Y, w, d, 5, c.main);
    for (let i = 0; i < n; i++) p.box(X + gap + i * (pw + gap), Y + d * 0.06, pw, d * 0.17, 8, c.white);
    p.lines([X, Y + d * 0.3, -X, Y + d * 0.3], [X, Y + d * 0.39, -X, Y + d * 0.39]); // the turned-down cover
  },
  chair(p, it, c) {
    const { w, d } = it, X = -w / 2, Y = -d / 2, b = Math.min(10, d * 0.2);
    p.box(X + 1, Y + b * 0.6, w - 2, d - b * 0.6, 8, c.main);
    p.box(X + 1, Y, w - 2, b, 5, c.soft);
  },
  table: (p, it, c) => p.box(-it.w / 2, -it.d / 2, it.w, it.d, 5, c.main),
  roundtable: (p, it, c) => p.oval(0, 0, it.w / 2, it.d / 2, c.main),
  // doors or drawers: a line just inside the front
  cabinet(p, it, c) {
    const { w, d } = it, X = -w / 2, Y = -d / 2;
    p.box(X, Y, w, d, 1, c.main);
    if (it.type === 'wardrobe') { // the rail, with clothes on it
      const n = Math.max(3, Math.round((w - 16) / 12)), step = (w - 16) / n;
      p.lines([X + 5, 0, -X - 5, 0], ...Array.from({ length: n }, (_, i) => [X + 8 + (i + 0.5) * step, -d * 0.3, X + 8 + (i + 0.5) * step, d * 0.3]));
    } else if (it.type === 'fridge') p.lines([X, Y, -X, -Y], [-X, Y, X, -Y]);
    else p.lines([X, -Y - Math.min(4, d * 0.15), -X, -Y - Math.min(4, d * 0.15)]);
  },
  bookcase(p, it, c) {
    const { w, d } = it, X = -w / 2, Y = -d / 2;
    p.box(X, Y, w, d, 1, c.main);
    p.lines([X, Y + d * 0.35, -X, Y + d * 0.35]);
  },
  tv(p, it, c, g) { g.setLineDash([]); p.box(-it.w / 2, -it.d / 2, it.w, it.d, 1, c.dark); },
  monitor(p, it, c) {
    p.oval(0, 0, it.w * 0.18, it.d * 0.4, c.main);
    p.box(-it.w / 2, -1.5, it.w, 3, 1, c.dark);
  },
  laptop(p, it, c) {
    p.box(-it.w / 2, -it.d / 2, it.w, it.d, 1.5, c.main);
    p.lines([-it.w / 2, -it.d / 2 + 2, it.w / 2, -it.d / 2 + 2]);
  },
  plant(p, it, c) {
    const r = Math.min(it.w, it.d) / 2;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      p.oval(r * 0.5 * Math.cos(a), r * 0.5 * Math.sin(a), r * 0.52, r * 0.28, c.main, a);
    }
  },
  lamp(p, it, c) {
    p.oval(0, 0, it.w / 2, it.d / 2, c.main);
    p.oval(0, 0, it.w * 0.15, it.d * 0.15, c.soft);
  },
  stairs(p, it, c) { // a line per tread, and an arrow going up
    const { w, d } = it, n = stepCount(it.h), a = Math.min(10, w / 5);
    p.box(-w / 2, -d / 2, w, d, 0, c.main);
    p.lines(...Array.from({ length: n - 1 }, (_, i) => [-w / 2, d / 2 - ((i + 1) * d) / n, w / 2, d / 2 - ((i + 1) * d) / n]),
      [0, d / 2 - 6, 0, -d / 2 + 8], [0, -d / 2 + 8, -a, -d / 2 + 8 + a * 1.4], [0, -d / 2 + 8, a, -d / 2 + 8 + a * 1.4]);
  },
  bath(p, it, c) { // the taps are at one end of the long side
    const { w, d } = it, long = w >= d, e = Math.min(9, Math.min(w, d) * 0.13);
    p.box(-w / 2, -d / 2, w, d, 4, c.main);
    p.box(-w / 2 + e, -d / 2 + e, w - 2 * e, d - 2 * e, 24, c.wet);
    p.oval(long ? -w / 2 + 26 : 0, long ? 0 : -d / 2 + 26, 4, 4);
  },
  toilet(p, it, c) {
    const { w, d } = it, tank = Math.min(18, d * 0.28);
    p.box(-w / 2, -d / 2, w, tank, 3, c.main);
    p.oval(0, -d / 2 + tank + (d - tank) / 2, w * 0.45, (d - tank) / 2, c.white);
  },
  basin(p, it, c) {
    p.box(-it.w / 2, -it.d / 2, it.w, it.d, 6, c.main);
    p.oval(0, it.d * 0.09, it.w * 0.36, it.d * 0.31, c.wet);
    p.oval(0, -it.d / 2 + it.d * 0.15, 2.5, 2.5);
  },
  sinkunit(p, it, c) { // (the bowl is where the 3D shape has it)
    const w = Math.min(it.w - 16, 50);
    p.box(-it.w / 2, -it.d / 2, it.w, it.d, 0, c.main);
    p.box(-w / 2, -it.d / 2 + 12, w, it.d - 16, 6, c.wet);
    p.oval(0, -it.d / 2 + 7, 2.5, 2.5);
  },
  vanity(p, it, c) {
    const w = Math.min(it.w - 16, 44);
    p.box(-it.w / 2, -it.d / 2, it.w, it.d, 2, c.main);
    p.oval(0, 3.5, w / 2, (it.d - 17) / 2, c.wet);
    p.oval(0, -it.d / 2 + 7, 2.5, 2.5);
  },
  hobunit(p, it, c) {
    const hw = Math.min(it.w - 4, 58) / 2, zm = -it.d / 2 + 5 + Math.min(it.d - 8, 51) / 2;
    p.box(-it.w / 2, -it.d / 2, it.w, it.d, 0, c.main);
    for (const [x, y, r] of [[-hw / 2, zm - 12, 9], [hw / 2, zm - 12, 7], [-hw / 2, zm + 12, 7], [hw / 2, zm + 12, 9]]) p.oval(x, y, r, r);
  },
  washer(p, it, c) {
    p.box(-it.w / 2, -it.d / 2, it.w, it.d, 2, c.main);
    p.oval(0, 0, it.w * 0.3, it.w * 0.3, c.wet);
  },
  tray(p, it, c) {
    const X = it.w / 2, Y = it.d / 2;
    p.box(-X, -Y, it.w, it.d, 2, c.wet);
    p.lines([-X, -Y, X, Y], [X, -Y, -X, Y]);
    p.oval(0, 0, 6, 6, c.wet);
  },
  enclosure(p, it, c) {
    if (!(it.curved ?? BY_TYPE[it.type].curved)) return SYMBOLS.tray(p, it, c);
    const X = it.w / 2, Y = it.d / 2, r = curveOf(it.w, it.d), in45 = r * (1 - Math.SQRT1_2);
    p.box(-X, -Y, it.w, it.d, [2, 2, r, 2], c.wet);
    p.lines([-X, -Y, X - in45, Y - in45], [X, -Y, -X, Y]);
    p.oval(0, 0, 6, 6, c.wet);
  },
  radiator(p, it, c) {
    const n = Math.max(2, Math.round(it.w / 8));
    p.box(-it.w / 2, -it.d / 2, it.w, it.d, 1, c.main);
    p.lines(...Array.from({ length: n - 1 }, (_, i) => [-it.w / 2 + ((i + 1) * it.w) / n, -it.d / 2, -it.w / 2 + ((i + 1) * it.w) / n, it.d / 2]));
  },
  fireplace(p, it, c) {
    p.box(-it.w / 2, -it.d / 2, it.w, it.d, 0, c.main);
    p.box(-it.w * 0.28, -it.d * 0.1, it.w * 0.56, it.d * 0.6, 0, c.soft);
  },
  light(p, it, c) { // the usual ceiling light: a cross in a circle
    const rx = it.w / 2, ry = it.d / 2, k = Math.SQRT1_2;
    p.oval(0, 0, rx, ry, c.main);
    p.lines([-rx * k, -ry * k, rx * k, ry * k], [rx * k, -ry * k, -rx * k, ry * k]);
  },
};
Object.assign(SYMBOLS, { drawers: SYMBOLS.cabinet, ovenhousing: SYMBOLS.cabinet, columns: SYMBOLS.radiator, pendant: SYMBOLS.light, flush: SYMBOLS.light });

// Draw it at the origin of g, which is set up in cm. Returns whether it's a symbol people will recognise
// (otherwise it's a plain outline, and could do with its name on).
export function drawSymbol(g, it, def, px) {
  const tint = it.type === 'model' ? '#c6cacf' : it.colour;
  const c = { main: paler(tint, 0.72), soft: paler(tint, 0.5), wet: '#f3f8fb', white: '#ffffff', dark: '#34383c' };
  const p = pen(g, px), draw = SYMBOLS[def?.shape];
  if (draw) draw(p, it, c, g);
  else if (def?.round) p.oval(0, 0, it.w / 2, it.d / 2, c.main);
  else p.box(-it.w / 2, -it.d / 2, it.w, it.d, 1, c.main);
  return !!draw;
}
