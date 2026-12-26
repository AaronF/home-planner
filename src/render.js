// Photo-realistic stills (path traced on the graphics card, sharpening the longer it runs) and the
// 3D export for Blender. Both work from view.photoScene(), a physically based copy of the 3D view.
import * as THREE from 'three';
import { WebGLPathTracer } from 'three-gpu-pathtracer';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createFinish } from './photo-finish.js';

const PASSES = { 1: 80, 2: 160 }; // by quality: then it stops, as more makes no difference you can see

// Changes to the path tracer's own program, so it wastes less effort and its light looks softer:
// - each light is tried in proportion to how much it's likely to matter here (it tried them all equally,
//   even those behind walls, and most of the grain came from that)
// - light from a window is brighter looking up at the sky than down at the ground
// - the sun and lamps have a size, so shadows have soft edges
// - no single bounce can be hugely bright, which showed as white specks
function improve(material, { sunSize, daylight }) {
  const swap = (from, to) => {
    if (!material.fragmentShader.includes(from)) throw new Error(`The photo renderer has changed: no "${from.slice(0, 40)}"`);
    material.fragmentShader = material.fragmentShader.replaceAll(from, to);
  };
  swap('struct LightRecord {', `
    float lightWeight( sampler2D tex, uint i, vec3 p ) {
      Light l = readLightInfo( tex, i );
      float power = l.intensity * dot( l.color, vec3( 0.2126, 0.7152, 0.0722 ) );
      if ( l.type == DIR_LIGHT_TYPE ) return power * 0.5;
      vec3 to = ( l.type == POINT_LIGHT_TYPE ? l.u : l.position ) - p;
      float d2 = dot( to, to );
      if ( l.type == POINT_LIGHT_TYPE ) return power / max( d2, 0.05 );
      float facing = dot( to / sqrt( max( d2, 1e-6 ) ), normalize( cross( l.u, l.v ) ) );
      return facing <= 0.0 ? 0.0 : power * l.area * ( 0.1 + facing ) / max( d2, l.area * 0.3 );
    }
    float lightTotal( sampler2D tex, uint count, vec3 p ) {
      float total = 0.0;
      for ( uint i = 0u; i < count; i ++ ) total += lightWeight( tex, i, p );
      return total;
    }
    // the chance of trying light i, times the number of lights (so 1 = the same as all being equal)
    float lightShare( sampler2D tex, uint count, uint i, vec3 p, float total ) {
      return total <= 0.0 ? 1.0 : mix( lightWeight( tex, i, p ) * float( count ) / total, 1.0, 0.05 );
    }
    vec3 windowLight( vec3 normal, vec3 dir ) {
      if ( abs( normal.y ) > 0.5 ) return vec3( 1.0 );
      return mix( vec3( ${daylight ? '0.5, 0.47, 0.4' : '0.4'} ), vec3( ${daylight ? '1.12, 1.2, 1.32' : '1.2'} ), smoothstep( - 0.1, 0.15, dir.y ) );
    }
    struct LightRecord {`);
  swap('lightRec.emission = light.color * light.intensity;\n				lightRec.direction = rayDirection;', 'lightRec.emission = light.color * light.intensity * windowLight( normal, rayDirection );\n				lightRec.direction = rayDirection;');
  swap('lightRec.emission = light.color * light.intensity;\n		lightRec.dist = dist;', 'lightRec.emission = light.color * light.intensity * windowLight( lightNormal, direction );\n		lightRec.dist = dist;');
  swap('uint l = uint( ruv.x * float( lightCount ) );', `uint l = 0u;
		float total = lightTotal( lights, lightCount, rayOrigin ), share = 1.0, upTo = 0.0;
		for ( uint i = 0u; i < lightCount; i ++ ) {
			l = i;
			share = lightShare( lights, lightCount, i, rayOrigin, total );
			upTo += share / float( lightCount );
			if ( ruv.x < upTo ) break;
		}`);
  swap('result = randomAreaLightSample( light, rayOrigin, ruv.yz );\n\n		}\n', 'result = randomAreaLightSample( light, rayOrigin, ruv.yz );\n\n		}\n		result.pdf *= share;\n');
  swap('vec3 lightRay = light.u - rayOrigin;', `float ballZ = ruv.y * 2.0 - 1.0, ballT = ruv.z * 2.0 * PI;
			vec3 lightRay = light.u + 0.05 * vec3( sqrt( 1.0 - ballZ * ballZ ) * vec2( cos( ballT ), sin( ballT ) ), ballZ ).xzy - rayOrigin;`);
  swap('rec.direction = light.u;', `vec3 sideways = normalize( cross( light.u, abs( light.u.y ) < 0.9 ? vec3( 0, 1, 0 ) : vec3( 1, 0, 0 ) ) );
			float discT = ruv.z * 2.0 * PI;
			rec.direction = normalize( light.u + ${sunSize.toFixed(4)} * sqrt( ruv.y ) * ( cos( discT ) * sideways + sin( discT ) * cross( light.u, sideways ) ) );`);
  swap('float misWeight = misHeuristic( scatterRec.pdf, lightRec.pdf / lightsDenom );', 'float misWeight = misHeuristic( scatterRec.pdf, lightRec.pdf * lightShare( lights.tex, lights.count, i, litFrom, lightTotal( lights.tex, lights.count, litFrom ) ) / lightsDenom );');
  swap('float lightsDenom;\n', 'float lightsDenom;\n				vec3 litFrom = vec3( 0.0 );\n				bool inGlass = false; // looking at the reflection in a window: other windows would show as blank white shapes\n');
  swap('if ( ! state.firstRay && ! state.transmissiveRay ) {', 'if ( ! state.firstRay && ! state.transmissiveRay && ! inGlass ) {');
  swap('ray.origin = hitPoint;\n', 'ray.origin = hitPoint;\n						litFrom = hitPoint;\n						inGlass = ! material.castShadow;\n');
  swap('gl_FragColor.rgb += directLightContribution( - ray.direction, surf, state, hitPoint );', `vec3 direct = material.castShadow ? directLightContribution( - ray.direction, surf, state, hitPoint ) : vec3( 0.0 );
						gl_FragColor.rgb += state.depth > 1u ? min( direct, vec3( 1.5 ) ) : direct;`);
  swap('if ( ! material.castShadow && isShadowRay ) {', 'if ( ! material.castShadow ) {'); // window glass lets light through
  material.needsUpdate = true;
}

