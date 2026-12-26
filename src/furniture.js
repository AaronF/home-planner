// Furniture catalogue and the simple shapes each item is built from.
// Sizes are w (side to side) × d (front to back) × h, in cm. Typical UK sizes.

export const CATALOGUE = [
  ['Living', [
    { type: 'sofa3', label: 'Sofa (3 seat)', shape: 'sofa', w: 210, d: 92, h: 85, colour: '#8b8f94' },
    { type: 'sofa2', label: 'Sofa (2 seat)', shape: 'sofa', w: 165, d: 92, h: 85, colour: '#8b8f94' },
    { type: 'armchair', label: 'Armchair', shape: 'sofa', w: 85, d: 85, h: 85, colour: '#b9a58a' },
    { type: 'coffee', label: 'Coffee table', shape: 'table', w: 110, d: 60, h: 45, colour: '#b48a5f' },
    { type: 'side', label: 'Side table', shape: 'table', w: 50, d: 50, h: 55, colour: '#b48a5f' },
    { type: 'tvunit', label: 'TV unit', shape: 'cabinet', w: 160, d: 40, h: 50, colour: '#e9e5dd', doors: 3 },
    { type: 'tv', label: 'TV (55")', shape: 'tv', w: 123, d: 6, h: 71, colour: '#1c1c1e', elev: 55 },
    { type: 'rug', label: 'Rug', shape: 'rug', w: 200, d: 140, h: 1, colour: '#cbbfa8', rug: true },
    { type: 'roundrug', label: 'Round rug', shape: 'rug', w: 160, d: 160, h: 1, colour: '#cbbfa8', rug: true, round: true },
    { type: 'lamp', label: 'Floor lamp', shape: 'lamp', w: 40, d: 40, h: 160, colour: '#efe8da', round: true, light: true },
    { type: 'plant', label: 'Plant', shape: 'plant', w: 45, d: 45, h: 120, colour: '#4f7a45', round: true },
  ]],
  ['Storage', [
    { type: 'bookcase', label: 'Bookcase', shape: 'bookcase', w: 80, d: 30, h: 180, colour: '#e9e5dd' },
    { type: 'sideboard', label: 'Sideboard', shape: 'cabinet', w: 160, d: 45, h: 80, colour: '#b48a5f', doors: 3 },
    { type: 'drawers', label: 'Chest of drawers', shape: 'drawers', w: 80, d: 45, h: 90, colour: '#e9e5dd' },
    { type: 'wardrobe', label: 'Wardrobe', shape: 'cabinet', w: 100, d: 60, h: 200, colour: '#e9e5dd', doors: 2 },
  ]],
  ['Dining', [
    { type: 'dining', label: 'Dining table', shape: 'table', w: 160, d: 90, h: 75, colour: '#b48a5f' },
    { type: 'roundtable', label: 'Round table', shape: 'roundtable', w: 110, d: 110, h: 75, colour: '#b48a5f', round: true },
    { type: 'chair', label: 'Dining chair', shape: 'chair', w: 45, d: 50, h: 90, colour: '#6b4a33' },
  ]],
  ['Bedroom', [
    { type: 'double', label: 'Double bed', shape: 'bed', w: 145, d: 205, h: 110, colour: '#a9a196' },
    { type: 'king', label: 'King bed', shape: 'bed', w: 160, d: 210, h: 110, colour: '#a9a196' },
    { type: 'single', label: 'Single bed', shape: 'bed', w: 95, d: 200, h: 100, colour: '#a9a196' },
    { type: 'bedside', label: 'Bedside table', shape: 'drawers', w: 45, d: 40, h: 55, colour: '#e9e5dd' },
  ]],
  ['Office', [
    { type: 'desk', label: 'Desk', shape: 'table', w: 120, d: 60, h: 75, colour: '#e9e5dd' },
    { type: 'officechair', label: 'Office chair', shape: 'chair', w: 60, d: 60, h: 100, colour: '#3c3b3a' },
    // computers: on a desk when added (75 cm up)
    { type: 'imac', label: 'iMac (24")', shape: 'monitor', w: 55, d: 15, h: 46, colour: '#c9d6e3', elev: 75, chin: true },
    { type: 'studiodisplay', label: 'Studio Display (27")', shape: 'monitor', w: 62, d: 17, h: 48, colour: '#d7d8da', elev: 75 },
    { type: 'monitor', label: 'Monitor (27")', shape: 'monitor', w: 61, d: 20, h: 45, colour: '#2b2b2d', elev: 75 },
    { type: 'ultrawide', label: 'Ultrawide monitor (34")', shape: 'monitor', w: 81, d: 23, h: 46, colour: '#2b2b2d', elev: 75 },
    { type: 'macbook', label: 'MacBook (open)', shape: 'laptop', w: 31, d: 24, h: 21, colour: '#d7d8da', elev: 75 },
    { type: 'macmini', label: 'Mac mini', shape: 'box', w: 13, d: 13, h: 5, colour: '#d7d8da', elev: 75 },
    { type: 'macstudio', label: 'Mac Studio', shape: 'box', w: 20, d: 20, h: 10, colour: '#d7d8da', elev: 75 },
  ]],
  // Units are 60 cm wide unless resized; past 65 cm they get two doors. worktop: has one on top, in
  // the finish chosen (WORKTOPS), so a run of units reads as one worktop.
  ['Kitchen', [
    { type: 'base', label: 'Base unit', shape: 'cabinet', w: 60, d: 60, h: 90, colour: '#e9e5dd', autoDoors: true, worktop: true, handles: true },
    { type: 'basedrawers', label: 'Drawer unit', shape: 'drawers', w: 60, d: 60, h: 90, colour: '#e9e5dd', worktop: true, handles: true },
    { type: 'sinkunit', label: 'Sink unit', shape: 'sinkunit', w: 80, d: 60, h: 90, colour: '#e9e5dd', autoDoors: true, worktop: true, handles: true },
    { type: 'hobunit', label: 'Hob and oven', shape: 'hobunit', w: 60, d: 60, h: 90, colour: '#e9e5dd', worktop: true },
    { type: 'dishwasher', label: 'Dishwasher (built in)', shape: 'cabinet', w: 60, d: 60, h: 90, colour: '#e9e5dd', doors: 1, worktop: true, handles: true },
    { type: 'washer', label: 'Washing machine', shape: 'washer', w: 60, d: 60, h: 85, colour: '#f2f2f0' },
    { type: 'worktop', label: 'Worktop (a length)', shape: 'worktop', w: 120, d: 62, h: 4, colour: '#8e8d8a', elev: 90, worktop: true },
    { type: 'wallunit', label: 'Wall unit', shape: 'cabinet', w: 60, d: 35, h: 70, colour: '#e9e5dd', autoDoors: true, handles: true, elev: 145 },
    { type: 'hood', label: 'Cooker hood', shape: 'hood', w: 60, d: 50, h: 75, colour: '#c8c9cb', elev: 160 },
    { type: 'tallunit', label: 'Tall larder unit', shape: 'cabinet', w: 60, d: 60, h: 210, colour: '#e9e5dd', autoDoors: true, handles: true },
    { type: 'ovenhousing', label: 'Tall oven housing', shape: 'ovenhousing', w: 60, d: 60, h: 210, colour: '#e9e5dd', handles: true },
    { type: 'fridge', label: 'Fridge freezer', shape: 'cabinet', w: 60, d: 65, h: 180, colour: '#e4e4e2', doors: 1 },
  ]],
  ['Bathroom', [
    { type: 'bath', label: 'Bath', shape: 'bath', w: 170, d: 70, h: 55, colour: '#f7f7f4' },
    { type: 'toilet', label: 'Toilet', shape: 'toilet', w: 40, d: 65, h: 80, colour: '#f7f7f4' },
    { type: 'basin', label: 'Basin', shape: 'basin', w: 55, d: 45, h: 85, colour: '#f7f7f4' },
    { type: 'vanity', label: 'Vanity unit with basin', shape: 'vanity', w: 60, d: 46, h: 85, colour: '#e9e5dd', handles: true },
    { type: 'shower', label: 'Shower tray', shape: 'tray', w: 90, d: 90, h: 5, colour: '#f7f7f4' },
    { type: 'showerenc', label: 'Shower enclosure', shape: 'enclosure', w: 90, d: 90, h: 200, colour: '#f7f7f4' },
    { type: 'showerquad', label: 'Curved shower enclosure', shape: 'enclosure', w: 90, d: 90, h: 200, colour: '#f7f7f4', curved: true },
    { type: 'showerscreen', label: 'Walk-in shower screen', shape: 'screen', w: 100, d: 2, h: 200, colour: '#c8c9cb' },
    { type: 'towelrail', label: 'Heated towel rail', shape: 'towelrail', w: 50, d: 8, h: 100, colour: '#c8c9cb', elev: 20 },
  ]],
  ['Structure', [
    { type: 'stairs', label: 'Stairs', shape: 'stairs', w: 90, d: 280, h: 260, colour: '#cfae84' },
    { type: 'chimney', label: 'Chimney breast', shape: 'box', w: 120, d: 35, h: 240, colour: '#efebe4' },
    { type: 'column', label: 'Pillar / boxing', shape: 'box', w: 30, d: 30, h: 240, colour: '#efebe4' },
  ]],
  // light: gives off light in Evening lighting; ceiling: hangs from the ceiling when added
  ['Fixtures', [
    { type: 'radiator', label: 'Radiator', shape: 'radiator', w: 100, d: 10, h: 60, colour: '#f7f7f4', elev: 15 },
    { type: 'columnrad', label: 'Column radiator', shape: 'columns', w: 60, d: 10, h: 180, colour: '#3c3b3a', elev: 10 },
    { type: 'fireplace', label: 'Fireplace', shape: 'fireplace', w: 140, d: 40, h: 120, colour: '#f7f7f4' },
    { type: 'tablelamp', label: 'Table lamp', shape: 'lamp', w: 30, d: 30, h: 55, colour: '#efe8da', round: true, light: true, elev: 55 },
  ]],
  ['Roof', [ // sized to cover the whole floor when added
    { type: 'gable', label: 'Gable roof', shape: 'gable', w: 600, d: 500, h: 175, colour: '#6e4a3c', roof: true },
    { type: 'hip', label: 'Hip roof', shape: 'hip', w: 600, d: 500, h: 175, colour: '#6e4a3c', roof: true },
    { type: 'flatroof', label: 'Flat roof', shape: 'box', w: 600, d: 500, h: 20, colour: '#5b5d60', roof: true },
  ]],
  ['Wall decor', [
    { type: 'mirror', label: 'Mirror', shape: 'frame', w: 60, d: 3, h: 120, colour: '#b9a26b', elev: 60, inner: '#dfe8ec' },
    { type: 'picture', label: 'Picture', shape: 'frame', w: 60, d: 3, h: 45, colour: '#2b2926', elev: 140, inner: '#d8c9a8' },
    { type: 'shelf', label: 'Shelf', shape: 'box', w: 80, d: 22, h: 3, colour: '#b48a5f', elev: 150 },
  ]],
  // wall: goes on a wall when added, and shows as a symbol on the plan. Heights are to the bottom.
  ['Electrics & lighting', [
    { type: 'socket2', label: 'Double socket', shape: 'socket', w: 15, d: 1, h: 9, colour: '#f7f7f4', elev: 45, wall: true },
    { type: 'socket1', label: 'Single socket', shape: 'socket', w: 9, d: 1, h: 9, colour: '#f7f7f4', elev: 45, wall: true },
    { type: 'shaver', label: 'Shaver socket', shape: 'socket', w: 9, d: 1, h: 13, colour: '#f7f7f4', elev: 100, wall: true },
    { type: 'switch1', label: 'Light switch', shape: 'switch', w: 9, d: 1, h: 9, colour: '#f7f7f4', elev: 105, wall: true },
    { type: 'switch2', label: 'Light switch (two)', shape: 'switch', w: 15, d: 1, h: 9, colour: '#f7f7f4', elev: 105, wall: true },
    { type: 'datapoint', label: 'TV / network point', shape: 'dataport', w: 9, d: 1, h: 9, colour: '#f7f7f4', elev: 45, wall: true },
    { type: 'pullcord', label: 'Pull-cord switch', shape: 'pullcord', w: 6, d: 6, h: 100, colour: '#f7f7f4', round: true, ceiling: true },
    { type: 'pendant', label: 'Pendant light', shape: 'pendant', w: 40, d: 40, h: 60, colour: '#2b2926', round: true, ceiling: true, light: true },
    { type: 'ceilinglight', label: 'Ceiling light', shape: 'flush', w: 35, d: 35, h: 12, colour: '#f7f7f4', round: true, ceiling: true, light: true },
    { type: 'downlight', label: 'Downlight', shape: 'flush', w: 9, d: 9, h: 2, colour: '#f7f7f4', round: true, ceiling: true, light: true },
    { type: 'walllight', label: 'Wall light', shape: 'walllight', w: 20, d: 18, h: 25, colour: '#efe8da', elev: 170, wall: true, light: true },
  ]],
];
export const ELECTRICS = new Set(CATALOGUE.find(([cat]) => cat === 'Electrics & lighting')[1].map(d => d.type));

