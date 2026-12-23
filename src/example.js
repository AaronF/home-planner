// An example home for the starting screen: a one-bedroom flat with a study, furnished and painted (made up,
// not anyone's). kit: { newRoom, newLevel, uid } from main.js.
import { BY_TYPE } from './furniture.js';

// name, x0, y0, x1, y1, wall colour, floor [colour, material],
// openings: side, type, where it starts (cm along the plan, from the left or top), then width and anything else,
// furniture: type, x, y, turn, and anything else
const ROOMS = [
  ['Lounge', 0, 0, 480, 400, '#c9d1bd', ['#b48a5f', 'wood'],
    [['top', 'window', 145, 190], ['right', 'door', 306, 83]],
    [['rug', 165, 200, 90, { w: 230, d: 170 }], ['tvunit', 20, 200, 270], ['tv', 20, 200, 270], ['coffee', 165, 200, 90], ['sofa3', 300, 200, 90, { colour: '#5b7590' }], ['armchair', 165, 345, 180],
      ['bookcase', 465, 120, 90], ['plant', 445, 35, 0], ['lamp', 32, 45, 0], ['pendant', 240, 200, 0], ['hip', 395, 385, 0, { w: 900, d: 880, h: 308, elev: 240 }]]],
  ['Kitchen', 490, 0, 790, 260, '#efebe4', ['#ecebe7', 'tile'],
    [['top', 'window', 535, 110, { sill: 110, height: 100 }], ['bottom', 'door', 503, 83, { flip: true }]],
    [['base', 520, 30, 0, { colour: '#3e5243' }], ['sinkunit', 590, 30, 0, { colour: '#3e5243' }], ['hobunit', 660, 30, 0, { colour: '#3e5243' }], ['basedrawers', 720, 30, 0, { colour: '#3e5243' }], ['fridge', 757, 98, 90],
      ['roundtable', 700, 195, 0, { w: 90, d: 90 }], ['chair', 637, 195, 270], ['chair', 763, 195, 90]]],
  ['Hall', 490, 270, 600, 770, '#efebe4', ['#b48a5f', 'wood'],
    [['bottom', 'door', 500, 90]],
    [['rug', 545, 545, 0, { w: 70, d: 200, colour: '#b7694c' }]]],
  ['Bathroom', 610, 270, 790, 500, '#bfd3cf', ['#ecebe7', 'tile'],
    [['right', 'window', 335, 60, { sill: 130, height: 80 }], ['left', 'door', 385, 76]],
    [['bath', 700, 305, 0], ['toilet', 757, 410, 90], ['basin', 740, 477, 180]]],
  ['Study', 610, 510, 790, 770, '#d9b2a2', ['#b48a5f', 'wood'],
    [['right', 'window', 595, 110], ['left', 'door', 522, 83]],
    [['desk', 760, 650, 90], ['officechair', 708, 650, 270], ['bookcase', 652, 755, 180], ['tablelamp', 768, 605, 0, { elev: 75 }]]],
  ['Bedroom', 0, 410, 480, 770, '#b5c7d6', ['#c9bca4', 'carpet'],
    [['bottom', 'window', 140, 180], ['right', 'door', 425, 83]],
    [['rug', 235, 590, 90, { w: 200, d: 140, colour: '#e9e5dd' }], ['king', 105, 590, 270], ['bedside', 20, 487, 270], ['bedside', 20, 693, 270], ['tablelamp', 20, 487, 0], ['tablelamp', 20, 693, 0],
      ['wardrobe', 450, 620, 90], ['wardrobe', 450, 720, 90], ['drawers', 250, 433, 0]]],
];

export function exampleHome({ newRoom, newLevel, uid }) {
  const rooms = ROOMS.map(([name, x0, y0, x1, y1, paint, [colour, material], openings, items]) => {
    const room = newRoom([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], name);
    room.level = 'ground';
    room.floor = { colour, material };
    for (const w of room.walls) w.paint = paint;
    for (const [side, type, from, width, more] of openings) {
      // walls run clockwise from the top left, so along the bottom and up the left side they count back
      const offset = { top: from - x0, right: from - y0, bottom: x1 - from - width, left: y1 - from - width }[side];
      room.walls[['top', 'right', 'bottom', 'left'].indexOf(side)].openings.push({ id: uid(), type, offset, width, height: type === 'door' ? 198 : 120, sill: type === 'door' ? 0 : 90, ...more });
    }
    room.items = items.map(([type, x, y, rot, more]) => {
      const def = BY_TYPE[type];
      return { id: uid(), type, name: def.label, x, y, w: def.w, d: def.d, h: def.h, rot, elev: def.ceiling ? room.height - def.h : def.elev || 0, colour: def.colour, ...more };
    });
    return room;
  });
  return { version: 1, levels: [newLevel('ground', 'Ground floor', 0)], rooms, site: { north: 0, lat: 52 } };
}
