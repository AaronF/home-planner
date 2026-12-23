// UK guidance for sockets, switches and lights. Pure: rooms in, issues out (cm throughout).
//   Bathroom zones, BS 7671 section 701: zone 1 is above a bath or shower tray, up to 225 cm; zone 2
//   is 60 cm out from that, to the same height. Sockets at least 3 m from zone 1 (701.512.3), apart
//   from a shaver socket; switches in zones 1 and 2 only as pull cords; lights there at least IPX4.
//   Heights, Approved Document M (new homes and extensions): sockets and switches 45–120 cm up.
//   Kitchens, IET guidance: sockets at least 30 cm from a sink, and not above or beside a hob.
import { dist, itemAxes, itemCorners, pointInPolygon } from './geom.js';
import { BY_TYPE } from './furniture.js';

export const ZONE_TOP = 225, ZONE2 = 60, SOCKET_CLEAR = 300, HEIGHTS = [45, 120], KITCHEN_CLEAR = 30;
const WET = new Set(['bath', 'tray', 'enclosure']);

function segmentDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return dist(p, [a[0] + dx * t, a[1] + dy * t]);
}
// 0 inside the polygon, else how far outside
export const distToPolygon = (p, poly) => pointInPolygon(p, poly) ? 0 : Math.min(...poly.map((a, i) => segmentDist(p, a, poly[(i + 1) % poly.length])));

// Zone 1 outlines (plan) of each bath and shower in a room.
export const wetAreas = room => room.items.filter(it => WET.has(BY_TYPE[it.type]?.shape)).map(it => ({ it, z1: itemCorners(it) }));

// Which zone a point at height v is in: 1, 2, or 0 for neither. (Zone 0, inside the bath, counts as 1.)
export function zoneAt(wet, p, v) {
  if (v >= ZONE_TOP) return 0;
  const d = Math.min(...wet.map(w => distToPolygon(p, w.z1)));
  return d < 0.5 ? 1 : d <= ZONE2 ? 2 : 0;
}

// A rectangle within an item, in item-local cm (x across, z front +), as plan corners.
function localRect(it, x0, x1, z0, z1) {
  const { ax, ay } = itemAxes(it), at = (x, z) => [it.x + ax[0] * x + ay[0] * z, it.y + ax[1] * x + ay[1] * z];
  return [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)];
}
// Where the bowl of a sink and the rings of a hob are (as drawn in furniture.js).
const sinkBowl = it => localRect(it, -Math.min(it.w - 16, 50) / 2, Math.min(it.w - 16, 50) / 2, -it.d / 2 + 12, it.d / 2 - 4);
const hobTop = it => { const hw = Math.min(it.w - 4, 58) / 2, z0 = -it.d / 2 + 5; return localRect(it, -hw, hw, z0, z0 + Math.min(it.d - 8, 51)); };

const PART_M = new Set(['socket', 'switch', 'dataport']); // what the height guidance covers

export function electricChecks(rooms) {
  const issues = [];
  for (const room of rooms) {
    const wet = wetAreas(room), sinks = room.items.filter(i => BY_TYPE[i.type]?.shape === 'sinkunit'), hobs = room.items.filter(i => BY_TYPE[i.type]?.shape === 'hobunit');
    for (const it of room.items) {
      const def = BY_TYPE[it.type];
      if (!def) continue;
      const p = [it.x, it.y];
      const add = text => issues.push({ kind: 'electric', text: `${it.name}: ${text}`, roomId: room.id, itemId: it.id, shape: itemCorners({ ...it, w: Math.max(it.w, 20), d: Math.max(it.d, 20) }),
        key: `electric:${it.id}:${text.replace(/\d+/g, '')}`, name: it.name, room: room.name, detail: text[0].toUpperCase() + text.slice(1), said: it.name });
      if (wet.length) {
        const zone = zoneAt(wet, p, it.elev || 0), near = Math.min(...wet.map(w => distToPolygon(p, w.z1)));
        if (def.shape === 'socket' && it.type !== 'shaver' && near < SOCKET_CLEAR) add(`only ${Math.round(near)} cm from the bath or shower. Bathroom sockets must be at least 3 m away (BS 7671 701.512.3); a shaver socket is the exception.`);
        else if (it.type === 'shaver' && zone === 1) add('in zone 1. A shaver socket must be outside zone 1, and out of the way of shower spray.');
        else if (def.shape === 'switch' && zone) add(`in zone ${zone}. Use a pull-cord switch here, or put the switch outside the bathroom (BS 7671 701.512.3).`);
        else if (def.light && zone) add(`in zone ${zone}, so it must be rated at least IPX4${zone === 1 ? ' (IP65 is usual over a bath or shower)' : ''} (BS 7671 701.512.2).`);
      }
      if (def.wall && PART_M.has(def.shape) && ((it.elev || 0) < HEIGHTS[0] || (it.elev || 0) + it.h > HEIGHTS[1])) {
        add(`${Math.round(it.elev || 0)}–${Math.round((it.elev || 0) + it.h)} cm off the floor. In new homes and extensions, sockets and switches go between 45 and 120 cm (Building Regulations, Approved Document M).`);
      }
      if (def.shape === 'socket') {
        const sink = sinks.find(s => distToPolygon(p, sinkBowl(s)) < KITCHEN_CLEAR), hob = hobs.find(s => distToPolygon(p, hobTop(s)) < KITCHEN_CLEAR);
        if (sink) add('within 30 cm of the sink. Good practice is at least 30 cm away (IET guidance).');
        if (hob) add('above or right next to the hob. Good practice is no sockets over a hob or within 30 cm of it, so flexes don’t trail across it.');
      }
    }
  }
  return issues;
}
