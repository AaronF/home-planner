// Patterns drawn on canvases, for the 3D view (as textures) and the plan (rugs). Most are greyscale
// and get tinted by the colour chosen; rugs are drawn in their own two colours.

// Small seeded random numbers, so a texture looks the same every time it's drawn (mulberry32).
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const grey = v => `rgb(${v * 255},${v * 255},${v * 255})`;

// Speckle: tiny dots of lighter and darker over the whole canvas (fibres, stone, pile).
function speckle(g, N, r, n, spread, size = 1) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * spread})` : `rgba(255,255,255,${r() * spread})`;
    g.fillRect(r() * N, r() * N, size, size);
  }
}

// One board or block of wood, x/y/w/h in px, grain along its length. Wraps round the canvas edges.
function board(g, N, r, x, y, w, h) {
  const along = w >= h, len = along ? w : h, across = along ? h : w, seed = (r() * 1e9) | 0;
  const draw = (ox, oy) => { // the same board each time it's drawn (once more at an edge it wraps over)
    r = rng(seed);
    g.save();
    g.translate(x + ox, y + oy);
    if (!along) { g.rotate(Math.PI / 2); g.translate(0, -across); }
    g.beginPath(); g.rect(0, 0, len, across); g.clip();
    g.fillStyle = grey(0.8 + r() * 0.16);
    g.fillRect(0, 0, len, across);
    // grain: long faint lines, gently wavy
    for (let k = 0; k < across * 0.8; k++) {
      const y0 = r() * across, amp = 0.5 + r() * 2.5, f = (2 + r() * 4) / len * Math.PI * 2, ph = r() * 7;
      g.strokeStyle = `rgba(${r() < 0.7 ? '60,40,20' : '255,255,255'},${0.04 + r() * 0.09})`;
      g.lineWidth = 0.5 + r() * 1.2;
      g.beginPath();
      for (let s = 0; s <= len; s += 8) g.lineTo(s, y0 + Math.sin(s * f + ph) * amp);
      g.stroke();
    }
    if (r() < 0.25) { // a knot
      const kx = r() * len, ky = across * (0.3 + r() * 0.4);
      for (let k = 4; k > 0; k--) {
        g.strokeStyle = `rgba(60,40,20,${0.08 + 0.05 * (4 - k)})`;
        g.lineWidth = 1;
        g.beginPath(); g.ellipse(kx, ky, k * 3.2, k * 1.4, 0, 0, 7); g.stroke();
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.28)'; // the joint
    g.fillRect(0, across - 1.5, len, 1.5);
    g.fillRect(len - 1.5, 0, 1.5, across);
    g.restore();
  };
  for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox < N && x + ox + w > 0 && y + oy < N && y + oy + h > 0) draw(ox, oy);
}

// size: metres one copy of the texture covers; N: canvas size in px.
export const TEXTURES = {
  // floors
  wood: { size: 1.6, N: 1024, draw(g, N, r) { // boards 20 cm wide, ends staggered
    const row = N / 8;
    for (let j = 0; j < 8; j++) {
      const start = r() * N;
      for (let x = 0, len; x < N; x += len) {
        len = N * (0.35 + r() * 0.5);
        if (N - x - len < N * 0.15) len = N - x; // no slivers: the row ends where it began
        board(g, N, r, start + x, j * row, len, row);
      }
    }
  } },
  herringbone: { size: 0.8, N: 1024, draw(g, N, r) { // 10 x 40 cm blocks: the pattern repeats every two block lengths
    const W = N / 8, L = N / 2;
    for (let i = 0; i < 8; i++) { // stepping diagonally covers every block once
      board(g, N, r, i * W, i * W, L, W);
      board(g, N, r, i * W, (i + 1) * W, W, L);
    }
  } },
  tile: { size: 1.2, N: 512, draw(g, N, r) { tiles(g, N, r, 4); } }, // 30 cm
  largetile: { size: 1.2, N: 512, draw(g, N, r) { tiles(g, N, r, 2); } }, // 60 cm
  checker: { size: 0.5, N: 256, draw(g, N, r) { // 25 cm black and white
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = grey((i + j) % 2 ? 0.2 : 0.97);
      g.fillRect(i * N / 2, j * N / 2, N / 2, N / 2);
    }
    speckle(g, N, r, 3000, 0.08);
    g.fillStyle = 'rgba(128,128,128,0.6)';
    for (let i = 0; i < 2; i++) { g.fillRect(i * N / 2, 0, 2, N); g.fillRect(0, i * N / 2, N, 2); }
  } },
  carpet: { size: 0.5, N: 256, draw(g, N, r) { g.fillStyle = grey(0.9); g.fillRect(0, 0, N, N); speckle(g, N, r, 30000, 0.18, 1.5); } },
  // furniture
  grain: { size: 0.8, N: 512, draw(g, N, r) { // one long board's worth of grain, no joints
    g.fillStyle = grey(0.9); g.fillRect(0, 0, N, N);
    for (let k = 0; k < 260; k++) {
      const y0 = r() * N, amp = 1 + r() * 4, f = Math.round(1 + r() * 3) * Math.PI * 2 / N, ph = r() * 7;
      g.strokeStyle = `rgba(${r() < 0.75 ? '60,40,20' : '255,255,255'},${0.03 + r() * 0.08})`;
      g.lineWidth = 0.5 + r() * 1.5;
      g.beginPath();
      for (let s = 0; s <= N; s += 8) g.lineTo(s, y0 + Math.sin(s * f + ph) * amp);
      g.stroke();
    }
  } },
  weave: { size: 0.06, N: 128, draw(g, N, r) { // threads going over and under
    const c = N / 16;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
      const over = (i + j) % 2, x = i * c, y = j * c;
      g.fillStyle = grey(over ? 0.95 : 0.84);
      g.fillRect(x, y, c, c);
      g.fillStyle = 'rgba(0,0,0,0.08)';
      if (over) g.fillRect(x, y + c - 1, c, 1); else g.fillRect(x + c - 1, y, 1, c);
    }
    speckle(g, N, r, 1500, 0.1);
  } },
  pile: { size: 0.3, N: 256, draw(g, N, r) { g.fillStyle = grey(0.92); g.fillRect(0, 0, N, N); speckle(g, N, r, 25000, 0.15, 1.5); } },
  speckle: { size: 0.5, N: 512, draw(g, N, r) { // quartz, granite, laminate, concrete
    g.fillStyle = grey(0.93); g.fillRect(0, 0, N, N);
    speckle(g, N, r, 20000, 0.25, 1.5);
    speckle(g, N, r, 600, 0.5, 2.5);
  } },
  marble: { size: 2, N: 1024, draw(g, N, r) { // soft grey veins wandering across
    g.fillStyle = grey(0.97); g.fillRect(0, 0, N, N);
    for (let k = 0; k < 14; k++) {
      let x = r() * N, y = 0, a = Math.PI / 2 + (r() - 0.5);
      g.strokeStyle = `rgba(70,70,75,${0.06 + r() * 0.16})`;
      g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath(); g.moveTo(x, y);
      while (y < N) { a += (r() - 0.5) * 0.5; x += Math.cos(a) * 6; y += Math.abs(Math.sin(a)) * 6 + 1; g.lineTo(x, y); }
      g.stroke();
    }
    speckle(g, N, r, 8000, 0.04, 2);
  } },
};
function tiles(g, N, r, n) { // n x n tiles with a little variation, grout lines
  const s = N / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = grey(0.9 + r() * 0.08); g.fillRect(i * s, j * s, s, s); }
  speckle(g, N, r, N * 10, 0.05);
  g.fillStyle = 'rgba(0,0,0,0.2)';
  for (let i = 0; i < n; i++) { g.fillRect(i * s, 0, 2, N); g.fillRect(0, i * s, N, 2); }
}

const drawn = new Map();
export function textureCanvas(name) {
  if (!drawn.has(name)) {
    const t = TEXTURES[name], c = document.createElement('canvas');
    c.width = c.height = t.N;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, t.N, t.N);
    t.draw(g, t.N, rng(name.length * 7919 + name.charCodeAt(0)));
    drawn.set(name, c);
  }
  return drawn.get(name);
}

// ---- rugs: a whole rug in its own colours (a = background, b = pattern), at its own proportions ----
export const RUG_PATTERNS = { plain: 'Plain', border: 'Border', stripes: 'Stripes', diamond: 'Diamonds', trellis: 'Trellis', medallion: 'Traditional' };
export const RUG_COLOUR2 = '#6b2b2b'; // the pattern colour until one's chosen

const rugs = new Map();
// aspect: depth / width; round: a circular rug (patterns follow the circle)
export function rugCanvas(pattern, a, b, aspect, round) {
  const key = `${pattern}${a}${b}${aspect.toFixed(2)}${round}`;
  if (rugs.has(key)) return rugs.get(key);
  const W = 512, H = round ? 512 : Math.max(64, Math.round(512 * aspect)), c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'), r = rng(7), m = Math.min(W, H);
  g.fillStyle = a;
  g.fillRect(0, 0, W, H);
  g.fillStyle = g.strokeStyle = b;
  const frame = (inset, width) => { // a band round the edge
    g.lineWidth = width;
    g.beginPath();
    if (round) g.arc(W / 2, H / 2, W / 2 - inset - width / 2, 0, 7);
    else g.rect(inset + width / 2, inset + width / 2, W - 2 * inset - width, H - 2 * inset - width);
    g.stroke();
  };
  if (pattern === 'border') { frame(m * 0.05, m * 0.06); frame(m * 0.14, m * 0.012); }
  else if (pattern === 'stripes') {
    const n = 9, s = W / n;
    for (let i = 1; i < n; i += 2) g.fillRect(i * s, 0, s * (i % 4 === 1 ? 1 : 0.4), H);
  } else if (pattern === 'diamond' || pattern === 'trellis') {
    const s = m / 4;
    g.lineWidth = m * (pattern === 'diamond' ? 0.025 : 0.018);
    for (let x = -H; x < W + H; x += s) {
      g.beginPath();
      if (pattern === 'diamond') { g.moveTo(x, 0); g.lineTo(x + H, H); g.moveTo(x, 0); g.lineTo(x - H, H); }
      else for (let y = 0; y <= H + s; y += s) { // rounded lattice: arcs bulging alternately
        g.moveTo(x, y);
        g.quadraticCurveTo(x + s * 0.5, y + s * 0.5, x, y + s);
        g.moveTo(x, y);
        g.quadraticCurveTo(x - s * 0.5, y + s * 0.5, x, y + s);
      }
      g.stroke();
    }
    frame(0, m * 0.04);
  } else if (pattern === 'medallion') {
    frame(m * 0.04, m * 0.07);
    frame(m * 0.14, m * 0.01);
    g.save();
    g.translate(W / 2, H / 2);
    for (const [k, colour] of [[0.32, b], [0.22, a], [0.12, b]]) {
      g.fillStyle = colour;
      g.beginPath();
      if (round) g.arc(0, 0, m * k, 0, 7);
      else { g.moveTo(0, -H * k); g.lineTo(W * k * 0.7, 0); g.lineTo(0, H * k); g.lineTo(-W * k * 0.7, 0); g.closePath(); }
      g.fill();
    }
    g.restore();
  }
  // pile: the weave catches the light a little unevenly
  for (let i = 0; i < W * H / 6; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.12})` : `rgba(255,255,255,${r() * 0.1})`;
    g.fillRect(r() * W, r() * H, 1.5, 1.5);
  }
  rugs.set(key, c);
  return c;
}
