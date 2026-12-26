import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ProceduralEquirectTexture } from 'three-gpu-pathtracer';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { area, bayOutline, clamp, interiorPoint, itemCorners, solarTime, summerTime, sunPosition, linkWalls, outerPoints, thicknessAt, pointInPolygon, railSegments, resolveOpening, wallCells, wallInfo } from './geom.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BY_TYPE, TILTS, bifoldPanels, parts, pictureKey, shadeHeight } from './furniture.js';
import { solid } from './solids.js';
import { createGarden } from './garden.js';
import { RUG_COLOUR2, TEXTURES, rugCanvas, textureCanvas } from './textures.js';
import { itemsInWalls, polygonsOverlap } from './checks.js';
import { loadModel, modelIfReady } from './models.js';

const M = 0.01; // cm -> metres
const RAIL_H = 7, RAIL_D = 2, SKIRT_D = 1.5;
const EYE = 160, BUF = 20; // walk-through: eye height, and how close you can get to a wall (cm)

// Textures from textures.js, repeating at their real size (UVs here are in metres: floors from their
// shape, boxes via metreUVs). Greyscale ones are tinted by the material's colour.
const textures = new Map();
function texture(name) {
  if (!TEXTURES[name]) return null;
  if (!textures.has(name)) {
    const tex = new THREE.CanvasTexture(textureCanvas(name));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.repeat.set(1 / TEXTURES[name].size, 1 / TEXTURES[name].size);
    textures.set(name, tex);
  }
  return textures.get(name);
}
// A rug's own pattern, stretched over the whole rug (its canvas is drawn at the rug's proportions).
const rugTextures = new Map();
function rugTexture(it) {
  const c = rugCanvas(it.pattern, it.colour, it.colour2 || RUG_COLOUR2, it.d / it.w, !!BY_TYPE[it.type].round);
  if (!rugTextures.has(c)) {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    rugTextures.set(c, tex);
  }
  return rugTextures.get(c);
}
// Box UVs in metres rather than 0–1 on every face, so a texture keeps its real size on any part.
function metreUVs(geo, sx, sy, sz) {
  const uv = geo.attributes.uv, faces = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]]; // +x -x +y -y +z -z
  for (let k = 0; k < uv.count; k++) {
    const [a, b] = faces[Math.floor(k / 4)];
    uv.setXY(k, uv.getX(k) * a, uv.getY(k) * b);
  }
  return geo;
}
const DEFAULT_TEX = { wood: 'grain', fabric: 'weave', carpet: 'pile' }; // furniture and curtains

// Wallpaper, panelling and tile patterns, drawn in the chosen colours. tile: the real size in cm one
// copy of the pattern covers (null height = stretch to the band, for panels).
const FINISHES = {
  stripes: { tile: [53, 53], draw(g, a, b) { g.fillStyle = b; for (let i = 0; i < 6; i += 2) g.fillRect((i * 256) / 6, 0, 256 / 6, 256); } },
  trellis: { tile: [26.5, 26.5], draw(g, a, b) { g.strokeStyle = b; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 128); g.lineTo(128, 0); g.lineTo(256, 128); g.lineTo(128, 256); g.closePath(); g.stroke(); } },
  spots: { tile: [26.5, 26.5], draw(g, a, b) { g.fillStyle = b; for (const [x, y] of [[64, 64], [192, 192]]) { g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill(); } } },
  shaker: { tile: [60, null], draw(g) { // raised frame round a flat panel: light top/left, shadow bottom/right
    g.lineWidth = 6;
    g.strokeStyle = '#0000002e'; g.strokeRect(40, 26, 176, 204);
    g.strokeStyle = '#ffffff55'; g.beginPath(); g.moveTo(43, 227); g.lineTo(43, 29); g.lineTo(213, 29); g.stroke();
    g.fillStyle = '#00000022'; g.fillRect(0, 0, 3, 256);
  } },
  tongue: { tile: [10, 100], draw(g) { g.fillStyle = '#00000038'; g.fillRect(0, 0, 10, 256); g.fillStyle = '#ffffff40'; g.fillRect(10, 0, 6, 256); } },
  metro: { tile: [20, 20], draw(g, a, b) { // 20 x 10 cm tiles, every other row offset by half
    g.fillStyle = b;
    g.fillRect(0, 0, 256, 6); g.fillRect(0, 128, 256, 6); g.fillRect(0, 0, 6, 128); g.fillRect(128, 128, 6, 128);
  } },
  square: { tile: [10, 10], draw(g, a, b) { g.fillStyle = b; g.fillRect(0, 0, 256, 10); g.fillRect(0, 0, 10, 256); } },
};
const finishTextures = new Map();
function finishTexture(pattern, a, b) {
  const key = `${pattern}${a}${b}`;
  if (!finishTextures.has(key)) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = a;
    g.fillRect(0, 0, 256, 256);
    FINISHES[pattern].draw(g, a, b);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    finishTextures.set(key, tex);
  }
  return finishTextures.get(key);
}

// How each kind of surface reflects light. The live view, the photo renderer and the Blender export
// all use these (materials carry their kind in userData.surface).
export const SURFACES = {
  paint: { roughness: 0.92 }, // matt emulsion, plaster
  woodwork: { roughness: 0.45 }, // satin paint and uPVC: rails, skirting, frames, doors, radiators
  wood: { roughness: 0.55 },
  tile: { roughness: 0.22 },
  stone: { roughness: 0.3 }, // worktops
  carpet: { roughness: 1 },
  fabric: { roughness: 0.95 },
  ceramic: { roughness: 0.12 }, // baths, basins, a TV screen
  metal: { roughness: 0.35, metalness: 0.8 },
  leaf: { roughness: 0.7 },
  roof: { roughness: 0.9 },
  plain: { roughness: 0.8 },
  glass: { roughness: 0.02 },
};
// Light levels for photo renders (path traced). Only how they compare matters: the photo sets its own
// brightness. sun: by lighting; window: how bright the sky is through one; panel: the ceiling fill in even light.
const PHOTO = { sky: 1.2, evenSun: 3.4, sunK: 1.3, night: 0.9, bulb: 11, glow: 3, panel: 1.6, window: { even: 3.2, sun: 2.2, evening: 0.05 } };
const PAPER = '#dcd9d2'; // what the house stands on, fading into a plain backdrop the same shade

const skyMap = (N, colour) => {
  const tex = new ProceduralEquirectTexture(N * 2, N), dir = new THREE.Vector3();
  tex.generationCallback = (polar, uv, coord, out) => colour(dir.setFromSpherical(polar), out);
  tex.update();
  return tex;
};
// The light all round a house seen from outside. k scales its brightness.
function photoSky(k, night) {
  // a pale, nearly neutral sky: a strongly blue one tints every surface in the room
  const zenith = new THREE.Color(night ? '#232c44' : '#d2dbe7'), horizon = new THREE.Color(night ? '#39445f' : '#eef0f0'), ground = new THREE.Color(night ? '#1a1c22' : '#a8a397');
  return skyMap(256, (dir, out) => {
    if (dir.y >= 0) out.copy(horizon).lerp(zenith, Math.sqrt(dir.y));
    else out.copy(ground).lerp(horizon, Math.max(0, 1 + dir.y * 8) * 0.4);
    out.multiplyScalar(k);
  });
}
const FLOOR_SURFACE = { wood: 'wood', herringbone: 'wood', tile: 'tile', largetile: 'tile', checker: 'tile', carpet: 'carpet', plain: 'plain' };
const ITEM_SURFACE = {
  sofa: 'fabric', bed: 'fabric', rug: 'carpet', lamp: 'fabric', chair: 'wood', table: 'wood', roundtable: 'wood', stairs: 'wood',
  cabinet: 'woodwork', drawers: 'woodwork', bookcase: 'woodwork', frame: 'woodwork', radiator: 'woodwork', columns: 'woodwork',
  fireplace: 'woodwork', pendant: 'woodwork', flush: 'woodwork', tv: 'ceramic', monitor: 'woodwork', laptop: 'woodwork', bath: 'ceramic', toilet: 'ceramic', basin: 'ceramic',
  plant: 'leaf', gable: 'roof', hip: 'roof', tray: 'ceramic', enclosure: 'ceramic', worktop: 'stone',
  sinkunit: 'woodwork', hobunit: 'woodwork', ovenhousing: 'woodwork', vanity: 'woodwork', washer: 'woodwork', hood: 'metal', towelrail: 'metal', screen: 'metal',
  socket: 'woodwork', switch: 'woodwork', dataport: 'woodwork', pullcord: 'woodwork', walllight: 'fabric',
};
export function standard(colour, surface, extra) {
  const s = SURFACES[surface] || SURFACES.plain, m = new THREE.MeshStandardMaterial({ color: colour, roughness: s.roughness, metalness: s.metalness ?? 0, ...extra });
  m.userData.surface = surface;
  return m;
}

let shadowTex;
function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.filter = 'blur(12px)';
  g.fillStyle = '#000';
  g.fillRect(22, 22, 84, 84);
  return (shadowTex = new THREE.CanvasTexture(c));
}