export function createPhotoRenderer(view, download) {
  const pane = document.getElementById('photo'), status = document.getElementById('photo-status'), bar = document.getElementById('photo-progress');
  const exposure = document.getElementById('photo-exposure'), quality = document.getElementById('photo-quality');
  const pauseButton = document.getElementById('photo-pause');
  let renderer, tracer, finish, scene, garden, raf, running = false, generation = 0;
  let seen = 0, shown = 0, shownAt = 0, last = 0, burst = 1, spent = 0, waiting = []; // passes done and drawn, when, and how many bits of work to do each frame, and the time taken

  async function open() {
    close();
    const mine = ++generation;
    pane.hidden = false; // the 3D view stays in sight behind it until there's something to see
    view.pause(true); // the live view stops drawing while this has the graphics card
    status.textContent = 'Setting up the photo…';
    bar.value = 0;
    await new Promise(r => setTimeout(r, 30)); // let that show before the work below
    if (mine !== generation) return; // closed meanwhile
    const w = pane.clientWidth, h = pane.clientHeight, q = +quality.value;
    renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }); // so Save image can read it
    renderer.setPixelRatio(2); // the finished picture; the light is worked out coarser than this and drawn up to it
    renderer.setSize(w, h);
    renderer.domElement.style.visibility = 'hidden';
    pane.prepend(renderer.domElement);

    const built = view.photoScene();
    scene = built.scene;
    built.camera.aspect = w / h;
    built.camera.updateProjectionMatrix();
    tracer = new WebGLPathTracer(renderer);
    garden = built.garden;
    improve(tracer._pathTracer.material, built.look);
    Object.assign(tracer, { renderDelay: 0, bounces: 4, filterGlossyFactor: 0.5, renderToCanvas: false, renderScale: q === 2 ? 0.6 : 0.4 });
    tracer.tiles.set(3, 3); // small chunks of work keep the app responsive
    tracer.setScene(scene, built.camera); // a house is small enough to prepare in one go
    const size = k => [Math.floor(renderer.domElement.width * k), Math.floor(renderer.domElement.height * k)];
    finish = createFinish(renderer, scene, built.camera, size(tracer.renderScale), size(1), built.look, garden?.scene);
    renderer.setRenderTarget(null);
    seen = shown = shownAt = 0;
    burst = 1;
    waiting = [];
    spent = 0;
    setRunning(true);
    loop();
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!running) return;
    // never more than two batches of work waiting on the graphics card, or the whole computer turns sluggish
    const gl = renderer.getContext(), now = performance.now(), all = PASSES[quality.value];
    while (waiting.length && gl.clientWaitSync(waiting[0], 0, 0) !== gl.TIMEOUT_EXPIRED) {
      gl.deleteSync(waiting.shift());
      const took = now - last; // since the batch before finished
      last = now;
      spent += took;
      burst = took > 90 ? Math.max(1, burst - 1) : took < 50 ? Math.min(18, burst + 1) : burst;
    }
    if (waiting.length > 1) return;
    if (!waiting.length) last = now;
    for (let k = 0; k < burst && seen < all; k++) {
      tracer.renderSample();
      const n = Math.floor(tracer.samples + 1e-6);
      if (n > seen) finish.remember(tracer.target.texture, (seen = n));
    }
    if (seen > shown && (seen >= all || (seen >= shown * 1.4 && now - shownAt > 500))) { // drawing it takes a while too, so only when it'll look different
      finish.develop(tracer.target.texture, seen, +exposure.value);
      renderer.domElement.style.visibility = '';
      shown = seen;
      shownAt = now;
    }
    waiting.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
    gl.flush();
    if (seen >= all) setRunning(false);
    bar.value = seen / all;
    const left = seen > 3 ? Math.ceil(((spent / seen) * (all - seen)) / 5000) * 5 : 0;
    status.textContent = seen >= all ? 'Finished' : !seen ? 'Setting up the photo…' : `Sharpening${left ? `, about ${left} seconds left` : '…'}`;
  }

  function setRunning(on) {
    const done = seen >= PASSES[quality.value];
    if (on) waiting = []; // time spent paused doesn't count
    running = on;
    pauseButton.textContent = on || done ? 'Pause' : 'Continue';
    pauseButton.disabled = done;
    if (!on && !done) status.textContent = 'Paused';
  }

  function close() {
    generation++;
    cancelAnimationFrame(raf);
    finish?.dispose();
    garden?.dispose();
    tracer?.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss(); // hands its graphics memory straight back
    renderer?.domElement.remove();
    scene?.traverse(o => {
      if (o.geometry?.userData.photoOnly) o.geometry.dispose();
      if (o.material && o.material.userData.surface && !o.userData.keep) o.material.dispose();
    });
    scene?.environment?.dispose();
    tracer = renderer = scene = finish = garden = null;
    running = false;
    pane.hidden = true;
    view.pause(false);
  }

  exposure.oninput = () => shown && finish?.present(+exposure.value);
  quality.onchange = () => renderer && open(); // a different size means starting again
  pauseButton.onclick = () => finish && setRunning(!running);
  document.getElementById('photo-close').onclick = close;
  document.getElementById('photo-save').onclick = () => renderer?.domElement.toBlob(b => download('Home Planner render.png', URL.createObjectURL(b)));
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || pane.hidden) return;
    close();
    e.stopImmediatePropagation(); // just the photo: not the walk or comparison behind it too
  });

  return { open, close, isOpen: () => !pane.hidden };
}

// The 3D view (every wall, lights included) as a .glb file, which Blender and most 3D apps open.
export async function exportGlb(view) {
  const { scene } = view.photoScene({ forExport: true });
  const data = await new GLTFExporter().parseAsync(scene, { binary: true });
  return new Blob([data], { type: 'model/gltf-binary' });
}
