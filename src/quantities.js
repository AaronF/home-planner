// How much of everything a plan needs: paint, wallpaper, tiles, panelling, flooring, skirting,
// dado rail, and the furniture list with prices. Pure: plan in, numbers out. Areas in m², lengths in m.
import { area, linkWalls, resolveOpening, wallInfo } from './geom.js';
import { ELECTRICS } from './furniture.js';

export const ROLL = { length: 10.05, width: 0.53 }; // standard UK wallpaper roll, metres
const TILE_AREA = { metro: 0.2 * 0.1, square: 0.1 * 0.1 };
const WASTE = 1.1; // 10% extra on tiles, flooring, skirting and rail

// Tins to buy for a number of litres, from 5 L, 2.5 L and 1 L tins.
export function tins(litres) {
  const out = { 5: Math.floor(litres / 5), 2.5: 0, 1: 0 }, rest = litres - out[5] * 5;
  if (rest > 3.5) out[5]++;
  else if (rest > 2.5) { out[2.5]++; out[1]++; }
  else if (rest > 1) out[2.5]++;
  else if (rest > 0.05) out[1]++;
  return out;
}

// Height range [lo, hi] of an opening that falls inside the band [b0, b1], times its width (cm²).
const overlap = (o, b0, b1) => Math.max(0, Math.min(o.v1, b1) - Math.max(o.v0, b0)) * (o.u1 - o.u0);

export function quantities(plan, rooms = plan.rooms, { coats = 2, coverage = 12 } = {}) {
  const add = (map, key, extra) => (map.get(key) || map.set(key, { area: 0, ...extra }).get(key));
  const paint = new Map(), wallpaper = new Map(), tiles = new Map(), panelling = new Map(), floors = new Map();
  const skirting = new Map(), rail = new Map(), items = new Map(), electrics = new Map();
  let ceiling = 0;

  // shared walls are worked out per floor, so doors from the next room also come off this side
  const links = new Map();
  for (const lv of plan.levels) {
    const onLevel = plan.rooms.filter(r => r.level === lv.id);
    linkWalls(onLevel).forEach((l, i) => links.set(onLevel[i], l));
  }

  for (const room of rooms) {
    const H = room.height, link = links.get(room), floorArea = Math.abs(area(room.points)) / 1e4;
    ceiling += floorArea;
    add(floors, `${room.floor.material}${room.floor.colour}`, { material: room.floor.material, colour: room.floor.colour }).area += floorArea;

    wallInfo(room.points).forEach((w, i) => {
      const wall = room.walls[i], ops = link[i].openings.map(o => ({ ...resolveOpening(o, w.len, H), door: o.type === 'door' }));
      const dado = wall.dado.on ? wall.dado.height : null;
      const bands = dado
        ? [[0, dado, wall.dado.below, wall.dado.finish], [dado, H, wall.paint, wall.finish]]
        : [[0, H, wall.paint, wall.finish]];
      for (const [b0, b1, colour, finish] of bands) {
        const m2 = (w.len * (b1 - b0) - ops.reduce((s, o) => s + overlap(o, b0, b1), 0)) / 1e4;
        const type = finish?.type || 'paint';
        if (type === 'paint') add(paint, colour, { colour }).area += m2;
        else if (type === 'tiles') add(tiles, `${finish.pattern}${colour}${finish.colour2}`, { pattern: finish.pattern, colour, grout: finish.colour2 }).area += m2;
        else if (type === 'panelling') {
          const p = add(panelling, `${finish.pattern}${colour}`, { pattern: finish.pattern, colour, run: 0 });
          p.area += m2;
          p.run += w.len / 100;
        } else { // wallpaper: whole drops, windows not taken off
          const p = add(wallpaper, `${finish.pattern}${colour}${finish.colour2}`, { pattern: finish.pattern, colour, colour2: finish.colour2, drops: 0, rolls: 0 });
          const drop = (b1 - b0) / 100 + 0.1, drops = Math.ceil(w.len / 100 / ROLL.width);
          p.area += m2;
          p.drops += drops;
          p.rolls += drops / Math.max(1, Math.floor(ROLL.length / drop));
        }
      }
      if (wall.skirting.on) {
        const doors = ops.filter(o => o.door).reduce((s, o) => s + (o.u1 - o.u0), 0);
        add(skirting, wall.skirting.colour, { colour: wall.skirting.colour, length: 0 }).length += (w.len - doors) / 100;
      }
      if (dado && !wall.dado.noRail) {
        const cut = ops.filter(o => o.v0 < dado && o.v1 > dado).reduce((s, o) => s + (o.u1 - o.u0), 0);
        add(rail, wall.dado.rail, { colour: wall.dado.rail, length: 0 }).length += (w.len - cut) / 100;
      }
    });

    for (const it of room.items) {
      if (['gable', 'hip', 'flatroof'].includes(it.type)) continue;
      const row = add(ELECTRICS.has(it.type) ? electrics : items, `${it.name}|${it.price ?? ''}|${it.link ?? ''}`, { name: it.name, price: it.price, link: it.link, qty: 0 });
      row.qty++;
    }
  }

  const litres = m2 => (m2 * coats) / coverage;
  const list = map => [...map.values()];
  const priced = [...list(items), ...list(electrics)].filter(i => i.price > 0);
  return {
    paint: list(paint).map(p => ({ ...p, litres: litres(p.area), tins: tins(litres(p.area)) })),
    ceiling: { area: ceiling, litres: litres(ceiling), tins: tins(litres(ceiling)) },
    wallpaper: list(wallpaper).map(p => ({ ...p, rolls: Math.ceil(p.rolls - 1e-9) })),
    tiles: list(tiles).map(t => ({ ...t, count: Math.ceil((t.area * WASTE) / TILE_AREA[t.pattern]) })),
    panelling: list(panelling),
    floors: list(floors).map(f => ({ ...f, buy: f.area * WASTE })),
    skirting: list(skirting).map(s => ({ ...s, buy: s.length * WASTE })),
    rail: list(rail).map(s => ({ ...s, buy: s.length * WASTE })),
    items: list(items),
    electrics: list(electrics), // sockets, switches and lights, for the electrician
    total: priced.reduce((s, i) => s + i.price * i.qty, 0),
    unpriced: list(items).filter(i => !(i.price > 0)).reduce((s, i) => s + i.qty, 0), // furniture only: sockets rarely get one
  };
}
