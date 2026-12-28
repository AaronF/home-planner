import assert from 'node:assert/strict';
import { quantities, tins } from './src/quantities.js';
import { checkLayout } from './src/checks.js';
import { electricChecks, wetAreas, zoneAt } from './src/electrics.js';
import { isNewer } from './electron/updates.js';
import { BY_TYPE, TILTS, parts, tiltDims, tvDims, tvInches } from './src/furniture.js';
import { solid } from './src/solids.js';
import { area, wallInfo, outerPoints, wallCells, wallRails, railGap, railSegments, centroid, pointInPolygon, itemCorners, inItem, itemExtent, linkWalls, interiorPoint, bayOutline, sunPosition, sunTimes, thicknessAt, wallQuads, solarTime, labelSpot, dist, shorten } from './src/geom.js';
import { stand } from './src/stacking.js';
import { painted, columns } from './src/compare.js';
import { exampleHome } from './src/example.js';

const sq = [[0, 0], [400, 0], [400, 300], [0, 300]];
const rev = [...sq].reverse();

assert.equal(area(sq), 120000);
assert.equal(area(rev), -120000);

// inward normals point into the room whichever way it was drawn
for (const pts of [sq, rev]) {
  const c = centroid(pts);
  for (const w of wallInfo(pts)) {
    const mid = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
    assert.ok(pointInPolygon([mid[0] + w.n[0], mid[1] + w.n[1]], pts));
    assert.ok((c[0] - mid[0]) * w.n[0] + (c[1] - mid[1]) * w.n[1] > 0);
  }
}
assert.deepEqual(outerPoints(sq, 10).map(p => p.map(Math.round)), [[-10, -10], [410, -10], [410, 310], [-10, 310]]);
// per-wall thickness: top wall 30 thick, others 10
assert.deepEqual(outerPoints(sq, [30, 10, 10, 10]).map(p => p.map(Math.round)), [[-10, -30], [410, -30], [410, 310], [-10, 310]]);

// wall 400 long, 240 high, one door, split at dado 90
const door = { type: 'door', offset: 100, width: 80, height: 200 };
const cells = wallCells(400, 240, [door], [90]);
const cellArea = cells.reduce((s, c) => s + (c.u1 - c.u0) * (c.v1 - c.v0), 0);
assert.equal(cellArea, 400 * 240 - 80 * 200);
assert.ok(cells.every(c => c.v1 <= 90 || c.v0 >= 90), 'cells straddle the dado line');

// window over the rail band blocks it, window above doesn't
const win = { type: 'window', offset: 250, width: 100, height: 100, sill: 100 };
assert.deepEqual(railSegments(400, 240, [door, win], 86, 94), [[0, 100], [180, 400]]);
assert.deepEqual(railSegments(400, 240, [win], 80, 99), [[0, 400]]);

// furniture is held off a wall by its rail, only where the two meet
{
  const room = { height: 240, points: sq, walls: sq.map((_, i) => ({ openings: i ? [] : [door], dado: { on: i !== 2, height: 200, noRail: i === 3 } })) };
  const rails = wallRails(room, room.walls), top = wallInfo(sq)[0], gap = (x, h, more) => railGap({ x, y: 30, w: 60, d: 60, h, rot: 0, ...more }, top, rails[0]);
  assert.deepEqual(rails.map(Boolean), [true, true, false, false], 'only where there’s a rail');
  assert.equal(gap(300, 220), 2, 'a tall wardrobe');
  assert.equal(gap(300, 196), 0, 'under it');
  assert.equal(gap(300, 20, { elev: 204 }), 0, 'over it');
  assert.equal(gap(300, 20, { elev: 190 }), 2, 'hung across it');
  assert.equal(gap(140, 220, { w: 80 }), 0, 'in the doorway, where it stops');
  assert.equal(gap(140, 220, { w: 90 }), 2, 'wider than the doorway');
}

// a 200x100 item turned 90° occupies 100 wide, 200 deep
const sofa = { x: 0, y: 0, w: 200, d: 100, rot: 90 };
assert.deepEqual(itemCorners(sofa).map(p => p.map(v => Math.round(v) + 0)), [[50, -100], [50, 100], [-50, 100], [-50, -100]]);
assert.ok(inItem([40, 90], sofa) && !inItem([90, 40], sofa));
assert.equal(Math.round(itemExtent(sofa, [1, 0])), 50);

