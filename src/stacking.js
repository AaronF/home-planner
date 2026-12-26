// Standing things on other furniture: a piece that's dragged over another is raised to at least the top of
// it, and goes back to its own height (it.ownElev, kept meanwhile) when it's dragged off again. cm.
import { BY_TYPE } from './furniture.js';
import { inItem, itemCorners, pointInPolygon } from './geom.js';

const own = it => it.type === 'model' || it.type === 'custom'; // your own models and boxes could be anything
const shape = it => BY_TYPE[it.type]?.shape;
const FLAT = new Set(['table', 'roundtable', 'cabinet', 'drawers', 'bookcase', 'washer', 'worktop', 'sinkunit', 'hobunit', 'vanity', 'ovenhousing', 'fireplace']);
const SOFT = { sofa: o => o.h / 2, bed: () => 55 }; // things stand on the seat, not the back
const FITTINGS = new Set(['radiator', 'columns', 'towelrail', 'toilet', 'basin', 'bath']); // only things on the wall go above these
const LEGROOM = new Set(['table', 'roundtable', 'worktop']); // drawers and low units go under these

// How a piece behaves: 'wall' (hung, or a TV), 'small' (stands on furniture), 'stack' (cupboards: only on top
// of something they fit on), or null for what's never raised: chairs go under tables, sofas and beds stay down.
function kind(it) {
  if (['tv', 'frame', 'hood'].includes(shape(it)) || ['shelf', 'wallunit'].includes(it.type)) return 'wall';
  if (['monitor', 'laptop', 'lamp', 'plant'].includes(shape(it)) || ['macmini', 'macstudio'].includes(it.type)) return 'small';
  return own(it) || ['cabinet', 'drawers', 'bookcase', 'washer'].includes(shape(it)) ? 'stack' : null;
}
const flat = o => own(o) || o.type === 'shelf' || FLAT.has(shape(o));

// How high the top of o is for this piece, or null if it can't go on it.
function topFor(it, o, how) {
  const at = o.elev || 0, s = shape(o);
  if (flat(o)) return at + o.h + (BY_TYPE[o.type]?.worktop && s !== 'worktop' ? 4 : 0); // kitchen units have a worktop on
  if (how === 'wall') return SOFT[s] || FITTINGS.has(s) ? at + o.h : null;
  return SOFT[s] && (how === 'small' || own(it)) ? at + SOFT[s](o) : null;
}

// Set how high a piece is from what it's over now. rooms: the ones on its floor. True if that changed it.
export function stand(it, rooms) {
  const how = kind(it), was = it.elev || 0;
  if (!how) return false;
  const base = it.ownElev ?? was, ceiling = rooms.find(r => pointInPolygon([it.x, it.y], r.points))?.height ?? Infinity;
  const over = o => (how === 'stack' ? itemCorners(it).every(p => inItem(p, { ...o, w: o.w + 10, d: o.d + 10 })) : inItem([it.x, it.y], o));
  let level = base, feet;
  for (const o of rooms.flatMap(r => r.items).filter(o => o !== it && over(o)).sort((a, b) => (a.elev || 0) - (b.elev || 0))) {
    let top = topFor(it, o, how);
    if (top == null) continue;
    const legroom = LEGROOM.has(shape(o));
    if (legroom ? how === 'stack' && !own(it) && level + it.h <= top - 4 : o.elev > 0 && level + it.h <= o.elev) continue; // it fits underneath
    const onFeet = it.type === 'tv' && base <= 70 && flat(o); // a TV's height is to the bottom of the screen
    if (onFeet) top += 5;
    if (top <= level || top + it.h > ceiling) continue;
    level = top;
    feet = onFeet;
  }
  delete it.ownElev;
  delete it.feet;
  if (level > base) Object.assign(it, { ownElev: base }, it.type === 'tv' && { feet });
  it.elev = Math.round(level * 10) / 10;
  return it.elev !== was;
}
