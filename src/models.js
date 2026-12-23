// Your own 3D model files (.glb, or .gltf with everything embedded), kept in the browser's
// IndexedDB because they're too big for localStorage. Plans refer to them by id.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// (The same database keeps projects that are on this Mac: see projects.js.)
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open('home-planner', 2);
  req.onupgradeneeded = () => {
    for (const name of ['models', 'projects']) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name);
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function run(mode, fn, store = 'models') {
  const t = (await db).transaction(store, mode), req = fn(t.objectStore(store));
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error);
  });
}
export const projectStore = {
  get: key => run('readonly', s => s.get(key), 'projects'),
  put: (key, value) => run('readwrite', s => s.put(value, key), 'projects'),
  delete: key => run('readwrite', s => s.delete(key), 'projects'),
};
// When plans are kept in a folder (Mac app), models are written there too (models/<id>, plus
// models/<id>.json for the name), and ones that only exist there are fetched and kept here.
// ponytail: models are never deleted, even when no plan uses them; add a clean-up if storage fills.
const folderApp = window.homePlannerApp;
const usingFolder = () => !!folderApp?.folderInfo().folder;
export async function putModel(id, rec) { // rec: { name, data: ArrayBuffer }
  await run('readwrite', s => s.put(rec, id));
  if (usingFolder()) await copyModelToFolder(id, rec);
}
export async function copyModelToFolder(id, rec) {
  if (!(await folderApp.writeBin(`models/${id}`, rec.data)) || !folderApp.write(`models/${id}.json`, JSON.stringify({ name: rec.name }))) {
    throw new Error(`couldn't write ${rec.name} to the folder`);
  }
}
export async function getModel(id) {
  let rec = await run('readonly', s => s.get(id));
  if (!rec && usingFolder()) {
    const data = await folderApp.readBin(`models/${id}`);
    if (data) {
      let name = 'model';
      try { name = JSON.parse(folderApp.read(`models/${id}.json`)).name; } catch {}
      rec = { name, data };
      await run('readwrite', s => s.put(rec, id));
    }
  }
  return rec;
}
export const modelIds = () => run('readonly', s => s.getAllKeys());

const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(import.meta.env.BASE_URL + 'draco/'));
const loading = new Map(), ready = new Map();

// Parsed model plus its bounding box, or null if it's missing. Resolves once per id.
export function loadModel(id) {
  if (!loading.has(id)) {
    loading.set(id, getModel(id)
      .then(rec => rec && loader.parseAsync(rec.data, ''))
      .then(gltf => {
        const model = gltf ? { scene: gltf.scene, box: new THREE.Box3().setFromObject(gltf.scene) } : null;
        ready.set(id, model);
        return model;
      })
      .catch(() => (ready.set(id, null), null)));
  }
  return loading.get(id);
}
// Synchronous peek: the model if loaded, null if missing, undefined while still loading.
export const modelIfReady = id => ready.get(id);

// Size in cm. glTF is in metres; something enormous was probably made in centimetres.
export function modelSize(model) {
  const s = model.box.getSize(new THREE.Vector3()).multiplyScalar(100);
  return Math.max(s.x, s.y, s.z) > 3000 ? s.divideScalar(100) : s;
}

// For saved files: models as data URLs, and back.
export const toDataUrl = data => new Promise(resolve => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.readAsDataURL(new Blob([data]));
});
export const fromDataUrl = url => fetch(url).then(r => r.arrayBuffer());