// two rooms 10 apart: A's right wall and B's left wall are one wall; B's door cuts A too
const mk = (pts, t = 10) => ({ height: 240, points: pts, walls: pts.map(() => ({ thickness: t, openings: [] })) });
const A = mk(sq), B = mk([[410, 0], [700, 0], [700, 300], [410, 300]], 30);
B.walls[3].openings.push({ type: 'door', offset: 100, width: 80, height: 200, sill: 0 });
const links = linkWalls([A, B]);
assert.equal(links[0][1].partners.length, 1);
assert.deepEqual(links[1][3].spans, [[0, 300, 10]], 'thick wall capped at the gap');
assert.deepEqual(links[0][1].openings.map(o => [o.offset, o.width, o.foreign]), [[120, 80, true]]);
assert.equal(links[0][0].partners.length + links[0][2].partners.length + links[0][3].partners.length, 0);
// a porch on part of a 25 cm front wall: only the shared stretch is thin, the rest stays 25
const front = mk(sq, 25), porch = mk([[200, 310], [400, 310], [400, 400], [200, 400]], 25);
const pl = linkWalls([front, porch]);
assert.deepEqual(pl[0][2].spans, [[0, 200, 10], [200, 400, 25]]); // wall 3 runs right to left: the shared part is first
assert.equal(thicknessAt(pl[0][2], 100), 10);
assert.equal(thicknessAt(pl[0][2], 300), 25);
assert.equal(wallQuads(front.points, pl[0].map(l => l.spans))[2].length, 2, 'drawn as two stretches');

// thin L: the centroid lands in the notch, the interior point doesn't
const thinL = [[0, 0], [400, 0], [400, 100], [100, 100], [100, 400], [0, 400]];
assert.ok(!pointInPolygon(centroid(thinL), thinL));
assert.ok(pointInPolygon(interiorPoint(thinL), thinL));
assert.deepEqual(interiorPoint(sq), centroid(sq));

// bay on the top wall of sq (outside is -y): 45° sides, sticks out beyond the 10 cm wall
const top = wallInfo(sq)[0];
assert.deepEqual(bayOutline(top, 10, { u0: 100, u1: 280 }, { bay: 'angled', bayDepth: 45 }), [[100, -10], [145, -55], [235, -55], [280, -10]]);
assert.deepEqual(bayOutline(top, 10, { u0: 100, u1: 280 }, { bay: 'square' }).map(p => p[1]), [-10, -55, -55, -10]);

// quantities: a 400 x 300 room, 250 high, one 80 x 200 door, one 100 x 100 window at sill 100
const wallq = extra => ({ thickness: 10, paint: '#ffffff', dado: { on: false, height: 100, rail: '#fff', below: '#000000' }, skirting: { on: true, height: 15, colour: '#fff' }, openings: [], ...extra });
const qroom = { id: 'q', level: 'g', height: 250, points: sq, floor: { material: 'wood', colour: '#b48a5f' },
  walls: [wallq({ openings: [{ type: 'door', offset: 50, width: 80, height: 200, sill: 0 }] }), wallq(), wallq({ openings: [{ type: 'window', offset: 100, width: 100, height: 100, sill: 100 }] }),
    wallq({ dado: { on: true, height: 100, rail: '#fff', below: '#000000', finish: { type: 'tiles', pattern: 'metro', colour2: '#ccc' } } })],
  items: [{ type: 'chair', name: 'Chair', price: 40 }, { type: 'chair', name: 'Chair', price: 40 }, { type: 'sofa3', name: 'Sofa' }] };