// Worktop finishes. tex: the pattern it's drawn with (see textures.js).
export const WORKTOPS = {
  laminate: { label: 'Grey laminate', colour: '#8e8d8a', tex: 'speckle' },
  quartz: { label: 'White quartz', colour: '#efeee9', tex: 'speckle' },
  granite: { label: 'Black granite', colour: '#3a3a3c', tex: 'speckle' },
  marble: { label: 'Marble', colour: '#ecebe7', tex: 'marble' },
  concrete: { label: 'Concrete', colour: '#a19c94', tex: 'speckle' },
  oak: { label: 'Oak', colour: '#b48a5f', tex: 'grain' },
  walnut: { label: 'Walnut', colour: '#6b4a33', tex: 'grain' },
};

export const pictureKey = def => def.type + def.colour + (def.curved ? ' curved' : ''); // pieces with the same key share a picture
export const BY_TYPE = Object.fromEntries(CATALOGUE.flatMap(([, items]) => items.map(i => [i.type, i])));

// TVs are sold by the diagonal of a 16:9 screen, in inches; the frame round it adds a little (cm).
const TV_FRAME = [1.4, 2.3], WIDE = Math.hypot(16, 9);
export const tvDims = inches => [16, 9].map((k, i) => Math.round((inches * 2.54 * k) / WIDE + TV_FRAME[i]));
export const tvInches = (w, h) => Math.round(Math.hypot(w - TV_FRAME[0], h - TV_FRAME[1]) / 2.54);

// Parts in item-local cm: x across, y up, z front-to-back with the front at +z. solids.js turns them into
// geometry. c is a fixed colour, or a number that scales the item's own colour (1 = as chosen). screen: the
// glass of a TV or computer screen. surface and tex: how a part looks if not like the rest of the
// item (see SURFACES in view3d.js, TEXTURES in textures.js). glow: lit in photo renders, or not (a light's
// parts in its own colour are, unless they say).
const B = (x0, x1, y0, y1, z0, z1, c = 1) => ({ box: [x0, x1, y0, y1, z0, z1], c });
const R = (r, x0, x1, y0, y1, z0, z1, c = 1) => ({ box: [x0, x1, y0, y1, z0, z1], r, c }); // with rounded edges
const C = (x, z, r0, r1, y0, y1, c = 1) => ({ cyl: [x, z, r0, r1, y0, y1], c });
const T = (r, pts, c = 1) => ({ tube: pts, r, c }); // a round bar, straight from point to point
const ball = (x, y, z, rx, ry = rx, rz = rx, c = 1) => ({ ball: [x, y, z, rx, ry, rz], c });
const G = (x, z, a, b, corner, rings, c = 1) => ({ rings, at: [x, z], a, b, c, ...(corner != null && { corner }) });
// turned on a lathe: [radius, height] from the bottom up (radius 0 closes it)
const turned = (x, z, pts, c = 1) => { const r = Math.max(...pts.map(p => p[0])); return G(x, z, r, r, null, pts.map(([q, y]) => [q ? r - q : null, y]), c); };
// a flat top or plate, its edge eased by e: rounded corners, or an oval if corner is null
const slab = (x, z, a, b, corner, y0, y1, e = 0.6, c = 1) => G(x, z, a, b, corner, [[null, y0], [e, y0], [0, y0 + e], [0, y1 - e], [e * 0.3, y1 - e * 0.3], [e, y1], [null, y1]], c);
const facing = (p, x, y, z) => ({ ...p, face: [x, y, z] }); // stood up to face the front, its height now coming forward
const cushion = (r, puff, box, c = 1, more) => ({ box, r, puff, c, surface: 'fabric', ...more });

const STEEL = '#c8c9cb', DARK = '#2b2b2d', WOOD = '#6b4a33', BRASS = '#b9a26b';
const metal = p => ({ ...p, c: STEEL, surface: 'metal' });
const brass = p => ({ ...p, c: BRASS, surface: 'metal' });
const wooden = p => ({ ...p, c: WOOD, surface: 'wood' });
const glassPart = p => ({ ...p, c: '#bcd7e6', surface: 'glass' });
const china = p => ({ ...p, c: '#f7f7f4', surface: 'ceramic' });
const gloss = p => ({ ...p, surface: 'ceramic' });
// Bar handles, standing off the door on two posts: across, or up.
const handle = (x0, x1, y, z) => metal(T(0.55, [[x0, y, z - 0.2], [x0, y, z + 2.6], [x1, y, z + 2.6], [x1, y, z - 0.2]]));
const upright = (x, y0, y1, z) => metal(T(0.55, [[x, y0, z - 0.2], [x, y0, z + 2.6], [x, y1, z + 2.6], [x, y1, z - 0.2]]));
const knob = (x, y, z) => brass(facing(turned(0, 0, [[0.6, 0], [0.6, 1], [1.5, 1.5], [1.6, 2], [1.2, 2.6], [0, 2.7]]), x, y, z));
function worktop(it, x0, x1, y0, y1, z0, z1) { // (square edges, so a run of units reads as one top)
  const t = WORKTOPS[it.top] || WORKTOPS.laminate;
  return { ...B(x0, x1, y0, y1, z0, z1, t.colour), tex: t.tex, surface: t.tex === 'grain' ? 'wood' : 'stone', along: 'x' };
}
// A slab with a rectangular hole in it (a worktop round a sink), as up to four pieces.
const around = (piece, x0, x1, z0, z1, [hx0, hx1, hz0, hz1]) => [
  piece(x0, hx0, z0, z1), piece(hx1, x1, z0, z1), piece(hx0, hx1, z0, hz0), piece(hx0, hx1, hz1, z1),
].filter(p => p.box[1] - p.box[0] > 0.01 && p.box[5] - p.box[4] > 0.01);
// A bowl sunk into a hole in a top at height y, its rim lying over the edge of the hole. corner: how round it is.
const bowl = (make, [x0, x1, z0, z1], y, depth, corner = 6) => {
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2, a = (x1 - x0) / 2 + 1.2, b = (z1 - z0) / 2 + 1.2;
  return [
    make(G(x, z, a, b, 2.5, [[0, y], [0.2, y + 0.4], [2.2, y + 0.4, { c: corner }], [2.8, y - 0.2, { c: corner }], [3.4, y - depth * 0.75, { c: corner }], [4.4, y - depth * 0.92, { c: corner }], [7, y - depth, { c: corner }], [null, y - depth - 0.3]])),
    metal(slab(x, z, 2.6, 2.6, null, y - depth - 0.2, y - depth + 0.3, 0.2)),
  ];
};
// A unit's carcass (the plain box up to height y), with room at the top for a bowl that deep: sides and a back.
const hollow = (p, y, depth) => {
  if (!p.box || p.r || p.box[3] !== y) return [p];
  const [x0, x1, y0, , z0, z1] = p.box, low = y - depth;
  return [B(x0, x1, y0, low, z0, z1, p.c), B(x0, x0 + 1.8, low, y, z0, z1, p.c), B(x1 - 1.8, x1, low, y, z0, z1, p.c), B(x0 + 1.8, x1 - 1.8, low, y, z0, z0 + 1, p.c)];
};
// A mixer tap: a round foot, a neck curving over towards the bowl, and a lever at the side. turn: which way it
// faces, in degrees (0: the front). tall: how high the neck goes.
const tap = (x, z, y, tall = 24, reach = 15, turn = 0) => {
  const spin = [turn, x, z];
  return [
    metal(turned(x, z, [[2.4, y], [2.4, y + 0.8], [1.6, y + 1.2], [1.5, y + 6], [1.1, y + 6.6]])),
    { ...metal(T(0.95, [[x, y + 5, z], [x, y + tall * 0.7, z], [x, y + tall * 0.95, z + reach * 0.25], [x, y + tall, z + reach * 0.6], [x, y + tall * 0.9, z + reach * 0.95], [x, y + tall * 0.72, z + reach]])), curve: true, spin },
    { ...metal(T([0.6, 0.45], [[x + 1.2, y + 4, z], [x + 5.5, y + 5.5, z]])), spin },
  ];
};
const quad = (a, b, c, d) => [a, b, c, a, c, d]; // corners in order, as triangle vertices
const GABLE_END = '#e6e0d4';