// Easter egg: type "hello" with the 3D view showing and every screen says hello, in a run of languages
// over drifting colours (a nod to the old Mac welcome screen; drawn here, nothing of Apple's).
const HELLOS = ['hello', 'bonjour', 'hola', 'ciao', 'hallo', 'olá', 'hej', 'привет', 'こんにちは', '你好', 'merhaba', 'shwmae'];
const helloCanvas = document.createElement('canvas');
helloCanvas.width = 512;
helloCanvas.height = 320;
const helloTex = new THREE.CanvasTexture(helloCanvas);
helloTex.colorSpace = THREE.SRGBColorSpace;
const helloMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: helloTex, roughness: 0.2 });
function drawHello(t) {
  const g = helloCanvas.getContext('2d'), { width: W, height: H } = helloCanvas, k = t / 3; // a word every 3 seconds
  const hue = (t * 12) % 360, bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, `hsl(${hue} 70% 55%)`);
  bg.addColorStop(1, `hsl(${(hue + 60) % 360} 70% 45%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const f = k % 1; // fade in, hold, fade out
  g.globalAlpha = Math.min(1, f * 4, (1 - f) * 4);
  g.fillStyle = '#fff';
  g.font = 'italic 124px "Snell Roundhand", "Apple Chancery", cursive';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(HELLOS[Math.floor(k) % HELLOS.length], W / 2, H / 2);
  g.globalAlpha = 1;
  helloTex.needsUpdate = true;
}

export function createView3d(container, app) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // (a phone's 3 is a lot more work, for no difference you'd see)
  renderer.shadowMap.enabled = true; // the Daylight sun and Evening lamps
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // nothing moves, so shadows are redrawn only when the house is (applyLighting)
  container.append(renderer.domElement);
  // something for metal (taps, handles, rails, a cooker hood) to reflect; without it, it shows almost black
  const shine = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

  // Materials are shared by everything drawn and kept between rebuilds (userData.cached: not to be
  // thrown away with the thing using them).
  const cached = m => { m.userData.cached = true; return m; };
  cached(helloMat);
  const mats = new Map();
  const mat = (c, surface = 'plain', tex = DEFAULT_TEX[surface]) => {
    const key = surface + c + (tex || '');
    if (!mats.has(key)) mats.set(key, cached(standard(c, surface, { map: texture(tex), ...(surface === 'glass' && { transparent: true, opacity: 0.3, depthWrite: false }), ...(surface === 'metal' && { envMap: shine }) })));
    return mats.get(key);
  };
  // paint, unlit when "True colours" is on, so the screen shows exactly the colour picked
  const paint = (c, surface = 'paint') => {
    if (!app.trueColour) return mat(c, surface);
    if (!mats.has('flat' + surface + c)) {
      const m = cached(new THREE.MeshBasicMaterial({ color: c }));
      m.userData.surface = surface;
      mats.set('flat' + surface + c, m);
    }
    return mats.get('flat' + surface + c);
  };
  // wall bodies sit slightly behind painted faces so back-to-back rooms don't flicker
  const body = cached(standard('#d9d4cb', 'paint', { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const glass = cached(standard('#bcd7e6', 'glass', { transparent: true, opacity: 0.3, depthWrite: false }));
  const outline = cached(new THREE.LineBasicMaterial({ color: '#1b5bd0' }));
  const warnLine = cached(new THREE.LineBasicMaterial({ color: '#dc2626' })); // furniture going into a wall

  // A cut-away wall swaps to a material that draws nothing, so it still casts the sun's shadow
  // (hiding it, or moving it to another layer, would let daylight pour in where it was).
  const unseen = cached(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  function cutAway(m, away) {
    if (!m.isMesh) return (m.visible = !away); // outlines just hide
    m.userData.material ??= m.material;
    m.material = away ? unseen : m.userData.material;
  }

  // Take something out of the scene and free what's its own.
  function discard(group) {
    if (!group) return;
    group.removeFromParent();
    group.traverse(o => {
      if (o.userData.shared) return; // model meshes belong to the loaded model, reused every time
      if (o.isLight) return o.dispose(); // its shadow map
      o.geometry?.dispose();
      [o.userData.material ?? o.material].flat().forEach(m => m && !m.userData.cached && m.dispose());
    });
  }
  // What casts and catches shadows: everything but glass (and a lamp's own shade, which its bulb is inside).
  function shadows(group) {
    group.traverse(o => {
      if (!o.isMesh) return;
      const see = ![o.material].flat().some(m => m.transparent);
      o.castShadow = see && !o.userData.lamp;
      o.receiveShadow = see;
    });
  }

  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 300);
  camera.position.set(4, 8, 10);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.495;

  let dirty = true, paused = false, hello = false;
  let cells = null; // comparing: the pictures side by side (see compare)
  let walk = null; // walking through: the camera to go back to, { pos, target }
  const stages = new Set();

  // A stage is a scene with one plan in it, and its lights. The 3D view is one; Compare has one for each
  // picture. ctx says what to show and how: it has the app's own properties (state, level, sel, focus,
  // lighting…), plus indoors: seen from inside, so with ceilings and without the roof.
  // Rebuilding only makes again what's changed: each floor's walls and floors together, and each piece
  // of furniture on its own (just moved, if that's all that's different).
  function createStage(ctx, shadowSize = 2048) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color();
    // balanced so a wall shows roughly its paint colour: ~80% from all-round light, up to ~20% more facing the sun
    const hemi = new THREE.HemisphereLight(0xffffff, 0xe6e0d6, 2.95);
    const sun = new THREE.DirectionalLight(0xffffff, 0.63);
    sun.position.set(4, 10, 6);
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    const grid = new THREE.GridHelper(60, 60, 0xbcc0c5, 0xc8ccd0);
    grid.position.y = -0.01; // below floors so it can't show through
    const house = new THREE.Group();
    scene.add(hemi, sun, sun.target, grid, house);

    const floors = new Map(), pieces = new Map(); // level id -> { group, shell, key }, item id -> { group, key }
    const stage = { ctx, scene, house, sun, walls: [], solid: [], posts: [], build, dispose, clear, cutaway, backdrop };
    stages.add(stage);

    function backdrop(dark) {
      scene.background.set(dark ? '#24272b' : '#d5d7db');
      grid.material.color.setScalar(dark ? 0.085 : 1); // (its lines have their own colours, which this darkens)
    }

    function clear() {
      for (const f of floors.values()) discard(f.group);
      for (const p of pieces.values()) discard(p.group);
      floors.clear();
      pieces.clear();
    }
    function dispose() {
      clear();
      sun.dispose();
      grid.geometry.dispose();
      grid.material.dispose();
      stages.delete(stage);
    }

    function build() {
      const { ctx } = stage, { state, sel } = ctx, focus = state.rooms.find(r => r.id === ctx.focus);
      const levels = shownLevels(ctx), keepPieces = new Set();
      Object.assign(stage, { walls: [], posts: [], solid: [] });
      let lamps = 0;
      for (const [id, f] of floors) if (!levels.some(l => l.id === id)) { f.group.clear(); discard(f.shell?.group); floors.delete(id); house.remove(f.group); }
      for (const lv of levels) {
        if (!floors.has(lv.id)) {
          floors.set(lv.id, { group: new THREE.Group() });
          house.add(floors.get(lv.id).group);
        }
        const f = floors.get(lv.id), rooms = state.rooms.filter(r => r.level === lv.id), inWalls = itemsInWalls(rooms);
        f.group.position.y = lv.elevation * M;
        const stairs = stairsBelow(state, lv);
        const key = JSON.stringify([rooms.map(r => ({ ...r, items: 0, name: 0 })), stairs.map(s => [s.x, s.y, s.w, s.d, s.rot]),
          !!ctx.indoors, ctx.lighting, ctx.lighting === 'evening' && rooms.flatMap(r => r.items.filter(i => i.type === 'radiator').map(i => [i.x, i.y, i.w, i.d, i.rot])), !!ctx.trueColour, focus?.id, sel && !sel.itemId ? sel : 0]);
        if (f.key !== key) {
          discard(f.shell?.group);
          f.shell = buildShell(ctx, rooms, stairs, focus);
          shadows(f.shell.group);
          f.group.add(f.shell.group);
          f.key = key;
        }
        for (const k of ['walls', 'posts', 'solid']) stage[k].push(...f.shell[k]);

        for (const room of rooms) for (const it of focus && room !== focus ? [] : room.items) {
          const def = BY_TYPE[it.type];
          if (def?.roof && (!ctx.showRoof || ctx.indoors)) continue;
          // evening: lamps and ceiling lights light the room (warm, fading with distance). Shadows keep a
          // lamp's light in its own room, not shining through walls. ponytail: only the first 8 (each takes
          // a texture slot, and graphics cards have about 16); later lamps can still bleed
          const lamp = ctx.lighting === 'evening' && def?.light && lamps < 16 ? (++lamps <= 8 ? 'shadow' : 'plain') : '';
          const line = sel?.itemId === it.id ? 'selected' : inWalls.has(it.id) ? 'warn' : '', raised = floats(it, room);
          const look = JSON.stringify([{ ...it, x: 0, y: 0, rot: 0, name: 0, price: 0, link: 0, group: 0 }, lamp, line, raised, hello,
            it.type === 'model' && modelIfReady(it.modelId) === undefined]);
          let id = it.id;
          while (keepPieces.has(id)) id += '+'; // (two pieces should never share an id)
          keepPieces.add(id);
          if (pieces.get(id)?.key !== look) {
            discard(pieces.get(id)?.group);
            const group = buildItem(it, line === 'selected' ? outline : line === 'warn' && warnLine, raised);
            if (lamp) addBulb(group, it, lamp === 'shadow');
            shadows(group);
            pieces.set(id, { group, key: look });
          }
          const g = pieces.get(id).group;
          g.position.set(it.x * M, (it.elev || 0) * M, it.y * M);
          g.rotation.y = (-it.rot * Math.PI) / 180;
          if (g.parent !== f.group) f.group.add(g);
        }
      }
      for (const [id, p] of pieces) if (!keepPieces.has(id)) { discard(p.group); pieces.delete(id); }
      applyLighting();
    }

    // Hide walls standing between the camera and their room.
    function cutaway() {
      for (const wl of stage.walls) {
        const show = !stage.ctx.cutaway || stage.ctx.indoors || (camera.position.x - wl.x) * wl.nx + (camera.position.z - wl.z) * wl.nz > 0;
        wl.show = show;
        for (const m of wl.meshes) cutAway(m, !show);
      }
      for (const p of stage.posts) cutAway(p.post, !(p.a.show && p.b.show));
    }

    // Even light (the default), Daylight (sun from the real direction for the month and time, with
    // shadows) or Evening (dim, lamps on).
    function applyLighting() {
      const { ctx } = stage;
      sun.castShadow = false;
      sun.color.set(0xffffff);
      sun.target.position.set(0, 0, 0);
      sun.position.set(4, 10, 6);
      sun.intensity = 0.63;
      hemi.intensity = 2.95;
      if (ctx.lighting === 'evening') {
        hemi.intensity = 0.35;
        sun.intensity = 0;
      } else if (ctx.lighting === 'sun') {
        const site = ctx.state.site, { alt, az } = sunPosition(site.lat, ctx.sunMonth, solarTime(ctx.sunMonth, ctx.sunHour, summerTime(ctx.sunMonth)));
        const b = (site.north * Math.PI) / 180, north = [Math.sin(b), -Math.cos(b)], east = [Math.cos(b), Math.sin(b)];
        const toSun = [north[0] * Math.cos(az) + east[0] * Math.sin(az), north[1] * Math.cos(az) + east[1] * Math.sin(az)];
        const box = new THREE.Box3().setFromObject(house), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
        const R = Math.max(size.x, size.z, 4) / 2 + 2;
        sun.target.position.copy(c);
        sun.position.set(c.x + toSun[0] * Math.cos(alt) * R * 3, c.y + Math.sin(alt) * R * 3, c.z + toSun[1] * Math.cos(alt) * R * 3);
        sun.intensity = alt > 0 ? 2.4 * Math.min(1, Math.sin(alt) * 4) : 0;
        if (alt < 0.26) sun.color.set(0xffd2a0); // low sun is warmer
        sun.castShadow = alt > 0;
        Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: R * 6 });
        sun.shadow.camera.updateProjectionMatrix();
        hemi.intensity = alt > 0 ? 2.25 : 0.45;
      }
      stage.shadowsDue = true; // redrawn with the next picture
    }
    return stage;
  }
  const stairsBelow = (state, lv) => {
    const below = state.levels.filter(l => l.elevation < lv.elevation).sort((a, b) => b.elevation - a.elevation)[0];
    return below ? state.rooms.filter(r => r.level === below.id).flatMap(r => r.items).filter(i => BY_TYPE[i.type]?.shape === 'stairs') : [];
  };

  function addBulb(group, it, shadow) {
    group.traverse(o => shadow && (o.userData.lamp = true)); // the bulb is inside its own shade
    const bulb = new THREE.PointLight(0xffd2a0, 12, 9, 2);
    bulb.position.y = it.h * 0.75 * M;
    if (shadow) {
      bulb.castShadow = true;
      Object.assign(bulb.shadow, { bias: -0.002, mapSize: new THREE.Vector2(512, 512) });
      bulb.shadow.camera.near = 0.05; // a wall the lamp stands against still blocks it
    }
    // the photo renderer can't shine through a closed shade, so its bulb hangs just below it
    bulb.userData.photoY = (BY_TYPE[it.type].shape === 'lamp' ? it.h - shadeHeight(it.h) - 4 : -4) * M;
    group.add(bulb);
  }

  // One floor's walls, floors, doors and windows. walls: what to hide when it's in the way; solid: what
  // stops you walking; posts: outside corners, hidden with the walls either side.
  function buildShell(ctx, rooms, stairs, focus) {
    const lg = new THREE.Group(), walls = [], posts = [], solid = [], { sel } = ctx, links = linkWalls(rooms);
    rooms.forEach((room, ri) => {
      if (focus && room !== focus) return;
      const link = links[ri], pts = room.points, ws = wallInfo(pts), H = room.height;
      const outer = outerPoints(pts, link.map(l => l.spans[0][2]), link.map(l => l.spans.at(-1)[2]));
      const sign = Math.sign(area(pts)) || 1;

      // floor
      const v2 = ([x, y]) => new THREE.Vector2(x * M, -y * M);
      // ceilings show only while walking (they'd hide everything from above); in daylight they're
      // there unseen, so the sun comes in through the windows rather than straight down
      if (ctx.indoors || ctx.lighting === 'sun') {
        const ceiling = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(v2))).rotateX(-Math.PI / 2),
          ctx.indoors ? standard('#f7f6f2', 'paint', { side: THREE.BackSide })
            : new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
        ceiling.position.y = H * M;
        lg.add(ceiling);
      }
      const shape = new THREE.Shape(pts.map(v2));
      // stairwell: a hole above any stairs on the floor below that fit inside this room
      for (const st of stairs) {
        const c = itemCorners(st);
        if (c.every(q => pointInPolygon(q, pts))) shape.holes.push(new THREE.Path(c.map(v2)));
      }
      const floorGeo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
      const floorTex = texture(room.floor.material); // the boards' and tiles' joints show in the light
      const floorMat = standard(room.floor.colour, FLOOR_SURFACE[room.floor.material] || 'plain', { map: floorTex, bumpMap: floorTex, bumpScale: 0.6 });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.y = 0.001;
      floor.userData = { roomId: room.id };
      lg.add(floor);

      // a box laid along wall w: u/v centre, size, s = offset into the room
      const box = (w, u, v, su, sv, st, s, material) => {
        const m = new THREE.Mesh(metreUVs(new THREE.BoxGeometry(su * M, sv * M, st * M), su * M, sv * M, st * M), material); // (curtains have a weave)
        m.position.set((w.a[0] + w.d[0] * u + w.n[0] * s) * M, v * M, (w.a[1] + w.d[1] * u + w.n[1] * s) * M);
        m.rotation.y = Math.atan2(-w.d[1], w.d[0]);
        return m;
      };
      const loop = (w, rect, s) => new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
        [[rect.u0, rect.v0], [rect.u1, rect.v0], [rect.u1, rect.v1], [rect.u0, rect.v1]].map(([u, v]) =>
          new THREE.Vector3((w.a[0] + w.d[0] * u + w.n[0] * s) * M, v * M, (w.a[1] + w.d[1] * u + w.n[1] * s) * M))), outline);

      const mine = []; // this room's walls, in order
      ws.forEach((w, i) => {
        const wall = room.walls[i], openings = link[i].openings, dado = wall.dado.on ? wall.dado.height : null;
        const Tat = u => thicknessAt(link[i], u), T = link[i].spans[0][2], cuts = link[i].spans.map(s => s[0]);
        const meshes = [];
        solid.push({ w, link: link[i], doors: openings.filter(o => o.type === 'door').map(o => resolveOpening(o, w.len, H)) });
        // which box face (+z = 4, -z = 5) faces into the room
        const inner = -w.d[1] * w.n[0] + w.d[0] * w.n[1] > 0 ? 4 : 5;
        for (const c of wallCells(w.len, H, openings, dado ? [dado] : [], cuts)) {
          const lower = dado && c.v1 <= dado, colour = lower ? wall.dado.below : wall.paint, ct = Tat((c.u0 + c.u1) / 2);
          const faces = Array(6).fill(body);
          faces[inner] = paint(colour);
          const m = box(w, (c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2, c.u1 - c.u0, c.v1 - c.v0, ct, -ct / 2, faces);
          m.userData = { roomId: room.id, wall: i };
          const mid = (c.u0 + c.u1) / 2;
          if (link[i].shared.some(([lo, hi]) => mid > lo && mid < hi)) m.userData.shares = [w.n[0] * ct * M, w.n[1] * ct * M];
          meshes.push(m);
          const fin = lower ? wall.dado.finish : wall.finish;
          if (fin && fin.type !== 'paint') {
            const base = lower || !dado ? 0 : dado, band = lower ? dado : H - base;
            const p = finishPlane(w, c, inner === 5, base, band, fin.pattern, colour, fin.colour2, { wallpaper: 'paint', panelling: 'woodwork', tiles: 'tile' }[fin.type]);
            p.userData = { roomId: room.id, wall: i };
            meshes.push(p);
          }
        }
        if (dado && !wall.dado.noRail) {
          for (const [u0, u1] of railSegments(w.len, H, openings, dado - RAIL_H / 2, dado + RAIL_H / 2)) {
            const m = box(w, (u0 + u1) / 2, dado, u1 - u0, RAIL_H, RAIL_D, RAIL_D / 2, paint(wall.dado.rail, 'woodwork'));
            m.userData = { roomId: room.id, wall: i };
            meshes.push(m);
          }
        }
        const sk = wall.skirting;
        if (sk.on) { // stops at doors, runs under windows
          for (const [u0, u1] of railSegments(w.len, H, openings, 0, sk.height)) {
            const m = box(w, (u0 + u1) / 2, sk.height / 2, u1 - u0, sk.height, SKIRT_D, SKIRT_D / 2, paint(sk.colour, 'woodwork'));
            m.userData = { roomId: room.id, wall: i };
            meshes.push(m);
          }
        }
        for (const op of wall.openings) { // glass once, by the owning side
          const ot = resolveOpening(op, w.len, H), T = Tat((ot.u0 + ot.u1) / 2); // the wall's thickness where this opening is
          const outside = !link[i].shared.some(([lo, hi]) => (ot.u0 + ot.u1) / 2 > lo && (ot.u0 + ot.u1) / 2 < hi);
          if (op.type === 'door') { // floor through the doorway, so there's no gap to look down into
            const a = [w.a[0] + w.d[0] * ot.u0, w.a[1] + w.d[1] * ot.u0], b = [w.a[0] + w.d[0] * ot.u1, w.a[1] + w.d[1] * ot.u1];
            const sill = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([a, b, [b[0] - w.n[0] * T, b[1] - w.n[1] * T], [a[0] - w.n[0] * T, a[1] - w.n[1] * T]].map(v2))).rotateX(-Math.PI / 2), floorMat);
            sill.position.y = 0.001;
            sill.userData = { roomId: room.id };
            lg.add(sill);
          }
          if (op.type === 'door' && op.style) {
            for (const m of patioDoor(w, T, resolveOpening(op, w.len, H), op, box, glass, mat)) {
              m.userData = { roomId: room.id, wall: i, opId: op.id, outside };
              meshes.push(m);
            }
          }
          if (op.type !== 'window') continue;
          const o = resolveOpening(op, w.len, H);
          const parts = op.bay
            ? bayWindow(bayOutline(w, T, o, op), o.v0, o.v1, glass, mat)
            : [box(w, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, o.u1 - o.u0, o.v1 - o.v0, 1, -T / 2, glass), ...windowFrame(w, T, o, box, mat)];
          if (op.treatment) parts.push(...dressing(w, o, H, op.treatment, box, mat, ctx.lighting === 'evening', radiatorsUnder(room, w, o)));
          for (const m of parts) {
            m.userData = { roomId: room.id, wall: i, opId: op.id, outside };
            meshes.push(m);
          }
        }
        if (sel?.roomId === room.id && sel.wall === i) {
          const op = wall.openings.find(o => o.id === sel.opId);
          meshes.push(loop(w, op ? resolveOpening(op, w.len, H) : { u0: 0, u1: w.len, v0: 0, v1: H }, 0.5));
        }
        lg.add(...meshes);
        const mid = [w.a[0] + w.d[0] * w.len / 2, w.a[1] + w.d[1] * w.len / 2];
        mine.push({ meshes, x: mid[0] * M, z: mid[1] * M, nx: w.n[0], nz: w.n[1] });

        // fill the outside corner gap at convex corners
        const prev = ws[(i - 1 + ws.length) % ws.length];
        if ((prev.d[0] * w.d[1] - prev.d[1] * w.d[0]) * sign > 0) {
          const pT = link[(i - 1 + ws.length) % ws.length].spans.at(-1)[2];
          const p = pts[i], q = [p, [p[0] - prev.n[0] * pT, p[1] - prev.n[1] * pT], outer[i], [p[0] - w.n[0] * T, p[1] - w.n[1] * T]];
          const geo = new THREE.ExtrudeGeometry(new THREE.Shape(q.map(([x, y]) => new THREE.Vector2(x * M, -y * M))), { depth: H * M, bevelEnabled: false });
          const post = new THREE.Mesh(geo.rotateX(-Math.PI / 2), body);
          lg.add(post);
          posts.push({ post, i });
        }
      });
      walls.push(...mine);
      for (const p of posts) if (p.i != null) { p.a = mine[p.i]; p.b = mine[(p.i || ws.length) - 1]; delete p.i; }

      if (sel?.roomId === room.id && sel.wall == null && !sel.itemId) {
        const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map(([x, y]) => new THREE.Vector3(x * M, 0.01, y * M))), outline);
        lg.add(ring);
      }
    });
    return { group: lg, walls, posts, solid };
  }

  // A patterned skin just in front of a wall cell, its pattern pinned to the wall (so cells line up).
  function finishPlane(w, c, flip, base, band, pattern, a, b, surface) {
    const f = FINISHES[pattern], [tw, th] = [f.tile[0], f.tile[1] ?? band];
    const geo = new THREE.PlaneGeometry((c.u1 - c.u0) * M, (c.v1 - c.v0) * M), uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      const x = uv.getX(k), y = uv.getY(k), u = flip ? c.u1 - x * (c.u1 - c.u0) : c.u0 + x * (c.u1 - c.u0);
      uv.setXY(k, u / tw, (c.v0 + y * (c.v1 - c.v0) - base) / th);
    }
    const tex = finishTexture(pattern, a, b);
    const material = app.trueColour ? new THREE.MeshBasicMaterial({ map: tex }) : standard('#ffffff', surface, { map: tex });
    material.userData.surface = surface;
    const m = new THREE.Mesh(geo, material);
    const u = (c.u0 + c.u1) / 2, s = 0.15; // just off the wall face, into the room
    m.position.set((w.a[0] + w.d[0] * u + w.n[0] * s) * M, ((c.v0 + c.v1) / 2) * M, (w.a[1] + w.d[1] * u + w.n[1] * s) * M);
    m.rotation.y = Math.atan2(-w.d[1], w.d[0]) + (flip ? Math.PI : 0);
    return m;
  }

  // A window's frame: all round, with uprights so no pane is much over 90 cm wide.
  function windowFrame(w, T, o, box, mat) {
    const frame = mat('#f7f7f4', 'woodwork'), F = Math.min(5, (o.u1 - o.u0) / 6, (o.v1 - o.v0) / 6), D = Math.min(6, T), W = o.u1 - o.u0, H = o.v1 - o.v0;
    const u = (o.u0 + o.u1) / 2, v = (o.v0 + o.v1) / 2, n = Math.max(1, Math.round(W / 90)), parts = [];
    for (const y of [o.v0 + F / 2, o.v1 - F / 2]) parts.push(box(w, u, y, W, F, D, -T / 2, frame));
    for (let k = 0; k <= n; k++) parts.push(box(w, o.u0 + F / 2 + (k * (W - F)) / n, v, F, H - 2 * F, D, -T / 2, frame));
    return parts;
  }

  // Glazed patio doors, shown closed: glass panes in frames (French: two leaves; sliding: two panes,
  // one behind the other; bi-fold: a row of narrow panels).
  function patioDoor(w, T, o, op, box, glass, mat) {
    const frame = mat(op.frame || '#f7f7f4', 'woodwork'), F = 6, parts = [];
    const pane = (u0, u1, s) => {
      const uc = (u0 + u1) / 2, vc = (o.v0 + o.v1) / 2, pw = u1 - u0, ph = o.v1 - o.v0;
      parts.push(box(w, uc, vc, pw - 2 * F, ph - 2 * F, 1, s, glass),
        box(w, uc, o.v1 - F / 2, pw, F, 5, s, frame), box(w, uc, o.v0 + F / 2, pw, F, 5, s, frame),
        box(w, u0 + F / 2, vc, F, ph, 5, s, frame), box(w, u1 - F / 2, vc, F, ph, 5, s, frame));
    };
    const W = o.u1 - o.u0, mid = (o.u0 + o.u1) / 2;
    if (op.style === 'garage') { // closed sectional door: a panel with horizontal joints, in the frame
      const H = o.v1 - o.v0, sections = Math.max(3, Math.round(H / 50)), joint = mat('#' + new THREE.Color(op.frame || '#f7f7f4').multiplyScalar(0.8).getHexString(), 'woodwork');
      parts.push(box(w, mid, (o.v0 + o.v1) / 2, W, H, 4, -T / 2, frame));
      for (let k = 1; k < sections; k++) parts.push(box(w, mid, o.v0 + (k * H) / sections, W, 1.2, 5, -T / 2, joint));
      return parts;
    }
    if (op.style === 'sliding') {
      pane(o.u0, mid + 4, -T / 3);
      pane(mid - 4, o.u1, (-2 * T) / 3);
    } else if (op.style === 'bifold') {
      const n = bifoldPanels(W);
      for (let k = 0; k < n; k++) pane(o.u0 + (k * W) / n, o.u0 + ((k + 1) * W) / n, -T / 2);
    } else {
      pane(o.u0, mid, -T / 2);
      pane(mid, o.u1, -T / 2);
    }
    return parts;
  }

  // Curtains on a pole or a roman blind, inside the room: drawn back and part-way down by day, closed in
  // the evening. clear: how far a radiator under the window sticks out, so closed curtains hang in front of it.
  function dressing(w, o, H, t, box, mat, closed, clear) {
    const fabric = mat(t.colour, 'fabric'), mid = (o.u0 + o.u1) / 2, W = o.u1 - o.u0;
    const side = -w.d[1] * w.n[0] + w.d[0] * w.n[1] > 0 ? 1 : -1; // which way is into the room, for a shape turned to lie along the wall
    if (t.type === 'blind') {
      if (!closed) return [box(w, mid, o.v1 - 18, W + 6, 36, 3, 2, fabric)];
      const drop = o.v1 - o.v0 + 3, n = Math.max(2, Math.round(drop / 28)), parts = [];
      for (let k = 0; k < n; k++) { // flat folds, each tipped out a little over the one below
        const m = box(w, mid, o.v1 - ((k + 0.5) * drop) / n, W + 6, drop / n + 1, 0.8, 2.6, fabric);
        parts.push(m.rotateX(-side * Math.atan2(2, drop / n)));
      }
      return parts;
    }
    const top = Math.min(H - 4, o.v1 + 18), bottom = t.length === 'sill' ? Math.max(2, o.v0 - 12) : 2;
    const out = closed && clear > 5 ? clear + 5 : 9, parts = [box(w, mid, top + 2, W + 60, 3, 3, out, mat('#3c3b3a', 'metal'))];
    const reach = closed ? W / 2 + 20.5 : Math.max(25, W * 0.22);
    for (const [from, dir] of [[o.u0 - 20, 1], [o.u1 + 20, -1]]) { // each hangs in soft folds, deeper when it's gathered up
      const folds = Math.max(2, Math.round(reach / (closed ? 13 : 8))), n = folds * 8, path = [];
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * folds * Math.PI * 2;
        path.push([from + dir * ((k / n) * reach), side * (out + (closed ? 2.6 : 3.4) * Math.sin(a) * (0.85 + 0.15 * Math.sin(a * 0.37 + 1)))]);
      }
      const m = new THREE.Mesh(solid({ strip: path, y0: bottom, y1: top, thick: 0.6 }), fabric);
      m.position.set(w.a[0] * M, 0, w.a[1] * M);
      m.rotation.y = Math.atan2(-w.d[1], w.d[0]);
      parts.push(m);
    }
    return parts;
  }
  // How far radiators under a window stick out from its wall (cm).
  function radiatorsUnder(room, w, o) {
    let out = 0;
    for (const it of room.items) if (it.type === 'radiator') {
      const c = itemCorners(it).map(([x, y]) => [x - w.a[0], y - w.a[1]]), us = c.map(([x, y]) => x * w.d[0] + y * w.d[1]), ss = c.map(([x, y]) => x * w.n[0] + y * w.n[1]);
      if (Math.max(...us) > o.u0 - 20 && Math.min(...us) < o.u1 + 20 && Math.min(...ss) < 15 && Math.min(...ss) > -5) out = Math.max(out, ...ss);
    }
    return out;
  }

  // A bay window from the sill up: glass round its three sides, posts at the corners, a board at
  // the bottom and a small lead roof. pts is its outline in plan (from bayOutline).
  function bayWindow(pts, v0, v1, glass, mat) {
    const pane = (p, q) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(q[0] - p[0], q[1] - p[1]) * M, (v1 - v0) * M, 0.01), glass);
      m.position.set(((p[0] + q[0]) / 2) * M, ((v0 + v1) / 2) * M, ((p[1] + q[1]) / 2) * M);
      m.rotation.y = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
      return m;
    };
    const post = p => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, (v1 - v0) * M, 0.06), mat('#f7f7f4', 'woodwork'));
      m.position.set(p[0] * M, ((v0 + v1) / 2) * M, p[1] * M);
      return m;
    };
    const slab = (y0, y1, colour, surface) => {
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * M, -y * M))), { depth: (y1 - y0) * M, bevelEnabled: false });
      const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), mat(colour, surface));
      m.position.y = y0 * M;
      return m;
    };
    return [pane(pts[0], pts[1]), pane(pts[1], pts[2]), pane(pts[2], pts[3]), post(pts[1]), post(pts[2]),
      slab(v0 - 8, v0, '#f7f7f4', 'woodwork'), slab(v1, v1 + 12, '#5b5d60', 'roof')];
  }

  // Levels to draw: the focused room's, or by the Show setting (all / up to this floor / this floor).
  function shownLevels(ctx = main.ctx) {
    const { state } = ctx, levels = [...state.levels].sort((a, b) => a.elevation - b.elevation);
    const cur = levels.find(l => l.id === ctx.level) || levels[0];
    const focus = state.rooms.find(r => r.id === ctx.focus);
    if (focus) return levels.filter(l => l.id === focus.level);
    if (ctx.indoors) return [cur];
    return levels.filter(l => ctx.show3d === 'all' || (ctx.show3d === 'this' ? l === cur : l.elevation <= cur.elevation));
  }
  const elevationOf = room => (app.state.levels.find(l => l.id === room.level)?.elevation || 0) * M;

  // Does it need a soft shadow on the floor, so raised things read as raised? Not for things standing on
  // something else (a monitor on a desk), whose shadow would land on the floor underneath it.
  function floats(it, room) {
    const def = BY_TYPE[it.type];
    const standsOn = o => o !== it && it.elev - ((o.elev || 0) + o.h) > -2 && it.elev - ((o.elev || 0) + o.h) < 6 && polygonsOverlap(itemCorners(o), itemCorners(it));
    return it.elev > 0 && !def?.light && !def?.wall && !room.items.some(standsOn);
  }

  // One piece of furniture, standing at the origin facing +z.
  function buildItem(it, outline, raised) {
    const g = new THREE.Group(), base = new THREE.Color(it.colour), def = BY_TYPE[it.type], surface = ITEM_SURFACE[def?.shape] || 'plain';
    const model = it.type === 'model' ? modelIfReady(it.modelId) : null;
    if (model === undefined) loadModel(it.modelId).then(() => (dirty = true)); // box until it's loaded
    if (model) { // stretch the model to the item's size, standing on the floor, centred
      const tilt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...TILTS[it.tilt || ''].euler));
      const box = model.box.clone().applyMatrix4(tilt); // exact for quarter turns
      const size = box.getSize(new THREE.Vector3()).max(new THREE.Vector3(1e-6, 1e-6, 1e-6)), centre = box.getCenter(new THREE.Vector3());
      const k = new THREE.Vector3((it.w * M) / size.x, (it.h * M) / size.y, (it.d * M) / size.z);
      const copy = model.scene.clone(true), fit = new THREE.Group();
      copy.applyMatrix4(tilt);
      fit.scale.copy(k);
      fit.position.set(-centre.x * k.x, -box.min.y * k.y, -centre.z * k.z);
      if (it.flip) { fit.scale.x *= -1; fit.position.x *= -1; } // mirrored left to right
      fit.add(copy);
      fit.traverse(o => (o.userData = { itemId: it.id, shared: true }));
      g.add(fit);
    }
    // parts that look the same are joined, so a piece is only a few things to draw however detailed it is
    const patterned = def?.rug && it.pattern && it.pattern !== 'plain', groups = new Map();
    for (const p of model ? [] : parts(it)) {
      const colour = typeof p.c === 'string' ? p.c : '#' + base.clone().multiplyScalar(p.c).getHexString();
      const own = p.tris || patterned, glow = !!def?.light && (p.glow ?? p.c === 1); // glow: a lamp's shade or bulb, lit in photo renders
      const material = p.screen && hello ? helloMat : patterned ? standard('#ffffff', 'carpet', { map: rugTexture(it) })
        : p.tris ? standard(colour, surface, { side: THREE.DoubleSide }) : mat(colour, p.surface || surface, p.tex); // (roofs are open: both sides drawn)
      const key = own ? groups.size : material.uuid + glow;
      if (!groups.has(key)) groups.set(key, { material, glow, list: [] });
      groups.get(key).list.push(solid(p, patterned || p.screen));
    }
    for (const { material, glow, list } of groups.values()) {
      const m = new THREE.Mesh(list.length > 1 ? mergeGeometries(list) : list[0], material);
      m.userData = { itemId: it.id, glow };
      g.add(m);
    }
    if (raised) {
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(it.w * M * 1.15, it.d * M * 1.15).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity: 0.45, depthWrite: false }));
      shadow.position.y = -it.elev * M + 0.003;
      shadow.userData = { itemId: it.id };
      g.add(shadow);
    }
    if (outline) {
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(it.w * M, it.h * M, it.d * M).translate(0, it.h / 2 * M, 0));
      g.add(new THREE.LineSegments(edges, outline));
    }
    return g;
  }

  function frame() {
    leaveRoom();
    const shown = new Set(shownLevels().map(l => l.id));
    const room = app.state.rooms.find(r => r.id === (app.focus || app.sel?.roomId));
    const rooms = room ? [room] : app.state.rooms.filter(r => shown.has(r.level));
    const pts = rooms.flatMap(r => r.points);
    if (!pts.length) return;
    const y = Math.max(...rooms.map(elevationOf));
    const xs = pts.map(p => p[0] * M), zs = pts.map(p => p[1] * M);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const size = Math.max(x1 - x0, z1 - z0, 2);
    controls.target.set((x0 + x1) / 2, y + 0.8, (z0 + z1) / 2);
    // clear the roof's ridge when it's showing
    const roofs = app.showRoof ? rooms.flatMap(r => r.items).filter(i => BY_TYPE[i.type]?.roof) : [];
    const lift = Math.max(0, ...roofs.map(i => (i.elev + i.h) * M));
    // further back where it's narrow, so a phone shows all of it
    const wide = (container.clientWidth || innerWidth) / (container.clientHeight || innerHeight), back = app.touch ? clamp(0.85 / wide, 1, 2) : 1;
    camera.position.set(controls.target.x + size * 0.8 * back, y + lift + (size * 1.3 + 2) * back, controls.target.z + size * 1.4 * back);
    controls.update();
  }

  // ---- walk-through ----
  const walker = new PointerLockControls(camera, renderer.domElement), keys = new Set(), clock = new THREE.Clock();
  addEventListener('keydown', e => walk && keys.add(e.code));
  let typed = '';
  addEventListener('keydown', e => {
    if (e.target.closest?.('input, select, textarea') || e.key.length !== 1 || !container.clientWidth) return;
    typed = (typed + e.key.toLowerCase()).slice(-5);
    if (typed === 'hello') { hello = !hello; dirty = true; }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  walker.addEventListener('unlock', () => paused || setWalk(false)); // (a photo needs the mouse back, but you're still standing there)

  // Put the camera in a room at eye height: through its first door, a step inside and facing into the
  // room; else in the middle.
  function stand(room) {
    const ws = wallInfo(room.points), i = room.walls.findIndex(w => w.openings.some(o => o.type === 'door'));
    let c = interiorPoint(room.points), look = [1, 0];
    if (i >= 0) {
      const w = ws[i], o = resolveOpening(room.walls[i].openings.find(o => o.type === 'door'), w.len, room.height), u = (o.u0 + o.u1) / 2;
      const mid = c;
      c = [w.a[0] + w.d[0] * u + w.n[0] * 60, w.a[1] + w.d[1] * u + w.n[1] * 60];
      look = [mid[0] - c[0], mid[1] - c[1]]; // towards the middle of the room
    }
    camera.position.set(c[0] * M, elevationOf(room) + EYE * M, c[1] * M);
    camera.lookAt(camera.position.x + look[0], camera.position.y - 0.2, camera.position.z + look[1]);
  }

  function setWalk(on, room) {
    if (on === !!walk) return;
    if (on) {
      room ??= app.state.rooms.find(r => r.id === (app.focus || app.sel?.roomId)) || app.levelRooms()[0];
      if (!room) return;
      app.level = room.level;
      walk = { pos: camera.position.clone(), target: controls.target.clone() };
      controls.enabled = false;
      stand(room);
      camera.fov = 70; // wider, like being in the room
      camera.updateProjectionMatrix();
      clock.getDelta();
    } else {
      if (walker.isLocked) walker.unlock(); // (phones have no pointer lock to let go of)
      camera.position.copy(walk.pos);
      controls.target.copy(walk.target);
      camera.fov = 50;
      camera.updateProjectionMatrix();
      controls.enabled = true;
      walk = null;
      keys.clear();
    }
    app.walking = on;
    look = null;
    push = [0, 0];
    knob.style.translate = '';
    stick.hidden = !on || !app.touch;
    app.onWalk(on);
    dirty = true;
  }

  // On a touch screen: drag the view to look round, and push the circle to walk.
  const stick = document.getElementById('stick'), knob = stick.firstElementChild;
  let push = [0, 0], look = null; // how far the circle's pushed (each -1 to 1); the finger that's looking round: { id, x, y }
  const pushTo = e => {
    const r = stick.getBoundingClientRect(), R = r.width / 2, x = e.clientX - r.left - R, y = e.clientY - r.top - R, k = Math.min(1, R / Math.max(Math.hypot(x, y), 1));
    push = [(x * k) / R, (y * k) / R];
    knob.style.translate = `${x * k * 0.6}px ${y * k * 0.6}px`;
  };
  stick.onpointerdown = e => { stick.setPointerCapture(e.pointerId); pushTo(e); };
  stick.onpointermove = e => { if (stick.hasPointerCapture(e.pointerId)) pushTo(e); };
  stick.onlostpointercapture = () => { push = [0, 0]; knob.style.translate = ''; };
  function lookRound(e) {
    const turn = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    turn.y += (e.clientX - look.x) * 0.005;
    turn.x = clamp(turn.x + (e.clientY - look.y) * 0.005, -1.4, 1.4);
    camera.quaternion.setFromEuler(turn);
    Object.assign(look, { x: e.clientX, y: e.clientY });
  }

  // Would stepping from p to q (plan cm) walk into a wall? Doors let you through, but not sideways
  // out of the doorway into the wall.
  // ponytail: walls only, furniture is walk-through; add item boxes here if that matters.
  function blocked(p, q) {
    const inBand = (x, { w, link }) => {
      const rx = x[0] - w.a[0], ry = x[1] - w.a[1], s = rx * w.n[0] + ry * w.n[1], u = rx * w.d[0] + ry * w.d[1];
      return s < BUF && s > -thicknessAt(link, clamp(u, 0, w.len)) - BUF && u > -BUF && u < w.len + BUF ? u : null;
    };
    const inDoor = (f, u) => f.doors.some(o => u > o.u0 + BUF && u < o.u1 - BUF);
    return main.solid.some(f => {
      const u = inBand(q, f), from = inBand(p, f);
      if (u == null || (from != null && !inDoor(f, from))) return false; // already against this wall (e.g. at a corner): let them out
      return !inDoor(f, u);
    });
  }

  function stepWalk() {
    const dt = Math.min(clock.getDelta(), 0.1);
    const k = c => keys.has(c), pushed = push[0] || push[1];
    if (!walker.isLocked && !pushed) return;
    const fwd = pushed ? -push[1] : (k('KeyW') || k('ArrowUp')) - (k('KeyS') || k('ArrowDown'));
    const side = pushed ? push[0] : (k('KeyD') || k('ArrowRight')) - (k('KeyA') || k('ArrowLeft'));
    if (!fwd && !side) return;
    const dist = pushed ? 2 * dt : (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3 : 1.4) * dt / Math.hypot(fwd, side);
    const from = camera.position.clone();
    walker.moveForward(fwd * dist);
    walker.moveRight(side * dist);
    const to = camera.position.clone(), plan = v => [v.x / M, v.z / M];
    // slide along walls: try the whole step, then each axis on its own
    for (const [x, z] of [[to.x, to.z], [to.x, from.z], [from.x, to.z], [from.x, from.z]]) {
      if (!blocked(plan(from), [x / M, z / M])) return camera.position.set(x, from.y, z);
    }
  }

  // click (not drag) selects whatever wall / floor / window is under the pointer
  const ray = new THREE.Raycaster(), down = new THREE.Vector2(), canvas = renderer.domElement;
  const fingers = new Set();
  let several = false, lastTap = null; // several: more than one finger's been down, so it's not a tap
  canvas.addEventListener('pointerdown', e => {
    down.set(e.clientX, e.clientY);
    fingers.add(e.pointerId);
    several = fingers.size > 1 || (several && fingers.size > 0);
    if (walk && e.pointerType !== 'mouse' && !look) {
      look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    }
  });
  function aim(e) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  }
  function hitAt(e) {
    aim(e);
    return ray.intersectObjects(main.house.children, true).find(h => h.object.visible && h.object.material !== unseen && (h.object.userData.roomId || h.object.userData.itemId));
  }
  function pick(e) {
    const d = hitAt(e)?.object.userData;
    if (!d) return null;
    if (d.itemId) return { roomId: app.state.rooms.find(r => r.items.some(i => i.id === d.itemId)).id, itemId: d.itemId };
    return { roomId: d.roomId, wall: d.wall, opId: d.opId };
  }

  // Drag furniture that's selected (one piece, or several) across the floor; anything else turns the
  // view as usual, so a piece can't be knocked out of place while looking round. It moves level with
  // where it was picked up, and snaps just as it does on the plan (app.moving, from plan.js).
  let move = null; // { drag (from plan.js), plane, from: where it was picked up, moved }
  const chosen = id => !!id && (app.sel?.itemId === id || !!app.picked?.has(id));
  const onPlane = e => { aim(e); return ray.ray.intersectPlane(move.plane, new THREE.Vector3()); };
  container.addEventListener('pointerdown', e => { // (before the orbit controls see it)
    if (move && e.pointerId !== move.id) return e.stopPropagation(); // another finger, while one's moving something
    if (e.target !== canvas || e.button !== 0 || walk || cells) return;
    const hit = hitAt(e), id = hit?.object.userData.itemId;
    if (!chosen(id)) return;
    controls.enabled = false;
    canvas.setPointerCapture(e.pointerId);
    move = { id: e.pointerId, drag: app.moving(id), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y), from: hit.point, sx: e.clientX, sy: e.clientY, moved: false };
  }, true);
  canvas.addEventListener('pointermove', e => {
    if (look?.id === e.pointerId) return lookRound(e);
    if (move && e.pointerId !== move.id) return;
    if (!move) {
      if (!e.buttons && !walk && !cells) canvas.style.cursor = (app.sel?.itemId || app.picked) && chosen(hitAt(e)?.object.userData.itemId) ? 'move' : '';
      return;
    }
    if (!move.moved && Math.hypot(e.clientX - move.sx, e.clientY - move.sy) <= (app.touch ? 10 : 4)) return;
    const p = onPlane(e);
    if (!p || p.distanceTo(camera.position) > 60) return; // pointing at the horizon
    move.moved = true;
    move.drag.to((p.x - move.from.x) / M, (p.z - move.from.z) / M, e.shiftKey);
  });
  const endMove = () => {
    const m = move;
    move = null;
    if (!m) return false;
    controls.enabled = true;
    if (m.moved) m.drag.end();
    return m.moved;
  };
  canvas.addEventListener('pointercancel', e => {
    fingers.delete(e.pointerId);
    several = fingers.size > 0;
    if (look?.id === e.pointerId) look = null;
    endMove();
  });
  canvas.addEventListener('pointerup', e => {
    const one = !several, touch = e.pointerType !== 'mouse';
    fingers.delete(e.pointerId);
    if (!fingers.size) several = false;
    if (look?.id === e.pointerId) look = null;
    if (move && e.pointerId !== move.id) return;
    if (endMove() || cells) return;
    if (walk) return touch || walker.isLocked || walker.lock();
    if (!one || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (touch ? 10 : 4)) return;
    app.select(pick(e));
    if (!touch) return;
    const twice = lastTap && e.timeStamp - lastTap.at < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
    lastTap = twice ? null : { at: e.timeStamp, x: e.clientX, y: e.clientY };
    if (twice) focusOn(e);
  });
  canvas.addEventListener('dblclick', e => app.touch || focusOn(e));
  function focusOn(e) {
    if (walk || cells) return;
    const sel = pick(e);
    if (sel) app.setFocus(sel.roomId);
  }

  const main = createStage(Object.create(app, { indoors: { get: () => !!walk } })); // the 3D view itself
  function buildMain() {
    if (mats.size > 800) { // e.g. after a lot of trying colours out: start the shared materials afresh
      for (const s of stages) s.clear();
      for (const m of mats.values()) m.dispose();
      mats.clear();
    }
    main.build();
    dirty = !!cells; // (while comparing, the pictures still need doing)
  }
  // Pictures to keep (light: true) are the same whichever way the app looks.
  function draw(stage, light) {
    stage.backdrop(app.dark && !light);
    stage.cutaway();
    if (stage.shadowsDue) renderer.shadowMap.needsUpdate = true;
    stage.shadowsDue = false;
    renderer.render(stage.scene, camera);
  }
  function drawMain(light) {
    if (cells) { lens(container.clientWidth / container.clientHeight); cells.due = true; } // (a thumbnail, while comparing)
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, container.clientWidth, container.clientHeight);
    draw(main, light);
  }
  function lens(aspect, fov = 50) {
    if (camera.aspect === aspect && camera.fov === fov) return;
    Object.assign(camera, { aspect, fov });
    camera.updateProjectionMatrix();
  }

  // ---- compare: several pictures of the same view, side by side ----
  // list: one ctx-like object per picture ({ state, level, focus, lighting, sunHour… }, anything left out
  // is as in the app), in rows of cols; null to stop. One camera serves them all, so they turn together.
  function compare(list, cols) {
    if (!list) {
      if (!cells) return;
      if (cells.indoors) leaveRoom();
      cells.stages.forEach(s => s.dispose());
      cells = null;
      lens(container.clientWidth / container.clientHeight);
      dirty = true;
      return;
    }
    cells ??= { stages: [], indoors: null };
    const mine = cells;
    while (mine.stages.length > list.length) mine.stages.pop().dispose();
    list.forEach((c, i) => {
      const ctx = Object.create(app, { sel: { value: null }, indoors: { get: () => !!mine.indoors } });
      for (const [k, v] of Object.entries(c)) Object.defineProperty(ctx, k, { value: v });
      if (mine.stages[i]) mine.stages[i].ctx = ctx;
      else mine.stages.push(createStage(ctx, 1024));
    });
    mine.cols = cols;
    dirty = true;
  }
  const GAP = 3;
  function drawCells(light) {
    const W = container.clientWidth, H = container.clientHeight, { stages: list, cols } = cells, rows = Math.ceil(list.length / cols);
    const w = (W - GAP * (cols - 1)) / cols, h = (H - GAP * (rows - 1)) / rows;
    if (dirty) list.forEach(s => s.build());
    dirty = false;
    // tall, narrow pictures see further up and down, so the sides aren't cut off
    const fov = cells.indoors ? 70 : 50, k = Math.max(1, 0.9 / (w / h));
    lens(w / h, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * k) * 180) / Math.PI);
    renderer.setScissorTest(false);
    renderer.setClearColor(app.dark && !light ? 0x0f1113 : 0xffffff);
    renderer.clear();
    renderer.setScissorTest(true);
    list.forEach((s, i) => {
      const at = [(i % cols) * (w + GAP), H - h - Math.floor(i / cols) * (h + GAP), w, h];
      renderer.setViewport(...at);
      renderer.setScissor(...at);
      draw(s, light);
    });
    renderer.setScissorTest(false);
    cells.due = false;
  }
  // Compare from inside a room: drag to look round. null goes back to where the camera was.
  function standIn(room) {
    if (!cells) return;
    if (!room) return leaveRoom();
    cells.indoors ??= { pos: camera.position.clone(), target: controls.target.clone() };
    app.level = room.level;
    stand(room);
    // turning about a point just in front of your nose is looking round
    controls.target.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(0.02));
    Object.assign(controls, { minPolarAngle: 0.5, maxPolarAngle: Math.PI - 0.5, enableZoom: false, enablePan: false, rotateSpeed: -0.5 });
    dirty = true;
  }
  function leaveRoom() {
    if (!cells?.indoors) return;
    Object.assign(controls, { minPolarAngle: 0, maxPolarAngle: Math.PI * 0.495, enableZoom: true, enablePan: true, rotateSpeed: 1 });
    camera.position.copy(cells.indoors.pos);
    controls.target.copy(cells.indoors.target);
    cells.indoors = null;
    dirty = true;
  }

  // ---- a small picture of each thing in the furniture catalogue, made when it's first wanted ----
  const pictures = new Map(), PIC = [104, 78];
  let studio = null;
  function picture(def) {
    const key = pictureKey(def) + (app.dark ? ' dark' : '');
    if (pictures.has(key)) return pictures.get(key);
    if (!studio) {
      const scene = new THREE.Scene(), lamp = new THREE.DirectionalLight(0xffffff, 1.4);
      scene.background = new THREE.Color();
      lamp.position.set(2, 4, 5);
      scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c8, 2.3), lamp);
      studio = { scene, camera: new THREE.PerspectiveCamera(24, PIC[0] / PIC[1], 0.01, 200) };
    }
    studio.scene.background.set(app.dark ? '#4a4f55' : '#ffffff');
    const g = buildItem({ ...def, id: 'picture', name: '', rot: 0 }, null, false), box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3()), flat = def.d < def.h / 5 || def.wall; // flat against a wall: more from the front
    const dir = new THREE.Vector3(flat ? 0.45 : 0.75, def.h < def.d / 5 ? 1.1 : 0.55, 1).normalize();
    studio.scene.add(g);
    // far enough back that every corner is in the picture
    const cam = studio.camera, corners = [0, 1, 2, 3, 4, 5, 6, 7].map(k => new THREE.Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z));
    let far = box.getSize(new THREE.Vector3()).length() * 4;
    const place = d => { cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(); };
    for (let k = 0; k < 4; k++) {
      place(far);
      far *= Math.max(...corners.map(p => { const q = p.clone().project(cam); return Math.max(Math.abs(q.x), Math.abs(q.y)); })) / 0.88;
    }
    place(far);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, ...PIC);
    renderer.render(studio.scene, cam); // onto a corner of the 3D view, which is drawn over before it's seen
    const out = document.createElement('canvas'), k = renderer.getPixelRatio(), [w, h] = PIC.map(v => Math.floor(v * k));
    out.width = w;
    out.height = h;
    out.getContext('2d').drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
    discard(g);
    if (cells) cells.due = true;
    pictures.set(key, out.toDataURL());
    return pictures.get(key);
  }

  // The plan as it would look with other settings (list: what's different in each, as for compare), from where
  // the camera is now: small pictures for the 3D view's settings. null when it's finished with.
  let trial = null;
  function previews(list, w = 88, h = 76) {
    if (!list) { trial?.dispose(); trial = null; return null; }
    if (!container.clientWidth || cells || walk || paused) return null;
    trial ??= createStage(app, 512);
    const wide = container.clientWidth / container.clientHeight, k = Math.max(1, wide / (w / h)); // as much as the view shows, side to side
    const out = document.createElement('canvas'), g = out.getContext('2d'), r = renderer.getPixelRatio(), [pw, ph] = [w, h].map(v => Math.floor(v * r));
    out.width = pw;
    out.height = ph;
    const made = list.map(changes => {
      trial.ctx = Object.create(app, { sel: { value: null }, indoors: { value: false } });
      for (const [key, value] of Object.entries(changes)) Object.defineProperty(trial.ctx, key, { value });
      trial.build();
      lens(w / h, (2 * Math.atan(Math.tan((50 * Math.PI) / 360) * Math.min(k, 1.6)) * 180) / Math.PI);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, w, h);
      draw(trial); // onto a corner of the view, which is drawn over before it's seen
      g.drawImage(canvas, 0, canvas.height - ph, pw, ph, 0, 0, pw, ph);
      return out.toDataURL('image/jpeg', 0.85);
    });
    lens(wide);
    return made;
  }

  // Match the drawing to the pane's size.
  function fitCanvas() {
    const w = container.clientWidth, h = container.clientHeight, size = renderer.getSize(new THREE.Vector2());
    if (size.x === w && size.y === h) return;
    renderer.setSize(w, h);
    lens(w / h, camera.fov);
    if (cells) cells.due = true;
  }

  function animate() {
    requestAnimationFrame(animate);
    if (paused) return; // a photo render has the graphics card
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    fitCanvas();
    if (cells) { // only when something's changed: there can be a dozen pictures
      if (controls.update() || cells.due || dirty || hello) drawCells();
      return;
    }
    if (dirty) buildMain();
    if (hello) drawHello(performance.now() / 1000);
    if (walk) stepWalk();
    else controls.update();
    drawMain();
  }
  animate();

  // Small JPEG of the current 3D view, for version thumbnails.
  function thumbnail() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return null;
    fitCanvas(); // (it may have just changed)
    if (dirty || cells) buildMain();
    drawMain(true); // draw now: the WebGL buffer is only readable straight after a render
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = Math.round((240 * h) / w);
    c.getContext('2d').drawImage(renderer.domElement, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  }

  // The 3D view as it is now, full size, as a PNG data URL.
  function snapshot() {
    if (!container.clientWidth) return null;
    if (cells) { // the comparison, all of it
      drawCells(true);
      cells.due = true;
      return canvas.toDataURL('image/png');
    }
    if (dirty) buildMain();
    drawMain(true);
    return renderer.domElement.toDataURL('image/png');
  }

  // The part of a geometry one face group covers, as its own geometry (attributes shared if indexed).
  function groupGeometry(geo, { start, count }) {
    const out = new THREE.BufferGeometry();
    if (geo.index) {
      for (const [name, attr] of Object.entries(geo.attributes)) out.setAttribute(name, attr);
      out.setIndex(Array.from(geo.index.array.slice(start, start + count)));
    } else {
      for (const [name, attr] of Object.entries(geo.attributes)) {
        out.setAttribute(name, new THREE.BufferAttribute(attr.array.slice(start * attr.itemSize, (start + count) * attr.itemSize), attr.itemSize, attr.normalized));
      }
    }
    out.userData.photoOnly = true; // made for the photo copy; disposed with it
    return out;
  }

  // ---- photo renders and the Blender export ----
  // The garden round the whole house, lit to match the room.
  function gardenOutside(night) {
    const { rooms, levels } = app.state, { sun } = main, floor = Math.min(...rooms.map(r => levels.find(l => l.id === r.level)?.elevation || 0)) * M;
    const walls = [], roofs = [], box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }, m2 = ([x, y]) => [x * M, y * M], glow = [];
    for (const lv of levels) {
      const mine = rooms.filter(r => r.level === lv.id), links = linkWalls(mine), base = lv.elevation * M - floor;
      mine.forEach((room, ri) => {
        const link = links[ri], top = base + room.height * M + 0.25;
        const outer = outerPoints(room.points, link.map(l => l.spans[0][2]), link.map(l => l.spans.at(-1)[2]));
        for (const [x, y] of outer) Object.assign(box, { x0: Math.min(box.x0, x * M), x1: Math.max(box.x1, x * M), z0: Math.min(box.z0, y * M), z1: Math.max(box.z1, y * M) });
        roofs.push({ points: outer.map(m2), y: top });
        wallInfo(room.points).forEach((w, i) => {
          const at = (u, T) => m2([w.a[0] + w.d[0] * u - w.n[0] * T, w.a[1] + w.d[1] * u - w.n[1] * T]);
          const shared = u => link[i].shared.some(([lo, hi]) => u > lo && u < hi);
          const cuts = [...new Set([0, w.len, ...link[i].shared.flatMap(([lo, hi]) => [lo, hi])])].sort((a, b) => a - b);
          for (let k = 0; k < cuts.length - 1; k++) {
            const [u0, u1] = [cuts[k], cuts[k + 1]], T = thicknessAt(link[i], (u0 + u1) / 2);
            if (u1 - u0 < 1 || shared((u0 + u1) / 2)) continue;
            const openings = room.walls[i].openings.map(op => resolveOpening(op, w.len, room.height)).filter(o => (o.u0 + o.u1) / 2 > u0 && (o.u0 + o.u1) / 2 < u1);
            // ends run on to the corners
            walls.push({
              a: at(u0 - (k ? 0 : T), T), b: at(u1 + (k < cuts.length - 2 ? 0 : T), T), n: [-w.n[0], -w.n[1]], y0: base - 0.15, y1: top,
              openings: openings.map(o => ({ a: at(o.u0, T), b: at(o.u1, T), y0: base + o.v0 * M, y1: base + o.v1 * M })),
            });
            if (night) for (const o of openings) { const [x, z] = at((o.u0 + o.u1) / 2, T + 60); glow.push(new THREE.Vector3(x, base + 1.2, z)); }
          }
        });
      });
    }
    const dir = sun.position.clone().sub(sun.target.position).normalize(), cloudy = app.lighting === 'even';
    glow.sort((a, b) => a.distanceTo(camera.position) - b.distanceTo(camera.position)).splice(4);
    const g = createGarden({
      box, walls, roofs, night, cloudy, glow, month: app.lighting === 'sun' ? app.sunMonth : 6,
      sun: night ? null : { dir, colour: sun.color.clone().lerp(new THREE.Color('#ffffff'), 0.65), strength: cloudy ? 3 : 2.7 * sun.intensity },
    });
    g.scene.position.y = floor;
    return g;
  }

  // A copy of what's on screen with physically based materials, real glass and (in the evening)
  // glowing lamp shades. Photos leave out cut-away walls and the fake drop shadows, and add a sky
  // and ground; the export keeps every wall.
  function photoScene({ forExport = false } = {}) {
    if (dirty || cells) buildMain();
    const evening = app.lighting === 'evening', indoors = !!walk && !forExport, cache = new Map();
    const physical = (m, glow) => {
      const key = m.uuid + glow;
      if (!cache.has(key)) {
        const surface = m.userData.surface || 'plain';
        const out = surface === 'glass'
          ? standard('#ffffff', 'glass', { transparent: true, opacity: 0.08 }) // see-through with a faint reflection
          : standard(m.color, surface, { map: m.map ?? null, side: indoors ? THREE.DoubleSide : m.side, ...(m.bumpMap && { bumpMap: m.bumpMap, bumpScale: m.bumpScale }) });
        out.userData.surface = surface;
        if (surface === 'wood' && !forExport) out.roughness = 0.42; // a satin varnish, which catches the light from a window
        if (glow) { out.emissive.set('#ffcf99'); out.emissiveIntensity = PHOTO.glow; }
        if (m.emissiveMap) Object.assign(out, { emissive: m.emissive.clone(), emissiveMap: m.emissiveMap }); // a screen saying hello
        cache.set(key, out);
      }
      return cache.get(key);
    };
    const windowGlass = standard(evening ? '#45484b' : '#35373a', 'glass', { metalness: 1 });
    windowGlass.castShadow = false; // the sun comes straight through
    windowGlass.userData.window = true;
    const copy = (src, parent) => {
      let dst;
      if (src.isLine) return; // selection outlines
      if (src.isPointLight) {
        dst = new THREE.PointLight(src.color, PHOTO.bulb, 0, 2);
        dst.position.copy(src.position);
        if (src.userData.photoY != null) dst.position.y = src.userData.photoY;
        return parent.add(dst);
      }
      if (src.isMesh) {
        let m = src.material;
        if (m === unseen) { // a cut-away wall
          if (!forExport) return;
          m = src.userData.material;
        }
        if (!Array.isArray(m) && (m.colorWrite === false || (shadowTex && m.map === shadowTex))) return; // hidden ceilings, fake shadows
        // a window's glass: all you see in it is the room's reflection; the garden's put behind it afterwards
        const material = indoors && src.userData.outside && m.userData.surface === 'glass' ? windowGlass : src.userData.shared ? m : Array.isArray(m) ? m.map(x => physical(x, false)) : physical(m, evening && src.userData.glow);
        if (Array.isArray(material)) { // the path tracer needs one material per mesh: split by face group
          dst = new THREE.Group();
          for (const g of src.geometry.groups) dst.add(new THREE.Mesh(groupGeometry(src.geometry, g), material[g.materialIndex]));
        } else dst = new THREE.Mesh(src.geometry, material);
      } else dst = new THREE.Group();
      dst.position.copy(src.position);
      dst.quaternion.copy(src.quaternion);
      dst.scale.copy(src.scale);
      if (src.userData.shares) { // the far side of a shared wall is exactly where the next room's paint is: draw it in a little, so the paint shows
        dst.scale.z *= 0.97;
        dst.position.x += src.userData.shares[0] * 0.015;
        dst.position.z += src.userData.shares[1] * 0.015;
      }
      parent.add(dst);
      for (const c of src.children) copy(c, dst);
    };
    const out = new THREE.Scene();
    const { sun } = main;
    copy(main.house, out);
    if (sun.intensity > 0) {
      const s = new THREE.DirectionalLight(forExport ? sun.color : sun.color.clone().lerp(new THREE.Color('#ffffff'), 0.5), app.lighting === 'sun' ? sun.intensity * PHOTO.sunK : PHOTO.evenSun);
      s.position.copy(sun.position);
      s.target.position.copy(sun.target.position);
      out.add(s, s.target);
    }
    if (forExport) return { scene: out, camera: camera.clone() };
    let garden = null;
    const night = evening || (app.lighting === 'sun' && sun.intensity === 0);
    if (indoors) { // lit by its windows and lamps, looking out on a garden
      const focus = app.state.rooms.find(r => r.id === app.focus), levels = shownLevels();
      for (const lv of levels) {
        const rooms = app.state.rooms.filter(r => r.level === lv.id && (!focus || r === focus)), links = linkWalls(rooms);
        // the room you're in and the ones it opens on to: light from further off hardly gets here, and takes longer
        const here = rooms.findIndex(r => pointInPolygon([camera.position.x / M, camera.position.z / M], r.points));
        const near = room => here < 0 || room === rooms[here] || links[here].some(l => l.partners.some(p => p.room === room) && l.openings.length);
        rooms.forEach((room, ri) => {
          if (!near(room)) return;
          const light = (at, y, to, w, d, k, colour) => {
            const panel = new THREE.RectAreaLight(colour, k, w * M, d * M);
            panel.position.set(at[0] * M, lv.elevation * M + y * M, at[1] * M);
            panel.lookAt(panel.position.clone().add(to));
            out.add(panel);
          };
          // each opening to outside shines the sky in: far less grain than waiting for light to find its way through
          wallInfo(room.points).forEach((w, i) => {
            for (const op of room.walls[i].openings) {
              const o = resolveOpening(op, w.len, room.height), u = (o.u0 + o.u1) / 2, T = thicknessAt(links[ri][i], u);
              if (op.style === 'garage' || (op.treatment && evening) || links[ri][i].shared.some(([lo, hi]) => u > lo && u < hi)) continue;
              const s = op.bay ? 1 - T : op.type === 'window' ? Math.min(3.5, T / 2 + 0.5) - T / 2 : -0.5;
              light([w.a[0] + w.d[0] * u + w.n[0] * s, w.a[1] + w.d[1] * u + w.n[1] * s], (o.v0 + o.v1) / 2, new THREE.Vector3(w.n[0], 0, w.n[1]),
                o.u1 - o.u0, o.v1 - o.v0, PHOTO.window[night ? 'evening' : app.lighting], night ? '#8fa8d8' : '#ffffff');
            }
          });
          // a soft fill from the ceiling, so no room is black: more of it in even light
          const xs = room.points.map(p => p[0]), ys = room.points.map(p => p[1]);
          const side = a => Math.min((Math.max(...a) - Math.min(...a)) * 0.5, 300);
          light(interiorPoint(room.points), room.height - 2, new THREE.Vector3(0, -1, 0), side(xs), side(ys), PHOTO.panel * (app.lighting === 'even' ? 1 : night ? 0.03 : 0.06), night ? '#ffd9b0' : '#fff8f0');
        });
      }
      const lamps = [];
      out.updateMatrixWorld(true);
      out.traverse(o => o.isPointLight && lamps.push(o));
      const far = lamps.map(l => [l, l.getWorldPosition(new THREE.Vector3()).distanceTo(camera.position)]).sort((a, b) => a[1] - b[1]).slice(12);
      for (const [l] of far) l.removeFromParent();
      out.background = skyMap(4, (d, o) => o.set(0, 0, 0)); // the garden goes here
      garden = gardenOutside(night);
    } else { // a model on a plain table, lit by the sky all round
      const k = night ? PHOTO.night : PHOTO.sky, paper = new THREE.Color(PAPER);
      out.environment = photoSky(k, night);
      const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 48).rotateX(-Math.PI / 2), standard(PAPER, 'carpet'));
      ground.material.userData.backdrop = true;
      ground.position.y = -0.005;
      out.add(ground);
      // the backdrop is exactly as bright as the lit ground, so you can't see where it ends
      const total = new THREE.Color(0, 0, 0), dir = new THREE.Vector3(), c = new THREE.Color();
      for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) { // directions spread as a flat surface sees them
        const r = Math.sqrt((a + 0.5) / 16), t = ((b + 0.5) / 16) * Math.PI * 2;
        dir.set(r * Math.cos(t), Math.sqrt(1 - r * r), r * Math.sin(t));
        c.set(night ? '#39445f' : '#eef0f0').lerp(new THREE.Color(night ? '#232c44' : '#d2dbe7'), Math.sqrt(dir.y));
        total.add(c.multiplyScalar(k / 256));
      }
      const key = out.children.find(o => o.isDirectionalLight);
      if (key) total.add(c.copy(key.color).multiplyScalar((key.intensity * key.position.clone().sub(key.target.position).normalize().y) / Math.PI));
      total.multiply(paper);
      out.background = skyMap(4, (d, o) => o.copy(total));
    }
    return {
      scene: out, camera: camera.clone(), garden,
      look: {
        sunSize: app.lighting === 'even' ? 0.09 : 0.012, daylight: !night,
        mood: night ? (indoors ? 0.55 : 0.4) : 0.95, // how bright the room comes out
        tint: night ? 0.5 : 0.75, // how much of a colour cast to take out (lamplight should look warm)
      },
    };
  }

  return { refresh: () => (dirty = true), frame, walk: setWalk, thumbnail, snapshot, photoScene, compare, standIn, picture, previews, pause: v => (paused = v) };
}