const q = quantities({ levels: [{ id: 'g' }], rooms: [qroom] });
const white = q.paint.find(p => p.colour === '#ffffff');
// walls 4+3+4+3 = 14 m x 2.5 = 35 m², less door 1.6, window 1.0, tiled 3 x 1 = 3 -> 29.4 m²
assert.equal(+white.area.toFixed(2), 29.4);
assert.equal(+white.litres.toFixed(2), 4.9); // 2 coats at 12 m²/L
assert.deepEqual(tins(4.9), { 5: 1, 2.5: 0, 1: 0 });
assert.deepEqual(tins(5.8), { 5: 1, 2.5: 0, 1: 1 });
assert.deepEqual(tins(6.2), { 5: 1, 2.5: 1, 1: 0 });
assert.deepEqual(tins(8.2), { 5: 1, 2.5: 1, 1: 1 });
assert.equal(q.tiles[0].count, Math.ceil(3 * 1.1 / 0.02)); // 3 m² of 20 x 10 cm tiles + 10%
assert.equal(+q.floors[0].area.toFixed(2), 12);
assert.equal(+q.skirting[0].length.toFixed(2), 14 - 0.8); // round the room, not across the door
assert.equal(q.total, 80);
assert.equal(q.unpriced, 1);
// wallpaper: a 4 m wall, 2.5 m high: 8 drops of 2.6 m, 3 drops per roll -> 3 rolls
const papered = quantities({ levels: [{ id: 'g' }], rooms: [{ ...qroom, items: [], walls: qroom.walls.map((w, i) => i ? { ...w, skirting: { ...w.skirting, on: false } } : { ...w, openings: [], finish: { type: 'wallpaper', pattern: 'stripes', colour2: '#000' } }) }] });
assert.equal(papered.wallpaper[0].drops, 8);
assert.equal(papered.wallpaper[0].rolls, 3);

// sun at 52°N: high and due south at midsummer noon, east in the morning, set by 9pm in December
const deg = r => Math.round((r * 180) / Math.PI);
const june = sunPosition(52, 6, 12);
assert.ok(Math.abs(deg(june.alt) - 61) <= 1 && deg(june.az) === 180);
assert.ok(deg(sunPosition(52, 3, 9).az) > 100 && deg(sunPosition(52, 3, 9).az) < 150); // morning: south-east
assert.ok(sunPosition(52, 12, 21).alt < 0);

// by the clock: noon in June is about 11 by the sun (summer time); in December they agree; early November runs fast
assert.ok(Math.abs(solarTime(6, 13, 1) - 12) < 0.05);
assert.ok(Math.abs(solarTime(12, 12) - 12) < 0.12);
assert.ok(solarTime(11, 12) - 12 > 0.22);
assert.ok(sunPosition(52, 6, solarTime(6, 21, 1)).alt > 0 && sunPosition(52, 6, solarTime(6, 21.5, 1)).alt < 0, 'June sunset is between 9 and half past');

// room names: in the middle if it's clear, beside a bed that's there, nowhere if it's full
const middle = labelSpot(sq, 60, 30, []);
assert.ok(dist(middle, [200, 150]) < 1);
const bedAt = [[130, 50], [270, 50], [270, 250], [130, 250]], beside = labelSpot(sq, 60, 30, [bedAt], 10);
assert.ok(beside && (beside[0] + 30 <= 130 || beside[0] - 30 >= 270 || beside[1] + 15 <= 50 || beside[1] - 15 >= 250), JSON.stringify(beside));
assert.equal(labelSpot(sq, 60, 30, [sq.map(([x, y]) => [x * 1.1 - 20, y * 1.1 - 15])]), null);

// comparing paint: only the walls asked for change, and the plan itself doesn't
const mineToo = { rooms: [{ id: 'a', walls: [{ paint: '#111111' }, { paint: '#222222' }] }, { id: 'b', walls: [{ paint: '#333333' }] }] };
assert.deepEqual(painted(mineToo, 'a', '1', '#ffffff').rooms.map(r => r.walls.map(w => w.paint)), [['#111111', '#ffffff'], ['#333333']]);
assert.deepEqual(painted(mineToo, 'a', 'all', '#ffffff').rooms[0].walls.map(w => w.paint), ['#ffffff', '#ffffff']);
assert.equal(mineToo.rooms[0].walls[0].paint, '#111111');
assert.deepEqual([columns(2), columns(3), columns(4), columns(2, true)], [2, 3, 2, 3]);