// Ways an imported model can lie. Models face +z (the glTF convention), so the front is +z.
// euler: the turn in 3D; dims: which of the model's own [width, depth, height] become the item's.
export const TILTS = {
  '': { label: 'Upright', euler: [0, 0, 0], dims: [0, 1, 2] },
  left: { label: 'On its side, top to the left', euler: [0, 0, Math.PI / 2], dims: [2, 1, 0] },
  right: { label: 'On its side, top to the right', euler: [0, 0, -Math.PI / 2], dims: [2, 1, 0] },
  back: { label: 'On its back', euler: [-Math.PI / 2, 0, 0], dims: [0, 2, 1] },
  front: { label: 'On its front', euler: [Math.PI / 2, 0, 0], dims: [0, 2, 1] },
};
export const tiltDims = (tilt, [w, d, h]) => TILTS[tilt || ''].dims.map(i => [w, d, h][i]); // each swap undoes itself

export const stepCount = h => Math.max(2, Math.round(h / 20));
export const shadeHeight = h => Math.min(32, h * 0.42); // a lamp's shade

const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
// Tapered legs standing in from the corners, leaning out by splay. round: turned, else square.
const legs = (w, d, h, { top = 2.4, foot = 1.5, inset = 3, splay = 0, round = false, c = 0.8 } = {}) =>
  CORNERS.map(([i, j]) => {
    const x = i * (w / 2 - inset - top), z = j * (d / 2 - inset - top);
    if (round) return T([top, foot], [[x - i * splay, h, z - j * splay], [x, 0, z]], c);
    return G(x, z, top, top, 0.6, [[null, 0], [top - foot, 0], [0, h * 0.85], [0, h]], c);
  });
const plinth = (w, d) => B(-w / 2 + 3, w / 2 - 3, 0, 8, -d / 2, d / 2 - 4, 0.6);
// A frame round a flat panel: a wardrobe or cupboard door.
const panelled = (x0, x1, y0, y1, z, c = 0.97) => {
  const f = Math.min(7, (x1 - x0) * 0.18);
  return [
    B(x0 + 1, x1 - 1, y0 + 1, y1 - 1, z - 1, z + 0.6, c * 0.98), R(0.4, x0, x0 + f, y0, y1, z - 1, z + 1.8, c), R(0.4, x1 - f, x1, y0, y1, z - 1, z + 1.8, c),
    R(0.4, x0 + f - 0.3, x1 - f + 0.3, y0, y0 + f, z - 1, z + 1.7, c), R(0.4, x0 + f - 0.3, x1 - f + 0.3, y1 - f, y1, z - 1, z + 1.7, c),
  ];
};
// Small steady random numbers for a piece's leaves, books and logs: the same every time it's drawn.
const scatter = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const BOOKS = ['#7d4b3e', '#33506b', '#c9b48c', '#58705a', '#e5e0d3', '#3a3d42', '#a9853f'];