// checks: door at the top-left of a 400 x 300 room swings into the room (down)
const cw = () => ({ thickness: 10, openings: [] });
const croom = (items, door = { type: 'door', offset: 20, width: 80, height: 200, sill: 0 }) => ({ id: 'c', name: 'Room', height: 240, points: sq, walls: [{ ...cw(), openings: [door] }, cw(), cw(), cw()], items });
const it = (type, x, y, w, d, h, extra) => ({ id: type + x, type, name: type, x, y, w, d, h, rot: 0, elev: 0, ...extra });
assert.equal(checkLayout([croom([it('drawers', 60, 40, 80, 45, 90)])]).filter(i => i.kind === 'door').length, 1, 'chest in the swing');
assert.equal(checkLayout([croom([it('drawers', 60, 40, 80, 45, 90)], { type: 'door', offset: 20, width: 80, height: 200, sill: 0, out: true })]).filter(i => i.kind === 'door').length, 0, 'door opens the other way');
assert.equal(checkLayout([croom([it('rug', 60, 40, 80, 45, 1)])]).length, 0, 'rugs are fine');
// French doors swing two half leaves; a slider has no swing
const french = { type: 'door', style: 'french', offset: 20, width: 150, height: 210, sill: 0 };
assert.equal(checkLayout([croom([it('drawers', 60, 40, 80, 45, 90)], french)]).filter(i => i.kind === 'door').length, 2, 'across both leaves');
assert.equal(checkLayout([croom([it('drawers', 95, 100, 40, 40, 90)], french)]).filter(i => i.kind === 'door').length, 0, 'clear of both half swings');
assert.equal(checkLayout([croom([it('drawers', 60, 40, 80, 45, 90)], { ...french, style: 'sliding' })]).filter(i => i.kind === 'door').length, 0);
assert.equal(checkLayout([croom([it('drawers', 60, 40, 80, 45, 90)], { ...french, style: 'garage' })]).filter(i => i.kind === 'door').length, 0);
// into a wall: flush is fine, an angled piece poking through isn't
const inWall = items => checkLayout([croom(items, { type: 'door', offset: 300, width: 80, height: 200, sill: 0, out: true })]).filter(i => i.kind === 'wall').length;
assert.equal(inWall([it('drawers', 200, 22.5, 80, 45, 90)]), 0, 'flush against the top wall');
assert.equal(inWall([it('drawers', 200, 22.5, 80, 45, 90, { rot: 20 })]), 1, 'angled into the top wall');
assert.equal(inWall([it('drawers', 200, 150, 80, 45, 90, { rot: 20 })]), 0, 'angled, mid-room');
// wardrobe 40 cm off the right wall: a squeeze; bed and wardrobe 45 cm apart: a squeeze; coffee table by a sofa: fine
const gaps = checkLayout([croom([it('wardrobe', 330, 150, 60, 100, 200), it('double', 200, 250, 145, 100, 110), it('coffee', 200, 140, 110, 60, 45)])]).filter(i => i.kind === 'gap');
assert.ok(gaps.some(g => /wardrobe and the wall/.test(g.text) && /40 cm/.test(g.text)), JSON.stringify(gaps.map(g => g.text)));
assert.ok(!gaps.some(g => /coffee/.test(g.text)));

// update check: version order
assert.ok(isNewer('v1.0.1', '1.0.0') && isNewer('1.2.10', '1.2.9') && isNewer('2.0', '1.9.9'));
assert.ok(!isNewer('1.0.0', '1.0.0') && !isNewer('v1.0.0', '1.0.1'));

// laying a model down: a 40 x 30 x 160 unit on its side is 160 wide and 40 high; standing it back up undoes it
assert.deepEqual(tiltDims('left', [40, 30, 160]), [160, 30, 40]);
assert.deepEqual(tiltDims('back', [40, 30, 160]), [40, 160, 30]);
for (const t in TILTS) assert.deepEqual(tiltDims(t, tiltDims(t, [40, 30, 160])), [40, 30, 160]);

// sockets and switches: listed for the electrician, apart from the furniture; never "in the way" of a door
const wired = quantities({ levels: [{ id: 'g' }], rooms: [{ ...qroom, items: [{ type: 'socket2', name: 'Double socket' }, { type: 'socket2', name: 'Double socket' }, { type: 'downlight', name: 'Downlight', price: 12 }, { type: 'chair', name: 'Chair', price: 40 }] }] });
assert.deepEqual(wired.electrics.map(i => [i.name, i.qty]), [['Double socket', 2], ['Downlight', 1]]);
assert.deepEqual(wired.items.map(i => i.name), ['Chair']);
assert.equal(wired.total, 52);
assert.equal(wired.unpriced, 0, 'unpriced sockets are not nagged about');
assert.equal(checkLayout([croom([it('socket2', 60, 0.5, 15, 1, 9, { elev: 45 })])]).length, 0, 'a socket by the door is fine');

// UK guidance: a bath along the bottom wall of the 400 x 300 room (zone 1 is its footprint: x 45-215, y 230-300)
const bathroom = items => electricChecks([croom([it('bath', 130, 265, 170, 70, 55), ...items])]).map(i => i.text);
const socket = (x, y, elev = 45, type = 'socket2') => it(type, x, y, 15, 1, 9, { elev, rot: 180 });
assert.equal(bathroom([socket(200, 0.5)]).length, 1, 'socket 2.3 m from the bath');
assert.match(bathroom([socket(200, 0.5)])[0], /3 m/);
assert.equal(bathroom([socket(200, 0.5, 100, 'shaver')]).length, 0, 'shaver socket outside zone 1 is fine');
assert.match(bathroom([it('switch1', 0.5, 260, 9, 1, 9, { elev: 105, rot: 90 })]).join(), /zone 2.*pull-cord/, 'switch within 60 cm of the bath');
assert.equal(bathroom([it('switch1', 399.5, 100, 9, 1, 9, { elev: 105, rot: 270 })]).length, 0, 'switch well clear of the bath');
assert.match(bathroom([it('walllight', 200, 299, 20, 18, 25, { elev: 170, rot: 180 })]).join(), /zone 1.*IPX4/);
assert.equal(bathroom([it('downlight', 200, 265, 9, 9, 2, { elev: 238 })]).length, 0, 'above 225 cm is outside the zones');
assert.equal(zoneAt(wetAreas(croom([it('bath', 130, 265, 170, 70, 55)])), [200, 200], 100), 2);
assert.match(electricChecks([croom([socket(100, 0.5, 20)])]).map(i => i.text).join(), /Approved Document M/, 'socket 20 cm up');
// kitchen: a socket on the wall right behind the sink bowl (sink unit against the top wall)
const kitchenIssues = electricChecks([croom([it('sinkunit', 200, 30, 80, 60, 90), socket(200, 0.5, 105, 'socket2'), socket(330, 0.5, 105, 'socket2')])]);
assert.deepEqual(kitchenIssues.map(i => i.itemId), ['socket2200'], 'only the socket by the sink');

// sunrise and sunset: longest in June in the north, the other way round in the south; equal at the equinox
const light = (lat, m) => { const { rise, set } = sunTimes(lat, m); return set - rise; };
assert.ok(light(52, 6) > 16 && light(52, 12) < 8.5, 'long summer days in Britain');
assert.ok(light(-35, 12) > light(-35, 6), 'summer is in December down south');
assert.ok(Math.abs(light(0, 6) - 12) < 0.5, 'even days on the equator');
{
  const { rise, set } = sunTimes(52, 3); // the sun's up between the two, and down either side
  for (const [t, up] of [[rise + 0.3, true], [set - 0.3, true], [rise - 0.3, false], [set + 0.3, false]]) assert.equal(sunPosition(52, 3, solarTime(3, t)).alt > 0, up);
}

// long names are cut to fit (here a letter is 1 wide)
assert.equal(shorten('Desk', 4, t => t.length), 'Desk');
assert.equal(shorten('Extra wide sideboard', 12, t => t.length), 'Extra wide…', 'no space before the dots');
assert.equal(shorten('Sideboard', 3, t => t.length), '', 'no room for anything useful');

// the example home: nothing blocking a door or in a wall, and everything found by checks has a key of its own
{
  let n = 0;
  const uid = () => `x${n++}`;
  const home = exampleHome({ uid, newLevel: (id, name, elevation) => ({ id, name, elevation }), newRoom: (points, name) => ({ id: uid(), name, height: 240, points, walls: points.map(() => ({ thickness: 10, openings: [] })), items: [] }) });
  const found = checkLayout(home.rooms);
  assert.deepEqual(found.filter(i => i.kind !== 'gap'), []);
  assert.ok(found.every(i => i.key && i.name && i.room));
  assert.ok(home.rooms.every(r => r.walls.every((w, i) => w.openings.every(o => o.offset >= 0 && o.offset + o.width <= wallInfo(r.points)[i].len))), 'openings fit their walls');
}