// How each piece is made, by its type if that has a shape of its own, else by its shape.
const SHAPES = {
  box: (w, d, h) => [B(-w / 2, w / 2, 0, h, -d / 2, d / 2)],
  rug: (w, d, h, it) => [it.round ? C(0, 0, w / 2, w / 2, 0, h) : B(-w / 2, w / 2, 0, h, -d / 2, d / 2)],
  shelf: (w, d, h) => [R(0.4, -w / 2, w / 2, 0, h, -d / 2, d / 2)],
  tray(w, d, h) { // a low lip round a gently dished floor, and the waste
    return [
      G(0, 0, w / 2, d / 2, 4, [[0, 0], [0, h - 0.6], [0.6, h], [4, h], [5, h - 0.6], [6, h - 1.6], [null, h - 2]]),
      metal(slab(0, 0, 5.5, 5.5, null, h - 2, h - 1.4, 0.3)),
    ];
  },
  sofa(w, d, h) { // wooden feet, a padded frame, loose seat and back cushions
    const arm = Math.min(18, w * 0.15), back = Math.min(20, d * 0.22), foot = Math.min(11, h * 0.13), seat = h * 0.5, inner = w - 2 * arm;
    const n = Math.min(6, Math.max(1, Math.round(inner / 60))), cw = inner / n, base = foot + (seat - foot) * 0.48, parts = [
      ...legs(w, d, foot + 1, { top: 2.4, foot: 1.5, inset: 3, splay: 1, round: true }).map(wooden),
      R(3, -w / 2 + 3, w / 2 - 3, foot, base + 1, -d / 2 + 3, d / 2 - 2, 0.86),
      cushion(6, [0, 0.5, 0.8], [-w / 2 + 2, w / 2 - 2, foot, h * 0.9, -d / 2, -d / 2 + back], 0.94),
    ];
    for (const s of [-1, 1]) parts.push(cushion(Math.min(6.5, arm * 0.42), [0.8, 0.8, 0.6], [s < 0 ? -w / 2 + 0.8 : w / 2 - arm, s < 0 ? -w / 2 + arm : w / 2 - 0.8, foot, h * 0.7, -d / 2 + 1, d / 2 - 1], 0.94));
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + arm + i * cw + 0.3, x1 = x0 + cw - 0.6, z0 = -d / 2 + back - 1;
      parts.push(cushion(4, [0.2, 1.8, 0.8], [x0, x1, base, seat - 1, z0, d / 2 - 1.5], 1.04, { crease: 0.35 }));
      parts.push(cushion(5.5, [0.3, 0.8, 3], [x0 + 0.5, x1 - 0.5, seat - 1, h - 2, z0 + 3, z0 + 15], 1.02, { crease: 0, lean: [11, seat, z0 + 3] }));
    }
    return parts;
  },
  table(w, d, h) { // desks and dining tables have rails under the top; low tables have splayed round legs
    const low = h < 65, t = low ? 3 : 3.5, inset = low ? 5 : 4, top = low ? 2.1 : 3, parts = [
      slab(0, 0, w / 2, d / 2, low ? 5 : 2, h - t, h, 0.8), ...legs(w, d, h - t, low ? { top, foot: 1.2, inset: 1, splay: 5, round: true } : { top, foot: 1.9, inset }),
    ];
    if (low) return parts;
    const x = w / 2 - inset - top, z = d / 2 - inset - top;
    for (const s of [-1, 1]) parts.push(R(0.3, -x, x, h - t - 8, h - t, s * z - 1.1, s * z + 1.1, 0.88), R(0.3, s * x - 1.1, s * x + 1.1, h - t - 8, h - t, -z, z, 0.88));
    return parts;
  },
  roundtable: (w, d, h) => [ // a turned pedestal on a wide foot
    slab(0, 0, w / 2, d / 2, null, h - 3.5, h, 1),
    turned(0, 0, [[0, 0], [w * 0.24, 0], [w * 0.245, 1], [w * 0.235, 2.2], [w * 0.13, 4], [w * 0.06, 8], [4.2, 16], [3.6, h * 0.45], [4, h * 0.75], [6, h - 9], [w * 0.13, h - 4.5], [w * 0.14, h - 3.5]], 0.85),
  ],
  chair(w, d, h) { // splayed legs, a shaped seat, a curved rail and spindles behind
    const seat = h * 0.5, x = w / 2 - 4, z = -d / 2 + 8, lean = 4, bar = (y, drop, fat = 1.1) => ({ box: [-x - 1.5, x + 1.5, y - drop, y, z - fat - 1, z + fat - 1], r: 1, bend: 2.5, c: 1 }), parts = [
      { ...slab(0, 1, w / 2, d / 2 - 1, 9, seat - 3.6, seat, 1.4), surface: 'wood' },
      ...legs(w, d, seat - 3, { top: 1.9, foot: 1.2, inset: 0, splay: 3.5, round: true, c: 0.85 }),
    ];
    const rail = CORNERS.slice(0, 2).map(([s]) => T(0.9, [[s * (x - 1.8), seat * 0.45, -d / 2 + 3], [s * (x - 1.8), seat * 0.45, d / 2 - 3]], 0.85));
    const tipped = [T([1.3, 1.1], [[-x, seat - 2, z], [-x, h - 6, z]]), T([1.3, 1.1], [[x, seat - 2, z], [x, h - 6, z]]), bar(h, h * 0.13), ...[-0.5, 0, 0.5].map(k => T(0.7, [[k * x, seat - 1, z], [k * x, h - 8, z - 1 - 2.5 * (1 - k * k)]], 0.95))];
    return [...parts, ...rail, ...tipped.map(p => ({ ...p, lean: [lean, seat, z] }))];
  },
  officechair(w, d, h) { // star base on castors, gas lift, padded seat, back and arms
    const seat = h * 0.48, parts = [], reach = Math.min(w, d) / 2 - 3;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 2 * Math.PI + Math.PI / 2, [cx, cz] = [Math.cos(a), Math.sin(a)];
      parts.push({ ...T([2, 1.3], [[0, 9, 0], [cx * reach, 6.5, cz * reach]], DARK), surface: 'woodwork' }, ball(cx * reach, 2.8, cz * reach, 2.8, 2.8, 2.8, '#1c1c1e'));
    }
    const sw = w * 0.42, pad = (r, puff, box, more) => cushion(r, puff, box, 1, more);
    parts.push(
      metal(C(0, 0, 1.6, 2.2, 8, seat - 9)), { ...slab(0, 0, 11, 11, 3, seat - 10, seat - 7, 0.8, DARK), surface: 'woodwork' },
      pad(3.4, [0.3, 1.4, 0.5], [-sw, sw, seat - 7.5, seat - 0.5, -d / 2 + 9, d / 2 - 3]),
      { ...T(1.5, [[0, seat - 8, -d / 2 + 14], [0, seat - 7, -d / 2 + 5], [0, seat + 6, -d / 2 + 3], [0, h * 0.72, -d / 2 + 4]], DARK), curve: true, surface: 'woodwork' },
      pad(3, [0.3, 0.6, 1.5], [-sw * 0.92, sw * 0.92, seat + 8, h, -d / 2 + 5, -d / 2 + 11.5], { bend: 3.5, lean: [4, seat + 8, -d / 2 + 8] }),
    );
    for (const s of [-1, 1]) parts.push(
      { ...T(1.1, [[s * (sw - 6), seat - 7, 2], [s * (w / 2 - 2.6), seat - 5, 2], [s * (w / 2 - 2.6), seat + 17, 2]], DARK), surface: 'woodwork' },
      { ...R(1.3, s * (w / 2 - 2.8) - 2.8, s * (w / 2 - 2.8) + 2.8, seat + 16, seat + 19, -8, 15, DARK), surface: 'woodwork' });
    return parts;
  },
  cabinet(w, d, h, it) { // kitchen units have bar handles; other cupboards stand on legs
    const n = it.autoDoors ? (w > 65 ? 2 : 1) : it.doors || 1, gap = 0.3, up = it.elev > 0, kitchen = it.handles;
    if (!kitchen) return SHAPES.sideboard(w, d, h, { ...it, n });
    const dw = (w - 0.6) / n, y0 = up ? 0 : 8, parts = [...(up ? [] : [plinth(w, d)]), B(-w / 2, w / 2, y0, h, -d / 2, d / 2 - 2, 0.85)];
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + 0.3 + i * dw;
      parts.push(R(0.35, x0 + gap, x0 + dw - gap, y0 + 0.4, h - 0.5, d / 2 - 1.9, d / 2));
      // a bar near the top (near the bottom on wall units), up the opening edge of tall doors
      if (h > 150) parts.push(upright(n === 1 || i ? x0 + dw - 5 : x0 + 5, 90, 125, d / 2));
      else parts.push(handle(x0 + dw / 2 - Math.min(8, dw / 4), x0 + dw / 2 + Math.min(8, dw / 4), up ? 6 : h - 7, d / 2));
    }
    if (it.worktop) parts.push(worktop(it, -w / 2, w / 2, h, h + 4, -d / 2, d / 2 + 2));
    return parts;
  },
  sideboard(w, d, h, it) { // doors set in a frame, on tapered legs unless it's off the floor
    const n = it.n || it.doors || 1, y0 = it.elev > 0 ? 0 : Math.min(15, h * 0.26), t = 2.2, z = d / 2, dw = (w - 2 * t) / n, parts = [
      ...(y0 ? legs(w, d, y0, { top: 2, foot: 1.2, inset: 3, splay: 2.5, round: true }) : []),
      B(-w / 2 + 1, w / 2 - 1, y0 + 1, h - 1, -d / 2, z - 2.4, 0.72),
      R(0.6, -w / 2, w / 2, h - t, h, -d / 2, z), R(0.6, -w / 2, w / 2, y0, y0 + t, -d / 2, z), R(0.6, -w / 2, -w / 2 + t, y0, h, -d / 2, z), R(0.6, w / 2 - t, w / 2, y0, h, -d / 2, z),
    ];
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + t + i * dw;
      parts.push(R(0.35, x0 + 0.35, x0 + dw - 0.35, y0 + t + 0.35, h - t - 0.35, z - 2.4, z - 0.6, 0.96), knob(i === n - 1 && n > 1 ? x0 + 4.5 : x0 + dw - 4.5, h - t - Math.min(9, (h - y0) * 0.24), z - 0.6));
    }
    return parts;
  },
  wardrobe(w, d, h, it) { // panelled doors, a cornice and a plinth
    const n = Math.max(1, it.doors && w <= 125 ? it.doors : Math.round(w / 50)), dw = (w - 3) / n, z = d / 2 - 2, parts = [
      R(0.5, -w / 2, w / 2, 0, 9, -d / 2, z), B(-w / 2 + 0.8, w / 2 - 0.8, 9, h - 5, -d / 2, z - 0.6, 0.86), R(1.2, -w / 2, w / 2, h - 3.2, h, -d / 2, d / 2), R(0.8, -w / 2 + 0.6, w / 2 - 0.6, h - 6, h - 2.6, -d / 2, d / 2 - 1),
    ];
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + 1.5 + i * dw + 0.3, x1 = x0 + dw - 0.6, y = h * 0.42;
      parts.push(...panelled(x0, x1, 9.6, y, z), ...panelled(x0, x1, y - 0.6, h - 6.4, z), knob(i % 2 || n === 1 ? x0 + 3.4 : x1 - 3.4, h * 0.5, z + 1.6));
    }
    return parts;
  },
  fridge(w, d, h) { // fridge over freezer; side by side if it's wide
    const wide = w > 80, split = wide ? h : h * 0.36, z = d / 2 - 2.6, parts = [B(-w / 2 + 3, w / 2 - 3, 0, 4, -d / 2 + 2, d / 2 - 6, DARK), R(1.2, -w / 2, w / 2, 3, h, -d / 2, z - 5, 0.93)];
    const door = (x0, x1, y0, y1) => parts.push({ ...R(1.6, x0, x1, y0, y1, z - 4.6, z), surface: 'woodwork' });
    if (wide) { door(-w / 2, -0.25, 4, h); door(0.25, w / 2, 4, h); parts.push(upright(-4, h * 0.35, h * 0.72, z), upright(4, h * 0.35, h * 0.72, z)); }
    else { door(-w / 2, w / 2, 4, split - 0.3); door(-w / 2, w / 2, split + 0.3, h); parts.push(upright(w / 2 - 5, split - 34, split - 6, z), upright(w / 2 - 5, split + 6, split + 46, z)); }
    return parts;
  },
  drawers(w, d, h, it) { // a chest of drawers, or with a worktop, a kitchen drawer unit on a plinth
    const n = it.worktop ? 3 : Math.max(2, Math.round(h / 25));
    if (it.worktop) {
      const dh = (h - 8.8) / n, parts = [plinth(w, d), B(-w / 2, w / 2, 8, h, -d / 2, d / 2 - 2, 0.85)];
      for (let i = 0; i < n; i++) {
        const y = 8.4 + i * dh;
        parts.push(R(0.35, -w / 2 + 0.6, w / 2 - 0.6, y, y + dh - 0.5, d / 2 - 1.9, d / 2));
        if (it.handles) parts.push(handle(-Math.min(10, w / 5), Math.min(10, w / 5), y + dh - 6, d / 2));
      }
      return [...parts, worktop(it, -w / 2, w / 2, h, h + 4, -d / 2, d / 2 + 2)];
    }
    const foot = Math.min(12, h * 0.18), z = d / 2 - 1, dh = (h - 2.5 - foot - 1.5) / n, parts = [
      ...legs(w, d, foot, { top: 2, foot: 1.2, inset: 2, splay: 1.5, round: true }), B(-w / 2 + 1, w / 2 - 1, foot, h - 2, -d / 2, z - 1.6, 0.8),
      R(0.6, -w / 2 + 0.6, -w / 2 + 2.4, foot, h - 1.5, -d / 2, z), R(0.6, w / 2 - 2.4, w / 2 - 0.6, foot, h - 1.5, -d / 2, z), R(0.6, -w / 2 + 0.6, w / 2 - 0.6, foot, foot + 1.8, -d / 2, z), slab(0, 0, w / 2, d / 2, 1.5, h - 2.4, h, 0.7),
    ];
    for (let i = 0; i < n; i++) {
      const y = foot + 1.8 + i * dh;
      parts.push(R(0.5, -w / 2 + 2.8, w / 2 - 2.8, y + 0.3, y + dh - 0.3, z - 1.8, z + 0.3, 0.98));
      for (const x of w > 60 ? [-w * 0.24, w * 0.24] : [0]) parts.push(knob(x, y + dh / 2, z + 0.3));
    }
    return parts;
  },
  worktop: (w, d, h, it) => [worktop(it, -w / 2, w / 2, 0, h, -d / 2, d / 2)],
  sinkunit(w, d, h, it) { // base unit with a steel bowl sunk into the worktop, tap behind
    const bw = Math.min(w - 16, 50), hole = [-bw / 2, bw / 2, -d / 2 + 12, d / 2 - 4];
    return [
      ...SHAPES.cabinet(w, d, h, { ...it, worktop: false }).flatMap(p => hollow(p, h, 18)),
      ...around((x0, x1, z0, z1) => worktop(it, x0, x1, h, h + 4, z0, z1), -w / 2, w / 2, -d / 2, d / 2 + 2, hole),
      ...bowl(metal, hole, h + 4, 18), ...tap(0, -d / 2 + 6, h + 4, 30, 18),
    ];
  },
  hobunit(w, d, h, it) { // oven front below, ceramic hob on the worktop
    const hw = Math.min(w - 4, 58) / 2, z0 = -d / 2 + 5, z1 = z0 + Math.min(d - 8, 51), zm = (z0 + z1) / 2;
    return [
      plinth(w, d), B(-w / 2, w / 2, 8, h, -d / 2, d / 2 - 2, 0.85), ...oven(w, 9, h - 0.6, d / 2),
      worktop(it, -w / 2, w / 2, h, h + 4, -d / 2, d / 2 + 2),
      gloss(slab(0, zm, hw, (z1 - z0) / 2, 1.5, h + 4, h + 4.6, 0.25, '#141516')),
      ...[[-hw / 2, zm - 12, 9], [hw / 2, zm - 12, 7], [-hw / 2, zm + 12, 7], [hw / 2, zm + 12, 9]].flatMap(([x, z, r]) => [C(x, z, r, r, h + 4.6, h + 4.65, '#4b4f55'), C(x, z, r - 0.5, r - 0.5, h + 4.65, h + 4.7, '#1b1c1e')]),
    ];
  },
  washer(w, d, h) { // a round glass door in a chrome ring, soap drawer, dial and display
    const y = (h - 12) / 2 + 1, r = Math.min(w, h) * 0.3, z = d / 2 - 1.5;
    return [
      R(1.6, -w / 2, w / 2, 1.5, h, -d / 2, z), B(-w / 2 + 3, w / 2 - 3, 0, 2, -d / 2 + 3, z - 3, DARK), R(0.3, -w / 2 + 1.5, w / 2 - 1.5, h - 13, h - 12.6, z - 0.2, z + 0.1, 0.75),
      metal(facing(turned(0, 0, [[r, -0.3], [r, 1], [r - 1, 2.4], [r - 3, 2.6], [r - 4.4, 1.8], [r - 4.6, 0.3]]), 0, y, z)),
      gloss(facing(turned(0, 0, [[r - 4.4, 0.8], [r * 0.6, 1.8], [r * 0.3, 2.3], [0, 2.4]], '#30363d'), 0, y, z)),
      R(0.4, -w / 2 + 3, -w / 2 + 18, h - 11, h - 2.5, z - 0.2, z + 0.5, 0.95), gloss(R(0.2, w / 2 - 17, w / 2 - 4, h - 9.5, h - 4, z - 0.2, z + 0.3, '#16181b')),
      metal(facing(turned(0, 0, [[3.2, 0], [3.1, 1.6], [2.7, 2], [0, 2]]), 0, h - 6.8, z)),
    ];
  },
  hood: (w, d, h) => [ // a sloping canopy over the hob, with the flue going up the wall
    G(0, 0, w / 2, d / 2, 0.6, [[1, 0.6], [0, 0.4], [0, 5], [w * 0.2, 17, { b: d * 0.15, z: -d * 0.13 }], [w / 2 - w * 0.17, 22, { b: d / 2 - Math.min(12, d / 4), z: -d / 2 + Math.min(12, d / 4) }], [w / 2 - w * 0.17, h, { b: d / 2 - Math.min(12, d / 4), z: -d / 2 + Math.min(12, d / 4) }], [null, h, { z: -d / 2 + Math.min(12, d / 4) }]]),
    B(-w / 2 + 2, w / 2 - 2, 0.3, 0.7, -d / 2 + 3, d / 2 - 3, 0.6), ...[-1, 0, 1].map(k => ({ ...facing(turned(0, 0, [[0.9, 0], [0.8, 0.5], [0, 0.6]], DARK), k * 4, 2.7, d / 2) })),
  ],
  ovenhousing(w, d, h, it) { // tall unit: cupboard below, oven at about waist height, cupboard above
    const o0 = 85, o1 = 145, z = d / 2, parts = [
      plinth(w, d), B(-w / 2, w / 2, 8, h, -d / 2, z - 2, 0.85), R(0.35, -w / 2 + 0.6, w / 2 - 0.6, 8.4, o0 - 0.4, z - 1.9, z), R(0.35, -w / 2 + 0.6, w / 2 - 0.6, o1 + 0.4, h - 0.5, z - 1.9, z), ...oven(w, o0, o1, z),
    ];
    if (it.handles) parts.push(handle(-8, 8, o0 - 7, z), handle(-8, 8, o1 + 7, z));
    return parts;
  },
  vanity(w, d, h, it) { // cupboard with a china top and a basin sunk into it, tap behind
    const half = Math.min(w - 16, 44) / 2, hole = [-half, half, -d / 2 + 12, d / 2 - 5];
    return [
      ...SHAPES.cabinet(w, d, h - 3, { ...it, worktop: false, autoDoors: true }).flatMap(p => hollow(p, h - 3, 13)),
      ...around((x0, x1, z0, z1) => china(B(x0, x1, h - 3, h, z0, z1)), -w / 2, w / 2, -d / 2, d / 2 + 1, hole),
      ...bowl(china, hole, h, 12, 12), ...tap(0, -d / 2 + 6, h, 15, 11),
    ];
  },
  // tray, glass on the open sides (front and right), frame, rain shower. curved: the front right corner is
  // rounded, with two sliding doors that meet in the middle of the curve
  enclosure(w, d, h, it) {
    const [X, Z] = [w / 2, d / 2], r = it.curved ? curveOf(w, d) : 0, tray = SHAPES.tray(w, d, 5).map((p, i) => (i ? p : china(r ? { ...p, big: r } : p)));
    if (!r) return [
      ...tray, glassPart(B(-X, X - 1.5, 5, h, Z - 1.4, Z - 0.8)), glassPart(B(X - 1.4, X - 0.8, 5, h, -Z, Z - 1.5)),
      metal(R(0.5, X - 2.2, X, 5, h, Z - 2.2, Z)), metal(R(0.4, -X, X, h - 2, h, Z - 1.9, Z - 0.2)), metal(R(0.4, X - 1.9, X - 0.2, h - 2, h, -Z, Z)), metal(R(0.4, -X, -X + 1.8, 5, h, Z - 1.9, Z - 0.2)), metal(R(0.4, X - 1.9, X - 0.2, 5, h, -Z, -Z + 1.8)),
      upright(-X * 0.1, h * 0.45, h * 0.6, Z - 0.8), ...rainShower(-Z + 3, h),
    ];
    const cx = X - r, cz = Z - r, q = r - 1.1; // the curve's centre, and the glass's distance from it
    const round = (a0, a1, n = 18) => Array.from({ length: n + 1 }, (_, k) => { const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180; return [cx + q * Math.sin(a), cz + q * Math.cos(a)]; });
    const strip = (path, y0, y1, thick) => ({ strip: path, y0, y1, thick, c: 1 }), all = [[-X, cz + q], ...round(0, 90), [cx + q, -Z]];
    const post = (x, z) => metal(R(0.4, x - 0.9, x + 0.9, 5, h, z - 0.9, z + 0.9)), door = x => ({ ...upright(cx + x, h * 0.42, h * 0.6, cz + q + 0.2), spin: [45, cx, cz] });
    return [
      ...tray, glassPart(strip(all, 5, h - 1, 0.6)), metal(strip(all, h - 2.4, h, 1.8)), metal(strip(all, 5, 6.6, 1.8)),
      post(-X + 0.9, cz + q), post(cx + q, -Z + 0.9), post(cx, cz + q), post(cx + q, cz), metal(strip(round(44.4, 45.6, 2), 5, h - 1, 1.1)), door(-4), door(4), ...rainShower(-Z + 3, h),
    ];
  },
  screen: (w, d, h) => [glassPart(B(-w / 2 + 1, w / 2, 0.5, h, -0.4, 0.4)), R(0.4, -w / 2, -w / 2 + 2, 0, h, -1, 1), R(0.3, -w / 2, w / 2, 0, 1.2, -0.9, 0.9), T(0.7, [[w / 2 - 4, h - 1, 0], [w / 2 - 4, h - 1, -w * 0.3]])].slice(0, d > 20 ? 4 : 3),
  towelrail(w, d, h) { // two upright pipes with round bars between, in groups to hang towels from
    const x = w / 2 - 1.8, parts = [];
    for (const s of [-1, 1]) parts.push(T(1.7, [[s * x, 0.5, 0], [s * x, h - 0.5, 0]]), ball(s * x, h - 0.6, 0, 1.7, 1.2), ...[h * 0.1, h * 0.9].map(y => T(0.9, [[s * x, y, 0], [s * x, y, -d / 2]])));
    for (let y = 5, k = 0; y < h - 3; y += k % 5 === 4 ? 11 : 5.4, k++) parts.push({ ...T(1.05, [[-x, y, 0], [-x * 0.5, y, 1.1], [0, y, 1.5], [x * 0.5, y, 1.1], [x, y, 0]]), curve: true });
    return parts;
  },
  socket(w, d, h) { // faceplate, three pin slots and a switch per outlet
    const n = Math.max(1, Math.round(w / 8)), cw = w / n, parts = [R(0.4, -w / 2, w / 2, 0, h, -d / 2, d / 2)];
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + (k + 0.5) * cw;
      parts.push(B(x - 0.3, x + 0.3, h * 0.55, h * 0.7, d / 2, d / 2 + 0.1, DARK), B(x - 1.8, x - 0.8, h * 0.3, h * 0.36, d / 2, d / 2 + 0.1, DARK),
        B(x + 0.8, x + 1.8, h * 0.3, h * 0.36, d / 2, d / 2 + 0.1, DARK), { ...R(0.2, x + cw / 2 - 2.2, x + cw / 2 - 0.8, h * 0.75, h * 0.88, d / 2 - 0.2, d / 2 + 0.4, 0.92), lean: [6, h * 0.8, d / 2] });
    }
    return parts;
  },
  switch(w, d, h) { // faceplate with a rocker per light
    const n = Math.max(1, Math.round(w / 8)), cw = w / n, parts = [R(0.4, -w / 2, w / 2, 0, h, -d / 2, d / 2)];
    for (let k = 0; k < n; k++) { const x = -w / 2 + (k + 0.5) * cw; parts.push({ ...R(0.25, x - 1.6, x + 1.6, h / 2 - 2.4, h / 2 + 2.4, d / 2 - 0.3, d / 2 + 0.5, 0.93), lean: [5, h / 2, d / 2] }); }
    return parts;
  },
  pullcord: (w, d, h) => [turned(0, 0, [[w * 0.36, h - 3], [w * 0.48, h - 2], [w / 2, h]]), C(0, 0, 0.15, 0.15, 5, h - 2, '#e6e0d4'), turned(0, 0, [[0, 0], [0.7, 0.2], [1, 1.4], [0.8, 3.4], [0.35, 6], [0, 6.2]])],
  dataport: (w, d, h) => [R(0.4, -w / 2, w / 2, 0, h, -d / 2, d / 2), B(-1.8, 1.8, h / 2 - 1.5, h / 2 + 1.5, d / 2, d / 2 + 0.1, DARK)],
  walllight: (w, d, h) => [ // back plate, a curved arm, and a shade that glows when it's on
    brass(facing(turned(0, 0, [[4, 0], [4, 0.8], [3.4, 1.4], [0, 1.6]]), 0, h * 0.4, -d / 2)),
    { ...brass(T(0.7, [[0, h * 0.4, -d / 2 + 1], [0, h * 0.28, -d * 0.2], [0, h * 0.24, 0], [0, h * 0.4, d * 0.05]])), curve: true }, brass(turned(0, d * 0.05, [[0.8, h * 0.3], [1.5, h * 0.4], [1.3, h * 0.5]])),
    shade(0, d * 0.05, Math.min(w, d * 0.9) * 0.5, Math.min(w, d * 0.9) * 0.32, h * 0.38, h), { ...ball(0, h * 0.6, d * 0.05, 2.4, 3, 2.4, '#fff3dc'), glow: true },
  ],
  bookcase(w, d, h) { // shelves in a frame, with some books
    const parts = [R(0.4, -w / 2, -w / 2 + 2, 0, h, -d / 2, d / 2), R(0.4, w / 2 - 2, w / 2, 0, h, -d / 2, d / 2), B(-w / 2 + 1, w / 2 - 1, 0, h - 1, -d / 2, -d / 2 + 1, 0.9), B(-w / 2 + 1, w / 2 - 1, 0, 5, -d / 2, d / 2 - 1.5, 0.94)];
    const n = Math.max(1, Math.round((h - 7) / 35)), gap = (h - 7) / n, r = scatter(Math.round(w * 7 + h));
    for (let k = 0; k <= n; k++) parts.push(R(0.3, -w / 2 + 1.5, w / 2 - 1.5, 5 + k * gap, 7 + k * gap, -d / 2 + 0.5, d / 2 - 0.3));
    parts.pop();
    parts.push(R(0.5, -w / 2, w / 2, h - 2, h, -d / 2, d / 2));
    for (let k = 0; k < n; k++) { // a run of books from one side of each shelf, the last one leaning
      const y = 7 + k * gap, room = gap - 4, run = (w - 6) * (0.35 + r() * 0.4), left = r() < 0.5 ? 1 : -1, deep = Math.min(d - 6, 21);
      let x = 0;
      while (x < run) {
        const t = 1.8 + r() * 2.6, tall = Math.min(room, 17 + r() * 10), a = left * (-w / 2 + 2.4 + x), b = left * (-w / 2 + 2.4 + x + t);
        parts.push(R(0.25, Math.min(a, b), Math.max(a, b) - 0.15, y, y + tall, d / 2 - 3 - deep * (0.85 + r() * 0.15), d / 2 - 3 - r() * 1.5, BOOKS[Math.floor(r() * BOOKS.length)]));
        x += t;
      }
    }
    return parts;
  },
  bed(w, d, h) { // padded headboard, mattress, a duvet turned down at the top, pillows and a throw
    const head = 9, rail = 30, top = 54, z0 = -d / 2 + head, z1 = d / 2, X = w / 2, n = Math.max(2, Math.round(w / 26)), pw = (w - 2) / n, over = z0 + 48, parts = [
      ...legs(w, d, 11, { top: 2.6, foot: 1.7, inset: 4, splay: 1, round: true }).map(wooden), cushion(2.5, 0, [-X, X, 10, rail, z0 - 1, z1], 0.86),
      cushion(5, [0.4, 0.4, 0.4], [-X + 2.5, X - 2.5, rail - 2, top - 5, z0 + 1, z1 - 2.5], '#f4f2ee'), B(-X + 1, X - 1, 8, h - 3, -d / 2, -d / 2 + 4, 0.85),
      cushion(5, [0.6, 2, 0.6], [-X + 0.8, X - 0.8, top - 21, top - 1, over + 4, z1 - 0.4], '#efece5', { crease: 1.4 }), cushion(3, [0.4, 1, 0.8], [-X + 0.3, X - 0.3, top - 16, top + 1.4, over - 9, over + 11], '#fbfaf7', { crease: 0.4 }),
      cushion(3.4, [0.5, 1.6, 0.4], [-X + 0.5, X - 0.5, top - 22, top + 0.6, z1 - d * 0.27, z1 - d * 0.08], 1.04, { crease: 0.7 }),
    ];
    for (let i = 0; i < n; i++) parts.push(cushion(3, [0.3, 0.3, 1.6], [-X + 1 + i * pw, -X + 1 + (i + 1) * pw, 12, h, -d / 2 + 2.8, z0 - 1.4]));
    const pillows = w >= 120 ? [[-X + 6, -2], [2, X - 6]] : [[-X + 10, X - 10]];
    for (const [a, b] of pillows) parts.push(cushion(1.5, [-1.5, 6.5, -1.5], [a, b, top - 0.5, top + 3, z0 + 3, z0 + 42], '#ffffff', { crease: 0.8, lean: [-9, top - 2, z0 + 38] }));
    return parts;
  },
  // climbs away from the front: the bottom step is at the front. Each tread's nose stands out over its riser.
  stairs(w, d, h) {
    const n = stepCount(h), rise = h / n, run = d / n;
    return Array.from({ length: n }, (_, k) => {
      const y = (k + 1) * rise, z = d / 2 - k * run;
      return [B(-w / 2 + 0.5, w / 2 - 0.5, 0, y - 3, z - run, z - 2.2, 0.86), R(0.9, -w / 2, w / 2, y - 3, y, z - run - 2.2 + (k === n - 1 ? 2.2 : 0), z)];
    }).flat();
  },
  // ridge runs side to side (along w); slopes fall to the front and back
  gable(w, d, h) {
    const [x, z] = [w / 2, d / 2];
    return [
      { tris: [...quad([-x, 0, z], [x, 0, z], [x, h, 0], [-x, h, 0]), ...quad([x, 0, -z], [-x, 0, -z], [-x, h, 0], [x, h, 0])], c: 1 },
      { tris: [[-x, 0, -z], [-x, 0, z], [-x, h, 0], [x, 0, z], [x, 0, -z], [x, h, 0]], c: GABLE_END },
    ];
  },
  hip(w, d, h) {
    const [x, z] = [w / 2, d / 2], r = Math.max(0, x - z); // 45° hips in plan
    return [{ tris: [
      ...quad([-x, 0, z], [x, 0, z], [r, h, 0], [-r, h, 0]), ...quad([x, 0, -z], [-x, 0, -z], [-r, h, 0], [r, h, 0]),
      [-x, 0, -z], [-x, 0, z], [-r, h, 0], [x, 0, z], [x, 0, -z], [r, h, 0],
    ], c: 1 }];
  },
  radiator(w, d, h) { // a panel pressed into ribs, a grille along the top, and a valve at the foot
    const parts = [R(0.8, -w / 2 + 0.5, w / 2 - 0.5, 0, h - 1, d / 2 - 2.6, d / 2 - 1), R(0.6, -w / 2, w / 2, h - 2.4, h, -d / 2 + 2, d / 2), B(-w / 2 + 2, w / 2 - 2, 2, h - 3, -d / 2 + 2.5, d / 2 - 3, 0.8)];
    const n = Math.max(3, Math.round((w - 6) / 3.4)), step = (w - 6) / n;
    for (let k = 0; k < n; k++) { const x = -w / 2 + 3 + (k + 0.5) * step; parts.push(R(0.7, x - step * 0.33, x + step * 0.33, 3, h - 4.5, d / 2 - 1.8, d / 2 - 0.1)); }
    for (let x = -w / 2 + 3; x < w / 2 - 2; x += 3) parts.push(B(x, x + 1.4, h - 0.1, h + 0.05, -d / 2 + 3, d / 2 - 1.2, 0.5));
    return [...parts, metal(T(0.75, [[w / 2 - 1, 3, 0], [w / 2 + 2.6, 3, 0], [w / 2 + 2.6, -4, 0]])), china(turned(w / 2 + 2.6, 0, [[1.3, 3], [1.7, 4], [1.6, 8.5], [1.2, 9.2], [0, 9.3]]))];
  },
  columns(w, d, h) { // round columns, two deep, joined at the head and foot
    const n = Math.max(2, Math.round(w / 5)), cw = w / n, r = Math.min(1.5, cw * 0.32), parts = [];
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + (k + 0.5) * cw;
      for (const s of [-1, 1]) parts.push(T(r, [[x, 3.4, s * d * 0.28], [x, h - 3.4, s * d * 0.28]]));
      parts.push(R(1.9, x - cw * 0.47, x + cw * 0.47, h - 5.2, h, -d / 2 + 0.5, d / 2 - 0.5), R(1.9, x - cw * 0.47, x + cw * 0.47, 0, 5.2, -d / 2 + 0.5, d / 2 - 0.5));
    }
    return parts;
  },
  fireplace(w, d, h) { // surround with a stepped mantel, dark firebox with a grate and logs, stone hearth
    const leg = w * 0.18, open = h * 0.7, z = d / 2 - 15, back = -d / 2, X = w / 2, parts = [
      B(-X + leg, X - leg, 4, open, back, back + 3, '#1f1f20'), B(-X + leg - 4, -X + leg + 0.3, 4, open, back, z - 1, '#2b2b2c'), B(X - leg - 0.3, X - leg + 4, 4, open, back, z - 1, '#2b2b2c'),
      R(0.5, -X + 1, X - 1, open, h - 10, back, z - 1), R(0.5, -X + leg + 3, X - leg - 3, open + 4, h - 14, z - 1.2, z + 0.4),
      R(1, -X - 1, X + 1, h - 11, h - 7.5, back, z + 2), R(1, -X - 3, X + 3, h - 8, h - 4, back, z + 3.5), R(0.8, -X - 5, X + 5, h - 4.4, h, back, z + 5),
      { ...R(0.8, -X + 5, X - 5, 0, 4, back, d / 2, '#8e8d8a'), surface: 'stone' },
    ];
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [-X, -X + leg] : [X - leg, X];
      parts.push(R(0.6, a + 1, b - 1, 3, h - 10, back, z), R(0.6, a, b, 3, 17, back, z + 1.5), R(0.5, a + leg * 0.24, b - leg * 0.24, 22, h - 16, z - 0.4, z + 0.8), R(0.6, a, b, h - 14, h - 10, back, z + 1.2));
    }
    const gw = (w - 2 * leg) * 0.32, gz = back + (z - back) * 0.55;
    for (let k = 0; k <= 4; k++) parts.push(T(0.8, [[-gw + (k * gw) / 2, 9, gz - 6], [-gw + (k * gw) / 2, 9, gz + 6], [-gw + (k * gw) / 2, 15, gz + 7]], '#18181a'));
    parts.push(...[-gw, gw].map(x => T(0.9, [[x, 4, gz], [x, 9, gz]], '#18181a')), ...[[-0.9, 0.8, 12, -3, 3.4], [-0.75, 0.95, 12, 3.5, 3.1], [-0.6, 0.7, 17.5, 0.5, 2.9]].map(([a, b, y, dz, r], k) => ({ ...T([r, r * 0.88], [[a * gw, y, gz + dz], [b * gw, y + 1 + k, gz + dz + (k - 1) * 2]], k % 2 ? '#7d5c41' : '#5f432f'), surface: 'wood' })));
    return parts;
  },
  pendant: (w, d, h) => [ // a metal dome on a cable, pale inside, with the bulb showing
    C(0, 0, 0.35, 0.35, h * 0.44, h, 0.9), turned(0, 0, [[5.4, h - 2.6], [6, h - 1.6], [6, h], [0, h]], 0.95), brass(turned(0, 0, [[2.6, h * 0.42], [2.6, h * 0.5], [1.4, h * 0.54], [0.5, h * 0.55]])),
    { ...turned(0, 0, [[w * 0.485, 0], [w / 2, 0], [w * 0.49, h * 0.09], [w * 0.44, h * 0.2], [w * 0.34, h * 0.31], [w * 0.2, h * 0.39], [w * 0.07, h * 0.43], [0, h * 0.43]]), glow: false },
    { ...turned(0, 0, [[0, h * 0.41], [w * 0.19, h * 0.375], [w * 0.325, h * 0.295], [w * 0.425, h * 0.19], [w * 0.475, h * 0.085], [w * 0.485, 0]], '#f3ead9'), glow: true },
    { ...ball(0, h * 0.2, 0, w * 0.085, w * 0.1, w * 0.085, '#fff3dc'), glow: true },
  ],
  flush: (w, d, h) => h < 4 // a downlight: a metal ring round the lamp; else a glass dome on a base
    ? [{ ...turned(0, 0, [[w * 0.36, 0.4], [w * 0.4, -0.3], [w / 2, 0], [w / 2, h], [0, h]]), glow: false }, { ...turned(0, 0, [[0, 0.3], [w * 0.36, 0.3]], '#fff3dc'), glow: true }]
    : [turned(0, 0, [[w * 0.44, h - 3], [w * 0.46, h - 2.4], [w * 0.46, h], [0, h]], 0.9), turned(0, 0, [[0, 0], [w * 0.16, h * 0.03], [w * 0.31, h * 0.14], [w * 0.42, h * 0.32], [w * 0.485, h * 0.55], [w / 2, h * 0.74], [w * 0.44, h * 0.8], [0, h * 0.8]])],
  monitor(w, d, h, it) { // screen on a stand: foot, neck behind, black glass at the front (+z)
    const ph = Math.min(h - 6, w * 0.62), y0 = h - ph, b = 1.2;
    return [
      { ...slab(0, 0, w * 0.15, d / 2, it.chin ? 1 : 3, 0, 0.9, 0.3, 0.92) }, { ...R(0.6, -w * 0.07, w * 0.07, 0.5, y0 + ph * 0.55, -3.6, -2.2, 0.92), lean: [-4, y0 + ph * 0.5, -2.5] }, slab3(w * 0.12, y0 + ph * 0.35, y0 + ph * 0.65, -2.6, -1.4),
      R(0.9, -w / 2, w / 2, y0, h, -1.5, 1.05),
      { ...B(-w / 2 + b, w / 2 - b, y0 + (it.chin ? ph * 0.2 : b), h - b, 1, 1.2, '#16171a'), screen: true },
    ];
  },
  laptop(w, d, h) { // base with keys and a trackpad, and the lid tipped back
    const keys = [], X = w / 2 - 2.4, z0 = -d / 2 + 5, deep = d * 0.42;
    for (let r = 0; r < 5; r++) for (let k = 0; k < 13; k++) keys.push(B(-X + (k * 2 * X) / 13 + 0.12, -X + ((k + 1) * 2 * X) / 13 - 0.12, 1.4, 1.62, z0 + (r * deep) / 5 + 0.12, z0 + ((r + 1) * deep) / 5 - 0.12, '#26272a'));
    const lean = [9, 1.2, -d / 2 + 4];
    return [
      slab(0, 1, w / 2, d / 2 - 1, 1.6, 0, 1.45, 0.4), ...keys, slab(0, d / 2 - d * 0.19, w * 0.2, d * 0.14, 0.8, 1.3, 1.5, 0.05, 0.92), { ...T(0.55, [[-w * 0.36, 1.3, -d / 2 + 3.4], [w * 0.36, 1.3, -d / 2 + 3.4]], DARK) },
      { ...R(0.35, -w / 2, w / 2, 1.2, h, -d / 2 + 3.1, -d / 2 + 3.9), lean }, { ...B(-w / 2 + 0.7, w / 2 - 0.7, 2.6, h - 0.7, -d / 2 + 3.9, -d / 2 + 4, '#16171a'), screen: true, lean },
    ];
  },
  macmini: (w, d, h) => [slab(0, 0, w / 2, d / 2, 2.8, 0.5, h, 0.4), slab(0, 0, w * 0.38, d * 0.38, null, 0, 0.6, 0.2, DARK), ...[-0.24, -0.12].map(k => B(k * w - 0.45, k * w + 0.45, h * 0.32, h * 0.32 + 0.3, d / 2 - 0.1, d / 2 + 0.05, DARK))],
  macstudio: (w, d, h) => [slab(0, 0, w / 2, d / 2, 3.4, 0.6, h, 0.5), slab(0, 0, w * 0.42, d * 0.42, null, 0, 0.7, 0.2, DARK), ...[-0.32, -0.24].map(k => B(k * w - 0.45, k * w + 0.45, h * 0.3, h * 0.3 + 0.3, d / 2 - 0.1, d / 2 + 0.05, DARK)), B(w * 0.12, w * 0.26, h * 0.3, h * 0.3 + 0.25, d / 2 - 0.1, d / 2 + 0.05, DARK)],
  tv(w, d, h, it) { // a slim panel, thicker low down behind; on two feet unless it's up on a wall
    const foot = w * 0.36, parts = [R(0.7, -w / 2, w / 2, 0, h, d / 2 - 2.4, d / 2), R(1.6, -w * 0.32, w * 0.32, h * 0.1, h * 0.6, -d / 2, d / 2 - 2, 0.9), { ...B(-w / 2 + 0.9, w / 2 - 0.9, 1.4, h - 0.9, d / 2, d / 2 + 0.2, '#16171a'), screen: true }];
    if (it.feet ?? (it.elev >= 5 && it.elev <= 70)) for (const s of [-1, 1]) parts.push({ ...T([0.7, 0.6], [[s * foot, 1, d / 2 - 1.2], [s * (foot + 1), -4.6, 11]], '#2b2b2d'), surface: 'woodwork' }, { ...T([0.7, 0.6], [[s * foot, 1, d / 2 - 1.2], [s * (foot + 1), -4.6, -9]], '#2b2b2d'), surface: 'woodwork' });
    return parts;
  },
  lamp(w, d, h) { // a fabric shade, open top and bottom: on a slim pole, or a rounded china base if it's a table lamp
    const s = shadeHeight(h), y = h - s, r = w / 2, bulb = { ...ball(0, y + s * 0.42, 0, 2.6, 3.4, 2.6, '#fff3dc'), glow: true };
    const base = h > 90
      ? [turned(0, 0, [[0, 0], [w * 0.34, 0], [w * 0.35, 0.8], [w * 0.33, 1.8], [w * 0.08, 2.6], [1.1, 4]], DARK), C(0, 0, 0.9, 0.9, 3, y + s * 0.35, DARK)].map(p => ({ ...p, surface: 'woodwork' }))
      : [gloss(turned(0, 0, [[0, 0], [w * 0.2, 0], [w * 0.21, 1], [w * 0.19, 1.8], [w * 0.26, y * 0.22], [w * 0.3, y * 0.42], [w * 0.27, y * 0.62], [w * 0.15, y * 0.8], [w * 0.075, y * 0.88], [w * 0.07, y * 0.94]], '#dcd5c6')), brass(C(0, 0, 0.6, 0.8, y * 0.9, y + s * 0.35))];
    return [...base, shade(0, 0, r, r * 0.68, y, h), brass(T(0.25, [[-r * 0.72, h - 1.5, 0], [r * 0.72, h - 1.5, 0]])), bulb];
  },
  plant(w, d, h, it) { // a leafy plant in a pot: rings of leaves, the outer ones lower and drooping
    const pot = h * 0.27, r = Math.min(w, d) / 2, pr = r * 0.62, parts = [
      { ...turned(0, 0, [[0, 0], [pr * 0.72, 0], [pr * 0.78, pot * 0.1], [pr * 0.95, pot * 0.8], [pr, pot * 0.82], [pr, pot], [pr * 0.9, pot], [pr * 0.88, pot * 0.88]], '#b06a48'), surface: 'paint' }, { ...C(0, 0, pr * 0.89, pr * 0.89, pot * 0.8, pot * 0.9, '#3d2e24'), surface: 'paint' },
    ], rnd = scatter(Math.round(w * 13 + h)), tall = h - pot, n = 26;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), turn = k * 137.5 + rnd() * 20, a = (turn * Math.PI) / 180, up = pot + tall * (0.1 + 0.68 * t), out = r * (0.3 - 0.2 * t), len = Math.min(r * (0.78 - 0.12 * t), tall * 0.42), rise = 20 + 58 * t;
      const x = Math.cos(a) * out, z = Math.sin(a) * out;
      parts.push({ ...T([0.45, 0.3], [[Math.cos(a) * pr * 0.2, pot * 0.88, Math.sin(a) * pr * 0.2], [x * 0.55, pot + (up - pot) * 0.6, z * 0.55], [x, up, z]], 0.8), curve: true });
      parts.push({ leaf: [x, up, z], len, wide: len * (0.42 + rnd() * 0.1), turn, rise, droop: 45 + rnd() * 30, c: [0.86, 1, 1.16][k % 3] });
    }
    return parts;
  },
  bath(w, d, h) { // a rolled rim, sloping inside, with the taps at one end of the long side (as on the plan)
    const long = w >= d, a = w / 2, b = d / 2, e = Math.min(7, Math.min(w, d) * 0.1), deep = h * 0.24, tx = long ? -a + e * 0.62 : 0, tz = long ? 0 : -b + e * 0.62;
    const wx = long ? -a + 26 : 0, wz = long ? 0 : -b + 26;
    return [
      G(0, 0, a, b, 5, [[1.2, 0], [1.2, h - 4], [0, h - 3.4], [0, h - 1], [0.4, h - 0.3], [1.2, h], [e - 1, h, { c: 20 }], [e, h - 0.6, { c: 20 }], [e + 1.5, h - 5, { c: 19 }], [e + 6, deep + 6, { c: 17 }], [e + 9, deep + 1.5, { c: 15 }], [e + 13, deep, { c: 12 }], [null, deep - 0.3]]),
      metal(slab(wx, wz, 2.8, 2.8, null, deep - 0.4, deep + 0.4, 0.2)), ...tap(tx, tz, h, 14, 13, long ? 90 : 0),
    ];
  },
  toilet(w, d, h) { // cistern with a button, a shaped pan, seat and lid
    const tank = Math.min(18, d * 0.28), z0 = -d / 2, len = d - tank, a = w * 0.45, b = len / 2, z = z0 + tank + b, seat = Math.min(42, h * 0.52);
    return [
      R(2.4, -w / 2, w / 2, seat - 3, h - 3, z0, z0 + tank), R(1.2, -w / 2 - 0.4, w / 2 + 0.4, h - 3.4, h, z0, z0 + tank + 0.6), metal(turned(0, z0 + tank / 2, [[2.6, h - 0.2], [2.5, h + 0.5], [0, h + 0.6]])),
      G(0, z - 1, a, b + 1, a * 0.97, [[a * 0.42, 0, { b: b * 0.24, z: -b * 0.12 }], [a * 0.44, 3, { b: b * 0.26, z: -b * 0.13 }], [a * 0.47, seat * 0.4, { b: b * 0.28, z: -b * 0.14 }], [a * 0.3, seat * 0.62, { b: b * 0.2, z: -b * 0.1 }], [a * 0.1, seat * 0.84, { b: b * 0.07, z: -b * 0.03 }], [1, seat - 3.4], [1, seat - 2], [null, seat - 2]]),
      R(3, -a * 0.58, a * 0.58, 0, seat - 2.4, z0 + 0.5, z0 + tank + b * 0.7), // back to the wall, under the cistern
      slab(0, z, a, b - 0.2, a * 0.97, seat - 2, seat - 0.4, 0.6, 0.97), slab(0, z, a, b - 0.2, a * 0.97, seat - 0.2, seat + 1.6, 0.8),
    ];
  },
  basin(w, d, h) { // a china bowl on a pedestal, tap at the back
    const a = w / 2, b = d / 2, e = Math.min(4, w * 0.08), back = d * 0.09;
    return [
      G(0, -b + 15, 10, 9, 8, [[0, 0], [0, 2], [2, 5], [3, h * 0.35], [2.4, h * 0.6], [0.4, h - 14]]),
      G(0, 0, a, b, 9, [[a * 0.62, h - 17, { b: b * 0.55, z: -b * 0.12 }], [a * 0.34, h - 14, { b: b * 0.32, z: -b * 0.06 }], [a * 0.1, h - 8], [0.6, h - 4], [0, h - 2.4], [0, h - 0.8], [0.8, h], [e, h, { b: e + back, z: back - 1, c: b * 0.66 }], [e + 1, h - 0.8, { b: e + back + 0.6, z: back - 1, c: b * 0.66 }], [a * 0.36, h - 7, { b: b * 0.5, z: back - 1, c: b * 0.5 }], [a * 0.6, h - 11, { b: b * 0.68, z: back - 1, c: b * 0.3 }], [null, h - 12, { z: back - 1 }]]),
      metal(slab(0, back - 1, 2.2, 2.2, null, h - 12.2, h - 11.2, 0.2)), ...tap(0, -b + 4.5, h, 13, 10),
    ];
  },
  frame(w, d, h, it) { // a moulded frame; a picture has a pale mount round it
    const f = Math.min(it.type === 'mirror' ? 3.4 : 2.4, w * 0.1), X = w / 2, z = d / 2, m = it.type === 'picture' ? Math.min(6, w * 0.12) : 0, side = (x0, x1, y0, y1) => R(0.7, x0, x1, y0, y1, -z, z);
    const parts = [side(-X, X, 0, f), side(-X, X, h - f, h), side(-X, -X + f, 0, h), side(X - f, X, 0, h), B(-X + 1, X - 1, 1, h - 1, -z, -z + 0.8, 0.7)];
    if (m) parts.push(B(-X + f - 0.3, X - f + 0.3, f - 0.3, h - f + 0.3, -z + 0.8, z - 1.2, '#f6f3ec'), B(-X + f + m, X - f - m, f + m, h - f - m, z - 1.2, z - 1.1, it.inner || '#dfe8ec'));
    else parts.push(gloss(B(-X + f - 0.3, X - f + 0.3, f - 0.3, h - f + 0.3, -z + 0.8, z - 1, it.inner || '#dfe8ec')));
    return parts;
  },
};
// How round a curved enclosure's corner is: 55 cm, as most are made, or less if it's small.
export const curveOf = (w, d) => Math.max(10, Math.min(55, Math.min(w, d) - 20));
// A riser up the back wall to a wide shower head, and the bar valve.
const rainShower = (z, h) => [
  { ...metal(T(1, [[0, 100, z], [0, h - 26, z], [0, h - 15, z + 1], [0, h - 11, z + 6], [0, h - 10.5, z + 14], [0, h - 11.5, z + 18], [0, h - 14, z + 19]])), curve: true },
  metal(turned(0, z + 19, [[0, h - 16.5], [11, h - 16.5], [11.2, h - 16], [10.6, h - 15.3], [3, h - 14.6], [1.4, h - 13]])),
  metal(R(1.4, -13, 13, 98, 102, z - 2, z + 2.4)), metal(turnedAcross(-15.5, 100, z, 2.4, 3)), metal(turnedAcross(12.5, 100, z, 2.4, 3)),
];
// A fabric shade: r0 across at the bottom, r1 at the top, open at both, with an inside.
function shade(x, z, r0, r1, y0, y1) {
  return turned(x, z, [[r0 - 0.4, y0], [r0, y0], [r1, y1], [r1 - 0.4, y1], [r0 - 0.4, y0]]);
}
// An oven's front between two heights: controls along the top, a glass door, and a handle.
function oven(w, y0, y1, z) {
  const X = w / 2 - 0.6, split = y1 - 11, black = p => gloss({ ...p, c: '#1c1c1e' });
  return [
    black(R(0.5, -X, X, y0, split - 0.3, z - 1.9, z)), black(R(0.5, -X, X, split, y1, z - 1.9, z)), gloss(R(0.4, -X + 6, X - 6, y0 + 8, split - 12, z - 0.2, z + 0.15, '#33383e')),
    handle(-X + 6, X - 6, split - 6, z), gloss(B(-6, 6, split + 3.5, split + 7.5, z, z + 0.1, '#3f4b55')),
    ...[-1, 1].map(s => metal(facing(turned(0, 0, [[2.1, 0], [2, 1.7], [1.6, 2.1], [0, 2.1]]), s * (X - 11), split + 5.5, z))),
  ];
}
const turnedAcross = (x, y, z, r, len) => T(r, [[x, y, z], [x + len, y, z]]); // a round knob on its side
const slab3 = (half, y0, y1, z0, z1) => R(0.5, -half, half, y0, y1, z0, z1, 0.92); // the mount behind a screen

// What a piece is made of. Colours scaled past white stop at white (see view3d.js).
export function parts(it) {
  const def = BY_TYPE[it.type] || {};
  return (SHAPES[it.type] || SHAPES[def.shape] || SHAPES.box)(it.w, it.d, it.h, { ...def, ...it }); // the item's own settings win
}

// How many glass panels a bi-fold door of this width has (about 80 cm each, at least two).
export const bifoldPanels = width => Math.max(2, Math.round(width / 80));