// every piece can be built at any size (a curved shower at uneven ones too), with no holes in the numbers, and keeps to its own space (taps, handles,
// feet and a mantel may stand out a little)
for (const def of Object.values(BY_TYPE)) for (const k of [0.7, 1, 1.7]) {
  const it = { ...def, w: def.w * k, d: def.d * k * (def.curved && k > 1 ? 0.5 : 1), h: def.h * k }, lo = [0, 0, 0], hi = [0, 0, 0];
  for (const p of parts(it)) {
    const { position, normal, uv } = solid(p, p.screen).attributes;
    assert.ok(position.count && normal.count === position.count && uv.count === position.count, def.type);
    for (const attr of [position, normal, uv]) assert.ok(attr.array.every(Number.isFinite), def.type + ' ' + k);
    position.array.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v * 100); hi[i % 3] = Math.max(hi[i % 3], v * 100); });
  }
  const over = [hi[0] - it.w / 2, -lo[0] - it.w / 2, hi[2] - it.d / 2, -lo[2] - it.d / 2, hi[1] - it.h, -lo[1]].map(v => Math.round(v * 10) / 10);
  if (def.shape !== 'tv' && Math.max(...over.slice(0, 4), over[5]) > 5.1) assert.fail(`${def.type} ×${k} sticks out: ${over}`);
}

// TVs by the inch: the one in the catalogue is a 55", a 65" is about 145 × 83 cm, and every size reads back as itself
assert.deepEqual(tvDims(55), [BY_TYPE.tv.w, BY_TYPE.tv.h]);
assert.deepEqual(tvDims(65), [145, 83]);
for (let n = 10; n <= 150; n++) assert.equal(tvInches(...tvDims(n)), n);

// dragged over other furniture, a piece stands on it, and comes back down when it's dragged off
{
  const make = (type, x = 0, more) => ({ type, ...(({ w, d, h, elev = 0 }) => ({ w, d, h, elev }))(BY_TYPE[type] || { w: 20, d: 20, h: 30 }), x, y: 0, rot: 0, ...more });
  const over = (it, ...others) => { stand(it, [{ height: 240, points: [[-500, -500], [500, -500], [500, 500], [-500, 500]], items: [it, ...others] }]); return it.elev; };
  const tv = make('tv'), board = make('sideboard');
  assert.equal(over(tv, board), 85, 'a TV on its feet on a sideboard');
  assert.ok(tv.feet && tv.ownElev === 55);
  assert.equal(over(tv, board), 85, 'and it stays there');
  tv.x = 200;
  assert.equal(over(tv, board), 55, 'back down');
  assert.ok(!('feet' in tv) && !('ownElev' in tv));
  assert.equal(over(make('tv'), make('tvunit')), 55);
  assert.equal(over(make('tv', 0, { elev: 110 }), board), 110, 'on the wall, higher already');
  assert.equal(over(make('tv'), make('bookcase')), 55, 'no room under the ceiling');
  assert.equal(over(make('tablelamp'), make('base'), make('wallunit')), 94, 'on the worktop, under the wall unit');
  assert.equal(over(make('plant'), make('desk')), 75);
  assert.equal(over(make('macbook', 0, { elev: 0 }), make('sofa3')), 42.5, 'on the seat');
  assert.equal(over(make('picture', 0, { elev: 60 }), make('sofa3')), 85, 'above the back');
  for (const under of ['chair', 'officechair', 'bedside', 'sofa2', 'rug']) assert.equal(over(make(under), make('dining')), 0, under);
  assert.equal(over(make('washer'), make('worktop')), 0);
  assert.equal(over(make('washer'), make('washer')), 85, 'stacked');
  assert.equal(over(make('drawers', 60), make('drawers')), 0, 'overlapping a bit isn’t on top');
  assert.equal(over(make('custom'), make('dining')), 75);
  assert.equal(over(make('custom', 80), make('dining')), 0, 'half off the edge');
  assert.equal(over(make('plant'), make('rug')), 0);
}

console.log('geom ok');
