/* NOVA — interactive viewer for NOVA.glb (built in Blender from a MakeHuman CC0 base, rigged, with facial morphs).
   Hair, skirt, chains, ID tag and necklace are simulated live (Verlet). Everything physical is expressed in the
   model's rest pose and carried along by each bone's "delta" transform (current world × rest-world inverse). */
/* NOVA AI · Web AR — Three.js r187. Studio mode (neon rooftop) and AR camera mode (phone camera behind a transparent canvas),
   optional WebXR immersive AR on Android Chrome, COCO-SSD object commentary with speech, and four mood modes. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import GUI from 'lil-gui';
import {ARButton} from 'three/addons/webxr/ARButton.js';
import {NovaBrain} from './src/ai/novaBrain.js?v=24.1';
import {MoodEngine, AUTO_MOODS} from './src/ai/moodEngine.js?v=24.1';
import {NovaVoice} from './src/audio/novaVoice.js?v=24.1';
import {LLM, PROVIDERS} from './src/ai/llmProviders.js?v=24.1';
import {Utility, fmtClock, fmtSpoken} from './src/ai/utility.js?v=24.1';
import {makeLegIK, blankLayer, mixLayers, idleLayer, jumpLayer, twirlLayer, hipRhythmLayer, closeSwayLayer, playfulLayer, smooth as sm01, easeInOutCubic} from './src/animation/biomech.js?v=24.1';
{
const T = {...THREE, GLTFLoader, OrbitControls, DecalGeometry, Reflector, EffectComposer, RenderPass, UnrealBloomPass, OutputPass};
const $ = id => document.getElementById(id);
const C = hex => new T.Color(hex);   // r152+: hex is converted to the linear working space automatically
const PI = Math.PI;   // r155+ physical light units: legacy intensities x pi
const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const setLoad = s => { $('load').textContent = s; };
const _v = V3(), _w = V3(), _m = new T.Matrix4(), _q = new T.Quaternion(), _q2 = new T.Quaternion();

/* =================================================================== renderer, scene, camera */
const stage = $('stage');
const renderer = new T.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
renderer.xr.enabled = true; renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); notice('Graphics paused', 'Your device paused the 3D graphics (this happens when memory runs low). NOVA will come back on her own — or reload now.', [{label: 'Reload', act: () => location.reload()}], {kind: 'gl', dismiss: 'Wait'}); }, false);
renderer.domElement.addEventListener('webglcontextrestored', () => { hideNotice('gl'); }, false);
stage.appendChild(renderer.domElement);
const GL2 = true;
const scene = new T.Scene();
const BG = C('#0a0620'); scene.background = BG; scene.fog = new T.Fog(BG, 7, 24);
const camera = new T.PerspectiveCamera(36, 1, 0.02, 90);
const HOME = {pos: V3(0, 1.3, 3.35), target: V3(0, 1.0, 0)};
camera.position.copy(HOME.pos);
const controls = new T.OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME.target); controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.rotateSpeed = 0.75; controls.minDistance = 0.28; controls.maxDistance = 7; controls.maxPolarAngle = Math.PI * 0.6;
controls.touches = {ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN};
controls.update();

function makeEnv() {
  const s = new T.Scene();
  s.add(new T.Mesh(new T.BoxGeometry(24, 12, 24), new T.MeshBasicMaterial({color: C('#0d0824'), side: T.BackSide})));
  const panel = (w, h, x, y, z, col, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: C(col).multiplyScalar(k), side: T.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m); };
  panel(3, 7, -6, 3, -5, '#ff3fb0', 1.6); panel(2.5, 6, 6, 3, -4.5, '#3fd8ff', 1.2); panel(9, 5, 1, 6, 6, '#fff0f6', 0.9); panel(4, 3, -6, 2, 5, '#b46cff', 0.9); panel(30, 2, 0, -1.5, 0, '#1b0f3d', 1);
  const pm = new T.PMREMGenerator(renderer); const tex = pm.fromScene(s, 0.03).texture; pm.dispose(); return tex;
}
scene.environment = makeEnv();
scene.add(new T.HemisphereLight(C('#b49aff'), C('#140a2c'), 0.35 * PI));
const key = new T.DirectionalLight(C('#fff1ea'), 1.25 * PI);
key.position.set(1.1, 3.2, 2.8); key.target.position.set(0, 1.0, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, {left: -1.1, right: 1.1, top: 1.25, bottom: -1.0, near: 0.5, far: 9}); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.02; key.shadow.radius = 3;
scene.add(key, key.target);
const rimP = new T.SpotLight(C('#ff3fb0'), 2.2 * PI, 9, 0.75, 0.85, 1.2); rimP.position.set(-1.9, 2.3, -1.7); rimP.target.position.set(0, 1.1, 0); scene.add(rimP, rimP.target);
const rimC = new T.SpotLight(C('#3fd8ff'), 1.6 * PI, 9, 0.75, 0.85, 1.2); rimC.position.set(2.0, 1.9, -1.5); rimC.target.position.set(0, 1.0, 0); scene.add(rimC, rimC.target);
const fill = new T.PointLight(C('#ffc6dc'), 0.35 * PI, 6, 1.5); fill.position.set(-1.4, 0.8, 1.9); scene.add(fill);
const faceLight = new T.PointLight(C('#fff4f8'), 0.015 * PI, 3, 2); faceLight.position.set(0.1, 1.7, 1.1); scene.add(faceLight);

/* =================================================================== shader enhancements */
const UNI = {thighJL: {value: new THREE.Vector3()}, thighJR: {value: new THREE.Vector3()}, time: {value: 0}, keyDir: {value: V3()}, rimDir: {value: V3()}, rimCol: {value: C('#ff4fb8')}, keyCol: {value: C('#ffeef6')}};
function enhance(mat, o = {}) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.rimColor = {value: o.rimColor || C('#ff5ab8')}; sh.uniforms.rimStr = {value: o.rim ?? 0.4};
    sh.uniforms.keyDir = UNI.keyDir; sh.uniforms.rimDir = UNI.rimDir; sh.uniforms.rimCol = UNI.rimCol; sh.uniforms.keyCol = UNI.keyCol;
    let vs = sh.vertexShader, fs = sh.fragmentShader;
    if (o.net) {
      vs = vs.replace('#include <common>', '#include <common>\nattribute vec2 netuv; varying vec2 vNet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNet = netuv;');
      fs = fs.replace('#include <common>', '#include <common>\nvarying vec2 vNet;');
    }
    if (o.net) {
      sh.uniforms.thighJL = UNI.thighJL; sh.uniforms.thighJR = UNI.thighJR;
      vs = vs.replace('#include <common>', '#include <common>\nuniform vec3 thighJL; uniform vec3 thighJR;')
             .replace('vNet = netuv;', 'vNet = netuv;\n if (netuv.x < 40.0) { float hy = netuv.y; float w = smoothstep(-0.36, -0.2, hy) * (1.0 - smoothstep(-0.03, 0.05, hy)); transformed += (position.x > 0.0 ? thighJL : thighJR) * w; }');
    }
    if (o.hair) {
      vs = vs.replace('#include <common>', '#include <common>\nattribute vec3 tang; varying vec3 vTan;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTan = normalize((viewMatrix * vec4(tang, 0.0)).xyz);');
      fs = fs.replace('#include <common>', '#include <common>\nvarying vec3 vTan;');
    }
    fs = fs.replace('#include <common>', '#include <common>\nuniform vec3 rimColor; uniform float rimStr; uniform vec3 keyDir; uniform vec3 rimDir; uniform vec3 rimCol; uniform vec3 keyCol;')
           .replace('void main() {', 'void main() {\n float netLine = 0.0;');
    if (o.net) fs = fs.replace('#include <map_fragment>', `#include <map_fragment>
      #ifndef NO_NET
      if (vNet.x < 40.0) {
        vec2 g = vec2(vNet.x + vNet.y, vNet.x - vNet.y) / 0.0135;
        vec2 aa = fwidth(g) * 0.9 + 1e-4; vec2 f = abs(fract(g) - 0.5);
        vec2 l = smoothstep(vec2(0.43) - aa, vec2(0.43) + aa, f);
        float line = max(l.x, l.y); line = mix(line, 0.26, smoothstep(0.12, 0.4, max(aa.x, aa.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.95, 0.87, 0.9), vec3(0.03, 0.02, 0.035), line);
        netLine = line;
      }
      #endif`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.75, netLine);');
    fs = fs.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 Vd = normalize(vViewPosition);
        float fr = pow(1.0 - saturate(dot(normal, Vd)), 3.0);
        totalEmissiveRadiance += rimColor * fr * rimStr * (1.0 - netLine * 0.6);
        ${o.sss ? `float nl = dot(normal, keyDir);
        float wrap = saturate((nl + 0.45) / 1.45) - saturate(nl);
        totalEmissiveRadiance += diffuseColor.rgb * keyCol * vec3(1.0, 0.34, 0.24) * wrap * ${o.sss.toFixed(2)} * (1.0 - netLine);
        float back = pow(saturate(dot(Vd, -rimDir)), 4.0) * 0.0 + pow(1.0 - saturate(dot(normal, Vd)), 2.0) * saturate(dot(-normal, rimDir) * 0.5 + 0.5);
        totalEmissiveRadiance += rimCol * diffuseColor.rgb * back * 0.35;` : ''} }`);
    if (o.hair) fs = fs.replace('#include <opaque_fragment>', `
      { vec3 Tn = normalize(vTan); vec3 Vd = normalize(vViewPosition);
        vec3 H1 = normalize(keyDir + Vd); float t1 = dot(Tn, H1); float s1 = sqrt(max(0.0, 1.0 - t1 * t1));
        vec3 T2 = normalize(Tn + normal * 0.25); float t2 = dot(T2, H1); float s2 = sqrt(max(0.0, 1.0 - t2 * t2));
        vec3 H3 = normalize(rimDir + Vd); float t3 = dot(Tn, H3); float s3 = sqrt(max(0.0, 1.0 - t3 * t3));
        float lit = smoothstep(-0.3, 0.5, dot(normal, keyDir));
        outgoingLight += (vec3(0.82, 0.9, 1.0) * pow(s1, 180.0) * 0.12 + vec3(0.3, 0.34, 0.45) * pow(s2, 40.0) * 0.04) * lit + mix(rimCol, vec3(0.6, 0.7, 1.0), 0.5) * pow(s3, 60.0) * 0.10; }
      #include <opaque_fragment>`);
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => JSON.stringify(Object.keys(o).sort()) + (o.sss || '') + (o.rim || '');
  return mat;
}
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const canvasTex = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* =================================================================== physics settings (live-tunable) */
const PHYS = {
  hair: {stiff: 1, damp: 0.035, intensity: 1},
  cloth: {stiff: 1, damp: 0.025, intensity: 1},
  acc: {stiff: 1, damp: 0.03, intensity: 1},
  body: {stiff: 1, damp: 0.5, intensity: 1},
  gravity: 1, sensitivity: 1,
  chest: 1, hips: 1,          // Settings sliders: 0..1 scales the existing caps down, never above them
};
/* =================================================================== friendly recovery card */
function notice(title, body, actions = [], opts = {}) {
  const el = $('notice'); if (!el) return;
  el.querySelector('.ntitle').textContent = title; el.querySelector('.nbody').textContent = body;
  const row = el.querySelector('.nacts'); row.textContent = '';
  for (const a of [...actions, {label: opts.dismiss || 'Close', act: null}]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tool' + (a.act ? ' primary' : ''); b.textContent = a.label;
    b.addEventListener('click', () => { hideNotice(); if (a.act) a.act(); }); row.appendChild(b);
  }
  el.hidden = false; el.dataset.kind = opts.kind || ''; const first = row.querySelector('button'); if (first) { requestAnimationFrame(() => first.focus()); setTimeout(() => { if (!el.hidden && !el.contains(document.activeElement)) first.focus(); }, 250); }
}
function hideNotice(kind) { const el = $('notice'); if (el && (!kind || el.dataset.kind === kind)) el.hidden = true; }
function mediaProblem(e, what, retry) {   // camera / microphone permission and hardware problems, in plain words
  const name = e && (e.name || e.error) || '';
  if (name === 'NotAllowedError' || name === 'not-allowed' || name === 'SecurityError' || name === 'service-not-allowed')
    notice(`${what === 'camera' ? 'Camera' : 'Microphone'} is blocked`, `To let NOVA ${what === 'camera' ? 'see' : 'hear'} you, open the site settings — the icon at the left of the address bar — set ${what === 'camera' ? 'Camera' : 'Microphone'} to Allow, then press Try again.`, retry ? [{label: 'Try again', act: retry}] : [], {kind: what});
  else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'audio-capture')
    notice(`No ${what} found`, `I couldn’t find a ${what} on this device. Plug one in or check that no other app is using it, then try again.`, retry ? [{label: 'Try again', act: retry}] : [], {kind: what});
  else if (name === 'NotReadableError')
    notice(`${what === 'camera' ? 'Camera' : 'Microphone'} is busy`, `Another app is using your ${what}. Close it (video calls are the usual cause), then try again.`, retry ? [{label: 'Try again', act: retry}] : [], {kind: what});
  else if (name !== 'aborted' && name !== 'no-speech') bubble(`My ${what} isn’t working right now.`);
}
/* =================================================================== load */
const bar = p => { const pc = Math.round(p * 100); setLoad('Loading NOVA… ' + pc + '%'); const f = $('loadfill'), b = $('loadbar'); if (f) f.style.width = pc + '%'; if (b) b.setAttribute('aria-valuenow', pc); };
const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
(async () => {
let gltf, HAIRD, SKIRTD;
const KNOW = await fetch('./src/data/novaKnowledge.json?v=24.1').then(r => r.json()).catch(() => null);
const BRAIN = KNOW ? new NovaBrain(KNOW) : null;
const MOODENG = KNOW ? new MoodEngine(KNOW.emotion) : null;
try {
  [gltf, HAIRD, SKIRTD] = await Promise.all([
    (async () => {
      const res = await fetch('./assets/nova.glb'); if (!res.ok) throw new Error('model');
      const total = +res.headers.get('Content-Length') || 42.3e6, rd = res.body.getReader(), parts = []; let got = 0;
      for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); got += value.length; bar(Math.min(0.99, got / total)); }
      const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
      return new Promise((res2, rej) => new T.GLTFLoader().parse(all.buffer, './assets/', res2, rej));
    })(),
    getJSON('./assets/hair.json'), getJSON('./assets/skirt.json')]);
} catch (e) { setLoad('Could not load NOVA — check your connection.'); console.error(e);
  notice('NOVA couldn’t load', 'The 3D model didn’t download. Check your internet connection, then try again.', [{label: 'Try again', act: () => location.reload()}]); return; }
setLoad('Bringing NOVA to life…'); { const b = $('loadbar'); if (b) b.classList.add('done'); }
await new Promise(r => setTimeout(r, 30));
const root = gltf.scene; scene.add(root);
root.updateMatrixWorld(true);
const NODE = {}; root.traverse(o => { if (o.name) NODE[o.name] = o; });
const bone = n => NODE[n.replace(/\./g, '')];
// rest pose bookkeeping: every bone's rest world matrix, its inverse and rest world quaternion
const REST = new Map();
root.traverse(o => { if (o.isBone) REST.set(o, {mw: o.matrixWorld.clone(), inv: o.matrixWorld.clone().invert(), q: o.getWorldQuaternion(new T.Quaternion()), lq: o.quaternion.clone(), lp: o.position.clone(), p: o.getWorldPosition(new T.Vector3())}); });
const DELTA = new Map();
function delta(b) { let d = DELTA.get(b); if (!d) { d = new T.Matrix4(); DELTA.set(b, d); } return d; }
function updateDeltas() { for (const [b, r] of REST) delta(b).multiplyMatrices(b.matrixWorld, r.inv); }

/* ---------- materials */
const meshes = {}; root.traverse(o => { if (o.isMesh) { meshes[o.name] = o; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
function upgrade(mesh, extra = {}, o = {}) {
  const old = mesh.material;
  const m = new T.MeshPhysicalMaterial({map: old.map, normalMap: old.normalMap, roughnessMap: old.roughnessMap, metalnessMap: old.metalnessMap, color: old.color, roughness: old.roughness, metalness: old.metalness,
    emissive: old.emissive, emissiveMap: old.emissiveMap, emissiveIntensity: old.emissiveIntensity, alphaTest: old.alphaTest, transparent: old.transparent, side: old.side, ...extra});
  if (old.normalMap) m.normalScale.copy(old.normalScale);
  m.skinning = !!mesh.isSkinnedMesh; m.morphTargets = !!mesh.morphTargetInfluences;
  mesh.material = enhance(m, o); return m;
}
{ const g = meshes.NOVA_Body.geometry, u = g.getAttribute('uv1') || g.getAttribute('uv2'); if (u) g.setAttribute('netuv', u); }
const skinMat = upgrade(meshes.NOVA_Body, {clearcoat: 0.03, clearcoatRoughness: 0.5, envMapIntensity: 0.55, specularIntensity: 0.6}, {net: true, sss: 0.45, rim: 0.08});
skinMat.normalScale.set(0.7, 0.7);
if (meshes.Sleeves) upgrade(meshes.Sleeves, {envMapIntensity: 0.6}, {rim: 0.25});
const LATEX = {color: C('#060508'), roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.75, specularIntensity: 0.25};
for (const n of ['Top_CropTurtleneck', 'Skirt']) if (meshes[n]) upgrade(meshes[n], {...LATEX, side: T.FrontSide}, {rim: 0.16});
root.traverse(o => { if (!o.isMesh || !o.material) return; const n = o.material.name;
  if (n === 'Qipao_Satin' || n === 'Gown_Velvet') upgrade(o, {roughness: n === 'Gown_Velvet' ? 0.38 : 0.3, sheen: 0.5, sheenColor: C(n === 'Gown_Velvet' ? '#7a2a4a' : '#3a3240'), sheenRoughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.3, envMapIntensity: 0.6, side: T.DoubleSide}, {rim: 0.12});
  if (n === 'Qipao_Trim' || n === 'Qipao_Knot') upgrade(o, {roughness: 0.35, clearcoat: 0.4, envMapIntensity: 0.6}, {rim: 0.06}); });
/* summer outfits: procedural fabric maps (canvas, tiling) */
function fabricTex(kind) {
  const N = 256, c = mkCanvas(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const nrm = mkCanvas(N, N), gn = nrm.getContext('2d'), imn = gn.createImageData(N, N), dn = imn.data;
  const h = new Float32Array(N * N), rnd = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    if (kind === 'denim') { const t = ((x + y) % 8) / 8; v = 0.5 + 0.5 * Math.sin(t * Math.PI * 2) * (((y >> 1) & 1) ? 1 : 0.6) + (rnd(x, y) - 0.5) * 0.35; }
    else if (kind === 'rib') { v = 0.5 + 0.5 * Math.sin(x / N * Math.PI * 2 * 32) + (rnd(x, y) - 0.5) * 0.08; }
    else { v = 0.5 + 0.25 * (Math.sin(x / N * Math.PI * 2 * 64) + Math.sin(y / N * Math.PI * 2 * 64)) + (rnd(x, y) - 0.5) * 0.1; }
    h[y * N + x] = v;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, v = h[i], k = i * 4;
    const dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const s = kind === 'denim' ? 1.6 : kind === 'rib' ? 1.2 : 0.6, nx = -dx * s, ny = -dy * s, nz = 1, l = Math.hypot(nx, ny, nz);
    dn[k] = (nx / l * 0.5 + 0.5) * 255; dn[k + 1] = (ny / l * 0.5 + 0.5) * 255; dn[k + 2] = (nz / l * 0.5 + 0.5) * 255; dn[k + 3] = 255;
    if (kind === 'denim') { const w = rnd(x * 3, y * 7) > 0.82 ? 0.25 : 0; const b = 0.78 + 0.22 * v + w; d[k] = 255 * Math.min(1, b * 0.62); d[k + 1] = 255 * Math.min(1, b * 0.74); d[k + 2] = 255 * Math.min(1, b * 0.95); }
    else { const b = 0.9 + 0.1 * v; d[k] = d[k + 1] = d[k + 2] = 255 * b; }
    d[k + 3] = 255;
  }
  g.putImageData(img, 0, 0); gn.putImageData(imn, 0, 0);
  const map = new T.CanvasTexture(c), nmap = new T.CanvasTexture(nrm);
  for (const t of [map, nmap]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(kind === 'denim' ? 14 : kind === 'rib' ? 10 : 24, kind === 'denim' ? 14 : kind === 'rib' ? 10 : 24); t.anisotropy = 8; }
  map.colorSpace = T.SRGBColorSpace; return {map, nmap};
}
{
  root.traverse(o => { if (!o.isMesh || !o.material) return; const n = o.material.name;
    if (n === 'Leopard_Mesh' || n === 'Leopard_Trim') upgrade(o, {roughness: n === 'Leopard_Mesh' ? 0.42 : 0.55, sheen: 0.4, sheenColor: C('#c9965a'), sheenRoughness: 0.5, envMapIntensity: 0.45, side: T.DoubleSide}, {rim: 0.08});
    if (n === 'Swim_Black') upgrade(o, {roughness: 0.5, sheen: 0.3, sheenColor: C('#3a3340'), envMapIntensity: 0.5}, {rim: 0.12});
    if (n === 'Chain_Gold') upgrade(o, {color: C('#ffbe5c'), metalness: 1, roughness: 0.18, envMapIntensity: 1.6}, {rim: 0.1});
    if (n === 'Cotton_White') upgrade(o, {roughness: 0.76, sheen: 0.25, sheenColor: C('#ffffff'), sheenRoughness: 0.8, envMapIntensity: 0.28, specularIntensity: 0.35, side: T.DoubleSide}, {rim: 0.04});
    if (n === 'Denim_Light') upgrade(o, {roughness: 0.82, envMapIntensity: 0.3, specularIntensity: 0.4, side: T.DoubleSide}, {rim: 0.05});
    if (n === 'Denim_Thread' || n === 'Denim_Fray') upgrade(o, {roughness: 0.75, envMapIntensity: 0.3}, {rim: 0.02});
    if (n === 'Summer_Metal') upgrade(o, {metalness: 1, roughness: 0.22, envMapIntensity: 1.4}, {rim: 0.1});
  });
}
if (meshes.Brief) upgrade(meshes.Brief, {color: C('#0a090c'), roughness: 0.45, sheen: 0.3, sheenColor: C('#2a2630')}, {rim: 0.05});
if (meshes.NOVA_Print) { meshes.NOVA_Print.material.emissiveIntensity = 2.2; meshes.NOVA_Print.castShadow = false; }
for (const n of ['Belt', 'Sleeve_Straps', 'Thigh_Straps', 'Holster']) if (meshes[n]) upgrade(meshes[n], {clearcoat: 0.6, clearcoatRoughness: 0.3, envMapIntensity: 1.1}, {rim: 0.22});
for (const n of ['Boots', 'Boot_Upper_L', 'Boot_Upper_R']) if (meshes[n]) upgrade(meshes[n], {roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, envMapIntensity: 1.0}, {rim: 0.2});
for (const n of ['Boot_ToeCap_L', 'Boot_ToeCap_R']) if (meshes[n]) upgrade(meshes[n], {roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.4}, {rim: 0.2});
for (const n of ['Boot_Sole_L', 'Boot_Sole_R']) if (meshes[n]) upgrade(meshes[n], {roughness: 0.85, envMapIntensity: 0.4}, {rim: 0.08});
for (const n of ['Boot_Laces_L', 'Boot_Laces_R']) if (meshes[n]) upgrade(meshes[n], {roughness: 0.8, envMapIntensity: 0.3}, {rim: 0.1});
if (meshes.Eyes) upgrade(meshes.Eyes, {roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.06, ior: 1.376, emissive: new T.Color(1, 1, 1), emissiveMap: meshes.Eyes.material.map, emissiveIntensity: 0.12}, {rim: 0.1});
if (meshes.Cornea) { meshes.Cornea.material = new T.MeshPhysicalMaterial({color: 0xffffff, roughness: 0.015, metalness: 0, ior: 1.376, specularIntensity: 1, transparent: true, opacity: 0.12, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.2, depthWrite: false}); meshes.Cornea.castShadow = false; meshes.Cornea.renderOrder = 2; }
if (meshes.Eyelashes) { const m = meshes.Eyelashes.material; m.alphaTest = 0.4; m.transparent = false; m.side = T.DoubleSide; meshes.Eyelashes.castShadow = false; }
for (const n of ['Teeth_Upper', 'Teeth_Lower']) if (meshes[n]) { upgrade(meshes[n], {color: C('#e8dfcc'), roughness: 0.34, clearcoat: 0.15, clearcoatRoughness: 0.25, envMapIntensity: 0.25, specularIntensity: 0.4}, {rim: 0}); meshes[n].castShadow = false; }
for (const n of ['Gums_Upper', 'Gums_Lower', 'Tongue']) if (meshes[n]) { upgrade(meshes[n], {roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2}, {rim: 0.05, sss: 0.4}); meshes[n].castShadow = false; }
for (const n of ['Boot_Welt_L', 'Boot_Welt_R']) if (meshes[n]) meshes[n].material = new T.MeshBasicMaterial({color: C('#ff4fc0').multiplyScalar(2), toneMapped: false});
// hair, skirt, waist chains and the ID tag all come from nova.glb (one source of truth); their bones are driven by spring chains below
const metalMat = () => new T.MeshPhysicalMaterial({color: C('#ece8f6'), metalness: 1, roughness: 0.18, envMapIntensity: 1.5});
/* ---- hair: neutral-gray strand cards tinted live, visible side part on the scalp cap ---- */
const HAIR_PRESETS = {jet: ['Jet black', '#0d0b10'], midnight: ['Midnight blue-black', '#101a33'], wine: ['Crimson wine', '#5c0f1f'], platinum: ['Platinum ash', '#c9c6c2'], violet: ['Electric violet', '#4b1d8f'], chestnut: ['Chestnut brown', '#3b2216']};
const HAIR = {preset: 'jet', color: C(HAIR_PRESETS.jet[1]), mats: []};
const HAIR_TL = new T.TextureLoader();
function hairTex(f, srgb) { const t = HAIR_TL.load('./assets/' + f); t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; return t; }
if (meshes.Hair_Strands) {
  const hm = meshes.Hair_Strands;
  const mat = new T.MeshPhysicalMaterial({map: hairTex('hair_card_albedo.png', true), normalMap: hairTex('hair_card_normal.png'), normalScale: new T.Vector2(0.6, 0.6),
    aoMap: hairTex('hair_card_data.png'), aoMapIntensity: 0.85,
    alphaTest: 0.42, side: T.DoubleSide, roughness: 0.46, metalness: 0, specularIntensity: 0.32, sheen: 0.45, sheenRoughness: 0.4, envMapIntensity: 0.3});
  enhance(mat, {rim: 0.05, rimColor: C('#bcd0ff')});
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { base(sh, r);
    // per-strand ID (data map G) varies brightness slightly so tinted hair keeps natural strand-to-strand variation
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_AOMAP\n diffuseColor.rgb *= 0.86 + 0.28 * texture2D(aoMap, vAoMapUv).g;\n#endif'); };
  mat.customProgramCacheKey = () => 'hair-cards-v2';
  if ('alphaToCoverage' in mat) mat.alphaToCoverage = true;
  hm.material = mat; HAIR.mats.push(mat);
  hm.customDepthMaterial = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking, map: mat.map, alphaTest: 0.42});
}
if (meshes.Hair_Cap) {
  const cm = new T.MeshStandardMaterial({color: HAIR.color.clone(), roughness: 0.72, metalness: 0, envMapIntensity: 0.08});
  enhance(cm, {rim: 0.04, rimColor: C('#9fb8ff')});
  const base = cm.onBeforeCompile;
  cm.onBeforeCompile = (sh, r) => { base(sh, r);
    sh.uniforms.scalpCol = {value: C('#8c5f45')};
    const hasDens = !!meshes.Hair_Cap.geometry.getAttribute('color_1');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCap; varying float vDens;' + (hasDens ? '\nattribute vec4 color_1;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCap = position; vDens = ' + (hasDens ? 'color_1.r' : '1.0') + ';');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCap; varying float vDens; uniform vec3 scalpCol;
      float hh(float n) { return fract(sin(n) * 43758.5453); }
      float vn(float x) { float i = floor(x), f = fract(x); return mix(hh(i), hh(i + 1.0), f * f * (3.0 - 2.0 * f)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        // off-centre side part running from the front hairline back toward the crown (her left side)
        float px = 0.026 + 0.006 * smoothstep(0.09, -0.04, vCap.z);
        float top = smoothstep(1.665, 1.70, vCap.y) * smoothstep(-0.06, -0.02, vCap.z) * (1.0 - smoothstep(0.085, 0.10, vCap.z));
        float d = abs(vCap.x - px);
        float wig = (vn(vCap.z * 900.0) - 0.5) * 0.0016;
        float part = top * (1.0 - smoothstep(0.0012, 0.0042, d + wig));
        // combed root streaks flowing away from the part
        float side = sign(vCap.x - px);
        float streak = vn(vCap.z * 1400.0 + (vCap.y - 1.6) * 300.0 * side) * 0.6 + vn(vCap.z * 3100.0) * 0.4;
        diffuseColor.rgb *= 0.78 + 0.42 * streak;
        diffuseColor.rgb = mix(diffuseColor.rgb, scalpCol * (0.8 + 0.25 * streak), part * 0.9);
        // hairline: skin-toned scalp shows between sparse roots, hair density builds over ~1 cm (no grey cap edge)
        float roots = smoothstep(0.15, 0.95, vDens * (0.55 + 0.9 * streak));
        diffuseColor.rgb = mix(scalpCol * (0.88 + 0.18 * streak), diffuseColor.rgb, roots);
      }`); };
  cm.customProgramCacheKey = () => 'hair-cap-part-v2';
  meshes.Hair_Cap.material = cm; HAIR.mats.push(cm);
}
function setHairColor(c, preset) {
  const col = C(c); HAIR.color.copy(col); HAIR.preset = preset || 'custom';
  const hsl = {}; col.getHSL(hsl);
  const sheen = col.clone().offsetHSL(0, -0.1, 0.25 + (1 - hsl.l) * 0.12);
  for (const m of HAIR.mats) {
    m.color.copy(col);
    if (m.sheenColor) { m.sheenColor.copy(sheen); m.specularColor.copy(col.clone().lerp(C('#ffffff'), 0.6)); m.roughness = hsl.l > 0.5 ? 0.5 : 0.46; }
  }
  document.querySelectorAll('button[data-hair]').forEach(b => { const on = b.dataset.hair === HAIR.preset; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  document.querySelectorAll('input.haircustom').forEach(i => { i.value = '#' + col.getHexString(); });
  try { localStorage.setItem('nova.hair', JSON.stringify({c: '#' + col.getHexString(), p: HAIR.preset})); } catch (e) {}
}
try { const sv = JSON.parse(localStorage.getItem('nova.hair') || 'null'); if (sv) setHairColor(sv.c, sv.p); else setHairColor(HAIR_PRESETS.jet[1], 'jet'); } catch (e) { setHairColor(HAIR_PRESETS.jet[1], 'jet'); }
root.traverse(o => { if (!o.isMesh) return; const mn = o.material && o.material.name;
  if (o.name.startsWith('Waist_Chains') || o.name.startsWith('Boot_Eyelets') || o.name.startsWith('Strap_Buckle') || mn === 'Metal_Chrome') o.material = metalMat();
  if (mn === 'Tag_Neon') { o.material.emissiveIntensity = 1.6; o.material.toneMapped = true; } });
const phones = NODE.Headphones; if (phones) { phones.visible = false; phones.traverse(o => { if (o.isMesh && o.material.emissive && o.material.emissive.r > 0.5) o.material = new T.MeshBasicMaterial({color: C('#ff4fc0').multiplyScalar(2.2), toneMapped: false}); }); }
root.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (o.isSkinnedMesh) m.skinning = true; if (o.morphTargetInfluences) m.morphTargets = true; } } });
// morph targets
if (meshes.TearLine) {   // lower tear-line meniscus: a thin wet film where the lid meets the eye
  meshes.TearLine.material = new T.MeshPhysicalMaterial({color: 0xf3e6e6, roughness: 0.02, metalness: 0, ior: 1.336, transparent: true, opacity: 0.38, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.4, depthWrite: false, side: T.DoubleSide});
  meshes.TearLine.renderOrder = 3; meshes.TearLine.castShadow = false; meshes.TearLine.receiveShadow = false;
}
const MORPH = [meshes.NOVA_Body, meshes.Eyelashes, meshes.TearLine, meshes.Teeth_Lower, meshes.Gums_Lower, meshes.Tongue].filter(Boolean);
const ARKIT = {smile: ['mouthSmileLeft', 'mouthSmileRight'], squint: ['cheekSquintLeft', 'cheekSquintRight'], kiss: ['mouthFunnel'], browUp: ['browInnerUp'], blinkL: ['eyeBlinkLeft'], blinkR: ['eyeBlinkRight']};
function setFace(name, w) { const a = ARKIT[name]; if (a) for (const n of a) setMorph(n, w); else setMorph(name, w); }
function setMorph(name, w) { for (const m of MORPH) { const i = m.morphTargetDictionary && m.morphTargetDictionary[name]; if (i !== undefined) m.morphTargetInfluences[i] = w; } }

/* ---------- 4K textures on demand */
const TL = new T.TextureLoader(); let has4k = false;
function load4k() {
  if (has4k) return; has4k = true;
  const swap = (prop, file, srgb) => TL.load('tex4k/' + file, t => { t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); const old = skinMat[prop]; skinMat[prop] = t; if (old && old !== t && old !== skinMat.map && old !== skinMat.normalMap && old !== skinMat.roughnessMap) old.dispose(); if (prop === 'roughnessMap') skinMat.metalnessMap = t; skinMat.needsUpdate = true; });
  swap('map', 'skin_albedo.jpg', true); swap('normalMap', 'skin_normal.jpg', false); swap('roughnessMap', 'skin_orm.jpg', false);
}

/* ---------- surface helper (rest pose raycast) */
const ray = new T.Raycaster();
function surfacePoint(mesh, origin, dir) {
  ray.set(origin, dir.clone().normalize()); ray.far = 1;
  const g = mesh.geometry; const tmp = new T.Mesh(g, new T.MeshBasicMaterial({side: T.DoubleSide})); tmp.matrixWorld.copy(mesh.matrixWorld);
  const hit = ray.intersectObject(tmp, false)[0]; if (!hit) return null;
  return {p: hit.point, n: hit.face.normal.clone().transformDirection(mesh.matrixWorld)};
}
function attachRest(obj, b, worldPos, worldQuat) {   // add an object at a rest-pose world transform to a bone
  const r = REST.get(b); _m.compose(worldPos, worldQuat || new T.Quaternion(), V3(1, 1, 1)); _m.premultiply(r.inv);
  _m.decompose(obj.position, obj.quaternion, obj.scale); b.add(obj); obj.castShadow = true; return obj;
}
const neonPink = new T.MeshBasicMaterial({color: C('#ff4fc0').multiplyScalar(2.2), toneMapped: false});
const metal = new T.MeshPhysicalMaterial({color: C('#ece8f6'), metalness: 1, roughness: 0.18, envMapIntensity: 1.5});
const laceMat = new T.MeshStandardMaterial({color: C('#1c1822'), roughness: 0.6});
function textCanvas(txt, w, h, size, color, glow) {
  const c = mkCanvas(w, h), g = c.getContext('2d'); g.font = '600 ' + size + 'px Orbitron, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = glow; g.shadowBlur = size * 0.35; g.fillStyle = color; g.fillText(txt, w / 2, h / 2); g.shadowBlur = 0; g.fillText(txt, w / 2, h / 2); return c;
}
function tagCanvas() {
  const c = mkCanvas(256, 400), g = c.getContext('2d');
  g.fillStyle = '#120a22'; g.fillRect(0, 0, 256, 400); g.strokeStyle = '#ff4fb8'; g.lineWidth = 12; g.strokeRect(10, 10, 236, 380);
  g.fillStyle = '#ff4fb8'; g.beginPath(); g.moveTo(128, 60); g.lineTo(186, 160); g.lineTo(70, 160); g.closePath(); g.fill();
  g.fillStyle = '#120a22'; g.beginPath(); g.moveTo(128, 100); g.lineTo(154, 145); g.lineTo(102, 145); g.closePath(); g.fill();
  g.fillStyle = '#7ef0ff'; g.font = '800 56px Orbitron, sans-serif'; g.textAlign = 'center'; g.fillText('NOVA', 128, 250); g.fillText('AI', 128, 320);
  g.fillStyle = '#ff4fb8'; g.beginPath(); g.arc(128, 36, 12, 0, Math.PI * 2); g.fill(); return c;
}
const FRONT = V3(0, 0, -1);
// chest print, collar logo, sleeve patch, boot laces
{
  const top = meshes.Top_CropTurtleneck;
  const sl = meshes.Sleeves;
  if (sl) {
    const ua = bone('upperarm02.L'), r = REST.get(ua), pa = r.p.clone(), la = REST.get(bone('lowerarm01.L')).p;
    const mid = pa.clone().lerp(la, 0.3); const out = V3(1, 0, 0);
    const hit = surfacePoint(sl, mid.clone().add(out.clone().multiplyScalar(0.3)), out.clone().negate());
    if (hit) {
      const patch = new T.Mesh(new T.PlaneGeometry(0.03, 0.048), new T.MeshStandardMaterial({map: canvasTex(tagCanvas()), roughness: 0.6, emissive: new T.Color(1, 1, 1), emissiveIntensity: 0.3}));
      patch.material.emissiveMap = patch.material.map;
      const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V3(), hit.n.clone().negate(), V3(0, 1, 0)));
      patch.userData.outfit = 'latex'; attachRest(patch, ua, hit.p.clone().addScaledVector(hit.n, 0.002), q);
    }
  }
}

/* =================================================================== colliders (from hair.json, rest-world) */
class Ell {
  constructor(b, c, r) { this.b = b; this.c = V3(...c); this.r = V3(...r); this.inv = new T.Matrix4(); }
  update() { this.D = delta(this.b); this.inv.copy(this.D).invert(); }
  push(P, i) {
    _v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(this.inv).sub(this.c);
    const r = this.r, ux = _v.x / r.x, uy = _v.y / r.y, uz = _v.z / r.z, l = Math.sqrt(ux * ux + uy * uy + uz * uz);
    if (l >= 1 || l < 1e-6) return;
    _v.set(ux / l * r.x, uy / l * r.y, uz / l * r.z).add(this.c).applyMatrix4(this.D); P[i] = _v.x; P[i + 1] = _v.y; P[i + 2] = _v.z;
  }
}
class Cap {
  constructor(bA, a, bB, b, r) { this.A = bA; this.B = bB; this.a0 = V3(...a); this.b0 = V3(...b); this.r = r; this.a = V3(); this.b = V3(); this.ab = V3(); this.l2 = 1; }
  update() { this.a.copy(this.a0).applyMatrix4(delta(this.A)); this.b.copy(this.b0).applyMatrix4(delta(this.B)); this.ab.subVectors(this.b, this.a); this.l2 = Math.max(1e-8, this.ab.lengthSq()); }
  push(P, i) {
    const ax = P[i] - this.a.x, ay = P[i + 1] - this.a.y, az = P[i + 2] - this.a.z;
    const t = clamp((ax * this.ab.x + ay * this.ab.y + az * this.ab.z) / this.l2, 0, 1);
    const dx = ax - this.ab.x * t, dy = ay - this.ab.y * t, dz = az - this.ab.z * t, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= this.r || d < 1e-7) return;
    const k = this.r / d; P[i] = this.a.x + this.ab.x * t + dx * k; P[i + 1] = this.a.y + this.ab.y * t + dy * k; P[i + 2] = this.a.z + this.ab.z * t + dz * k;
  }
}
const HAIR_COL = HAIRD.colliders.map(c => c.t === 'ell' ? new Ell(bone(c.bone), c.c, c.r) : new Cap(bone(c.bone), c.a, bone(c.boneB || c.bone), c.b, c.r));
const LEGCOL = [];
for (const n of ['L', 'R']) {
  const h = REST.get(bone('upperleg02.' + n)).p, k = REST.get(bone('lowerleg01.' + n)).p;
  LEGCOL.push(new Cap(bone('upperleg02.' + n), h.toArray(), bone('lowerleg01.' + n), k.toArray(), 0.098));
  const w = REST.get(bone('wrist.' + n)).p, e = REST.get(bone('lowerarm01.' + n)).p, tip = w.clone().add(w.clone().sub(e).setLength(0.15));
  LEGCOL.push(new Cap(bone('wrist.' + n), w.toArray(), bone('wrist.' + n), tip.toArray(), 0.042));
  LEGCOL.push(new Cap(bone('lowerarm01.' + n), e.toArray(), bone('wrist.' + n), w.toArray(), 0.055));
}
const HIPS = bone('root');
const hipC = REST.get(HIPS).p;
LEGCOL.push(new Ell(HIPS, [0, SKIRTD.y0 - 0.09, SKIRTD.axisZ], [0.195, 0.135, 0.155]));
// slimmer colliders for the skirt hem and waist chains: their rest shapes already sit outside the body,
// so these only stop them swinging into the thighs and hips
const SOFTCOL = [];
for (const n of ['L', 'R']) { const h = REST.get(bone('upperleg02.' + n)).p, k = REST.get(bone('lowerleg01.' + n)).p; SOFTCOL.push(new Cap(bone('upperleg02.' + n), h.toArray(), bone('lowerleg01.' + n), k.toArray(), 0.072)); }
SOFTCOL.push(new Ell(HIPS, [0, SKIRTD.y0 - 0.09, SKIRTD.axisZ], [0.165, 0.11, 0.13]));
const ALLCOL = [...HAIR_COL, ...LEGCOL, ...SOFTCOL];

/* =================================================================== spring-bone chains (hair, skirt hem, waist chains, ID tag) */
// Each chain follows the bones exported from Blender. A Verlet particle sits at every bone tip; it keeps momentum,
// is pulled back toward the animated pose, keeps its bone length and is pushed out of the body colliders. The bone is
// then rotated to point at its particle, so the skinned meshes from nova.glb move exactly as rigged.
const HEAD = bone('head');
const _a = V3(), _b = V3(), _qa = new T.Quaternion(), _qb = new T.Quaternion(), _tmp = new Float32Array(3);
class SpringChain {
  constructor(bones, group, cols, tipLen) {
    this.bones = bones; this.g = group; this.cols = cols;
    this.restQ = bones.map(b => b.quaternion.clone());
    this.tail = bones.map((b, i) => bones[i + 1] ? bones[i + 1].position.clone() : V3(0, tipLen || bones[i].position.length() || 0.05, 0));
    this.len = this.tail.map(v => v.length());
    this.cur = bones.map(() => V3()); this.prev = bones.map(() => V3()); this.init = false;
  }
  update(dt) {
    const G = PHYS[this.g], drag = clamp(G.damp * 4, 0.01, 0.9), k = clamp(G.stiff * (this.g === 'cloth' ? 0.22 : 0.12) / Math.max(0.2, G.intensity), 0.004, 0.6);
    const maxA = ({hair: 55, cloth: 26, acc: 80}[this.g] || 45) * Math.PI / 180 * Math.min(1.6, Math.max(0.3, G.intensity));
    const grav = 9.8 * PHYS.gravity * dt * dt * (this.g === 'acc' ? 1.0 : 0.6);
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i]; b.quaternion.copy(this.restQ[i]); b.updateWorldMatrix(false, false);
      const head = _a.setFromMatrixPosition(b.matrixWorld), anim = _b.copy(this.tail[i]).applyMatrix4(b.matrixWorld);
      const c = this.cur[i], p = this.prev[i];
      if (!this.init) { c.copy(anim); p.copy(anim); continue; }
      const nx = c.x + (c.x - p.x) * (1 - drag) + (anim.x - c.x) * k;
      const ny = c.y + (c.y - p.y) * (1 - drag) + (anim.y - c.y) * k - grav;
      const nz = c.z + (c.z - p.z) * (1 - drag) + (anim.z - c.z) * k;
      p.copy(c); c.set(nx, ny, nz);
      for (let it = 0; it < 2; it++) {
        c.sub(head).setLength(this.len[i]).add(head);
        _tmp[0] = c.x; _tmp[1] = c.y; _tmp[2] = c.z; for (const col of this.cols) col.push(_tmp, 0); c.set(_tmp[0], _tmp[1], _tmp[2]);
      }
      c.sub(head).setLength(this.len[i]).add(head);
      // keep each bone inside a cone around its animated direction (no inside-out skirts or tangled hair)
      { const ad = V3().subVectors(anim, head).normalize(), cd = V3().subVectors(c, head).normalize(), ang = ad.angleTo(cd);
        if (ang > maxA) { _qa.setFromUnitVectors(ad, cd); _qa.slerp(new T.Quaternion(), 1 - maxA / ang); c.copy(head).addScaledVector(ad.applyQuaternion(_qa), this.len[i]); } }
      // rotate the bone from its animated direction to the simulated one
      const from = anim.sub(head).normalize(), to = V3().subVectors(c, head).normalize();
      _qa.setFromUnitVectors(from, to);
      b.getWorldQuaternion(_qb); _qa.multiply(_qb);
      b.parent.getWorldQuaternion(_qb); b.quaternion.copy(_qb.invert().multiply(_qa));
      b.updateWorldMatrix(false, false);
    }
    if (!this.init) this.init = true;
  }
  reset() { this.init = false; }
}
const chainOf = (prefix) => { const out = []; for (let k = 0; k < 9; k++) { const b = bone(prefix + k); if (!b) break; out.push(b); } return out; };
const CHAINS = [];
const HAIR_CHAIN_COL = HAIR_COL;
// discover every chain root in the rig: hair_*_NN_0 (hair), gown_NN_0 (gown hem)
const chainRoots = []; root.traverse(o => { if (o.isBone && /^(hair_.+_\d\d|gown_\d\d)_0$/.test(o.name)) chainRoots.push(o.name.slice(0, -1)); });
for (const pre of chainRoots) { const bs = chainOf(pre); if (bs.length) CHAINS.push(new SpringChain(bs, pre.startsWith('gown') ? 'cloth' : 'hair', pre.startsWith('gown') ? SOFTCOL : HAIR_CHAIN_COL)); }
for (let i = 1; i <= 3; i++) { const bs = []; for (let k = 1; k <= 3; k++) { const b = bone(`chain_0${i}_0${k}`); if (b) bs.push(b); } if (i === 3 && bone('tag_01')) bs.push(bone('tag_01'));
  if (bs.length) CHAINS.push(new SpringChain(bs, 'acc', SOFTCOL, 0.05)); }
/* fixed 120 Hz physics clock: identical hair, cloth and body motion on 60 Hz, 90 Hz, 120 Hz or slower screens */
const PSTEP = 1 / 120, PACC = {chain: 0, body: 0};
function fixedSteps(key, dt, fn) { PACC[key] = Math.min(PACC[key] + dt, PSTEP * 8); let n = 0; while (PACC[key] >= PSTEP) { fn(PSTEP); PACC[key] -= PSTEP; n++; } return n; }
function stepSprings(dt) { fixedSteps('chain', dt, h => { for (const c of CHAINS) c.update(h); }); }

/* =================================================================== necklace (generic Verlet) */
class Verlet {
  constructor(n) { this.n = n; this.P = new Float32Array(n * 3); this.O = new Float32Array(n * 3); this.W = new Float32Array(n).fill(1); this.c = []; this.rest = null; this.k = null; this.pins = []; }
  con(a, b, l) { this.c.push(a, b, l ?? Math.hypot(this.P[a * 3] - this.P[b * 3], this.P[a * 3 + 1] - this.P[b * 3 + 1], this.P[a * 3 + 2] - this.P[b * 3 + 2])); }
  pin(i, b, world) { this.W[i] = 0; this.pins.push([i, b, world.clone()]); }
  init() { this.O.set(this.P); this.cc = Float32Array.from(this.c); }
  step(dt, damp, cols, iters, extra) {
    const P = this.P, O = this.O, W = this.W, g = -9.8 * PHYS.gravity * dt * dt, ks = this.ks ? this.ks() : 1;
    for (const [i, b, w] of this.pins) { _v.copy(w).applyMatrix4(delta(b)); P[i * 3] = _v.x; P[i * 3 + 1] = _v.y; P[i * 3 + 2] = _v.z; }
    for (let i = 0; i < this.n; i++) {
      if (!W[i]) continue; const j = i * 3;
      const vx = (P[j] - O[j]) * damp, vy = (P[j + 1] - O[j + 1]) * damp, vz = (P[j + 2] - O[j + 2]) * damp;
      O[j] = P[j]; O[j + 1] = P[j + 1]; O[j + 2] = P[j + 2]; P[j] += vx; P[j + 1] += vy + g; P[j + 2] += vz;
    }
    if (this.rest) { const D = delta(this.restBone); for (let i = 0; i < this.n; i++) { if (!W[i]) continue; const j = i * 3, k = Math.min(0.9, this.k[i] * ks); _v.fromArray(this.rest, j).applyMatrix4(D); P[j] += (_v.x - P[j]) * k; P[j + 1] += (_v.y - P[j + 1]) * k; P[j + 2] += (_v.z - P[j + 2]) * k; } }
    const cc = this.cc;
    for (let it = 0; it < iters; it++) {
      for (let q = 0; q < cc.length; q += 3) {
        const a = cc[q] * 3, b = cc[q + 1] * 3, wa = W[cc[q]], wb = W[cc[q + 1]], ws = wa + wb; if (!ws) continue;
        const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - cc[q + 2]) / (d * ws);
        P[a] += dx * f * wa; P[a + 1] += dy * f * wa; P[a + 2] += dz * f * wa; P[b] -= dx * f * wb; P[b + 1] -= dy * f * wb; P[b + 2] -= dz * f * wb;
      }
      for (let i = 0; i < this.n; i++) { if (!W[i]) continue; const j = i * 3; for (const c of cols) c.push(P, j); if (extra) extra(P, j); if (P[j + 1] < 0.006) P[j + 1] = 0.006; }
    }
  }
}
const LINK = 0.0105;
const XA = V3(1, 0, 0), _s1 = V3(1, 1, 1);
function updateLinks() {}

/* =================================================================== arms: two-bone IK in the rest frame */
const ARM = {};
for (const n of ['L', 'R']) {
  const U = bone('upperarm01.' + n), U2 = bone('upperarm02.' + n), F = bone('lowerarm01.' + n), Wr = bone('wrist.' + n);
  const S = REST.get(U).p.clone(), E = REST.get(F).p.clone(), W = REST.get(Wr).p.clone();
  const restU = E.clone().sub(S).normalize(), restF = W.clone().sub(E).normalize();
  const y0 = restF.clone().negate(), x0 = V3(1, 0, 0).addScaledVector(y0, -y0.x).normalize(), z0 = V3().crossVectors(x0, y0);
  const q0 = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x0, y0, z0));
  ARM[n] = {U, U2, F, S, a: E.distanceTo(S), b: W.distanceTo(E), restU, q0i: q0.clone().invert(),
    Pq: REST.get(U.parent).q.clone(), Uq: REST.get(U).q.clone(), U2q: REST.get(U2).q.clone(), Fq: REST.get(F).q.clone(),
    cu: REST.get(U).lq.clone(), cf: REST.get(F).lq.clone(), tu: new T.Quaternion(), tf: new T.Quaternion(), restF,
    Tw: bone('forearm_twist.' + n), twLq: bone('forearm_twist.' + n) ? REST.get(bone('forearm_twist.' + n)).lq.clone() : null, twA: 0, twT: 0};
}
const HANDPOSE = {curl: 1, wrist: 0.12, palmTwist: 0, pron: 1.4, dev: -0.15};
const HAND = {};
for (const n of ['L', 'R']) {
  const fingers = [];
  for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) { const b = bone(`finger${f}-${k}.${n}`); if (!b) continue;
    const base = f === 1 ? [0.10, 0.18, 0.15][k - 1] : [0.16, 0.32, 0.22][k - 1] * (1 + (f - 2) * 0.12);
    fingers.push({b, lq: REST.get(b).lq.clone(), curl: base}); }
  const w = bone('wrist.' + n); HAND[n] = {fingers, wrist: w, wristLq: w ? REST.get(w).lq.clone() : null};
}
function solveArm(n, t) {
  const A = ARM[n], S = A.S, a = A.a, b = A.b;
  const tw = V3(...t.w), d0 = tw.clone().sub(S), d = clamp(d0.length(), 0.06, a + b - 0.003), u = d0.normalize();
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  const pv = V3(...t.pole).sub(S); pv.addScaledVector(u, -pv.dot(u)).normalize();
  const E = S.clone().addScaledVector(u, a * cosA).addScaledVector(pv, a * sinA), Wp = S.clone().addScaledVector(u, d);
  const sg_ = n === 'R' ? -1 : 1, dirU = E.clone().sub(S).normalize();
  // natural palm-in hang: the pronation is shared by the shoulder roll (40 %), the forearm (30 %) and forearm_twist (30 %)
  const Du = new T.Quaternion().setFromAxisAngle(dirU, sg_ * HANDPOSE.pron * 0.65).multiply(new T.Quaternion().setFromUnitVectors(A.restU, dirU));
  const y = Wp.clone().sub(E).normalize().negate(), palm = V3(...t.palm).multiplyScalar(n === 'R' ? 1 : -1);
  palm.addScaledVector(y, -palm.dot(y)).normalize().applyAxisAngle(y, (n === 'R' ? -1 : 1) * HANDPOSE.palmTwist);
  const x = palm, z = V3().crossVectors(x, y);
  const Dfull = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)).multiply(A.q0i);
  // split the forearm rotation into swing (elbow) and twist (pronation/supination): 45 % at the elbow bone,
  // 55 % on forearm_twist, clamped to ±85° so the wrist can never candy-wrap or flip backwards
  const dirF = y.clone().negate(), Dsw = new T.Quaternion().setFromUnitVectors(A.restF.clone().applyQuaternion(Du), dirF).multiply(Du);
  const qt = Dfull.clone().multiply(Dsw.clone().invert()); let ang = 2 * Math.atan2(qt.x * dirF.x + qt.y * dirF.y + qt.z * dirF.z, qt.w);
  ang = Math.atan2(Math.sin(ang), Math.cos(ang)); ang = clamp(ang, -1.48, 1.48);
  const Df = new T.Quaternion().setFromAxisAngle(dirF, ang * 0.45 + sg_ * HANDPOSE.pron * 0.2).multiply(Dsw); A.twT = ang * 0.55 + sg_ * HANDPOSE.pron * 0.15;
  // local = parentRest⁻¹ · D · boneRest  (chest motion cancels out)
  A.tu.copy(A.Pq).invert().multiply(Du).multiply(A.Uq);
  A.tf.copy(A.U2q).invert().multiply(Du.clone().invert()).multiply(Df).multiply(A.Fq);
}
// targets in rest-world coordinates (metres; x = her left, y up, z forward)
const SH = {L: ARM.L.S, R: ARM.R.S};
const rel = (n, x, y, z) => { const s = SH[n]; return [s.x + x, s.y + y, s.z + z]; };
const RELAX = n => ({w: rel(n, (n === 'L' ? 1 : -1) * 0.07, -0.5, 0.04), pole: rel(n, (n === 'L' ? 1 : -1) * 0.3, -0.2, -0.4), palm: [n === 'L' ? -1 : 1, 0, 0.25]});
const sg = n => n === 'L' ? 1 : -1;
const POSES = {
  idle: {spine: [0, 0, 0], chest: [0.01, 0, 0], head: [0, 0, 0], face: {smile: 0.3}, R: RELAX('R'), L: RELAX('L')},
  speak: {spine: [0, 0.04, 0], chest: [0.02, 0.05, 0.02], head: [-0.04, 0, 0.07], face: {talk: 1, smile: 0.6},
    R: {w: rel('R', -0.1, -0.44, 0.16), pole: rel('R', -0.4, -0.2, -0.3), palm: [0.6, 0.2, 0.8]}, L: RELAX('L')},
  think: {spine: [0, 0.07, 0.03], chest: [-0.03, 0.06, 0.03], head: [-0.28, 0.12, -0.1], face: {smile: 0.18, kiss: 0.25, browUp: 0.35, lookUp: 1},
    R: {w: rel('R', 0.06, 0.1, 0.02), pole: rel('R', -0.4, 0.25, 0.15), palm: [1, -0.4, 0.1]}, L: RELAX('L')},
  listen: {spine: [0.06, 0, 0], chest: [0.06, 0, 0], head: [0.06, 0, 0.07], face: {smile: 0.8, jaw: 0.25, squint: 0.3}, phones: 1,
    R: {w: rel('R', 0.035, 0.035, 0.02), pole: rel('R', -0.35, -0.12, 0.3), palm: [1, 0, 0.1]}, L: {w: rel('L', -0.035, 0.035, 0.02), pole: rel('L', 0.35, -0.12, 0.3), palm: [-1, 0, 0.1]}},
  bye: {spine: [0.04, -0.06, 0], chest: [0.04, -0.08, 0], head: [0, -0.08, 0.12], face: {smile: 1, jaw: 0.35, squint: 0.35}, wave: 1,
    R: {w: rel('R', -0.04, 0.06, 0.3), pole: rel('R', -0.3, -0.35, 0.05), palm: [0, 0.1, 1]}, L: RELAX('L')},
  twirl: {spine: [0, 0, 0], chest: [0, 0, 0], head: [-0.05, 0, 0], face: {smile: 1, jaw: 0.3, squint: 0.4},
    R: {w: rel('R', -0.3, -0.3, 0.05), pole: rel('R', -0.2, -0.45, -0.3), palm: [0.2, -1, 0.2]}, L: {w: rel('L', 0.3, -0.3, 0.05), pole: rel('L', 0.2, -0.45, -0.3), palm: [-0.2, -1, 0.2]}},
};
// facial expressions as blends of the 12 morph targets (ARKit-style building blocks)
const EXPRS = {
  idle:   {smile: 0.22, squint: 0.05},
  best:   {soft: 1.0, smile: 0.1, squint: 0.35, eyeSqL: 0.2, eyeSqR: 0.2, jawOpen: 0, browUp: 0.12},
  speak:  {smile: 0.55, talk: 1},
  think:  {smile: 0.06, browDown: 0.35, browUp: 0.15, kiss: 0.28, lookUp: 1},
  // moods use the asymmetric ARKit keys too: smirk (left smile), outer-brow raise, per-eye squint, frown, pucker, sneer
  flirty: {smile: 0.42, smirk: 0.5, squint: 0.3, eyeSqL: 0.45, eyeSqR: 0.25, browOuterL: 0.65, browUp: 0.08, jawOpen: 0.03, pucker: 0.05, mood: 'flirty'},
  happy:  {soft: 1.0, smile: 0.08, squint: 0.24, eyeSqL: 0.12, eyeSqR: 0.12, jawOpen: 0, browUp: 0.12, browOuterL: 0.1, browOuterR: 0.1, mood: 'happy'},   // warm, natural smile: lifted corners, smiling eyes
  sad:    {smile: 0.0, browUp: 0.95, frown: 0.75, lids: 0.22, lookDown: 1, pucker: 0.1, browOuterL: 0, mood: 'sad'},
  seduced:{smile: 0.25, smirk: 0.32, squint: 0.15, eyeSqL: 0.2, eyeSqR: 0.2, lids: 0.45, browOuterR: 0.25, jawOpen: 0.09, mood: 'seduced'},
  empathy:{smile: 0.2, browUp: 0.35, squint: 0.12, eyeSqL: 0.1, eyeSqR: 0.1, lids: 0.06, mood: 'empathy'},
  sympathy:{smile: 0.32, browUp: 0.3, squint: 0.18, eyeSqL: 0.15, eyeSqR: 0.15, lids: 0.1, frown: 0.05, mood: 'sympathy'},
  lingerie:{smile: 0.35, smirk: 0.25, squint: 0.2, eyeSqL: 0.25, eyeSqR: 0.15, lids: 0.15, browOuterL: 0.3, mood: 'lingerie'},
};
const POSE_EXPR = {idle: 'idle', speak: 'speak', think: 'think', listen: 'best', bye: 'best', twirl: 'best'};
const EXPRESSION = {preset: 'flirty', blink: true, saccades: true, breathing: 1};
// mood modes: expression preset, posture offsets (x = nod, y = turn, z = tilt), light tint and voice
const MOODS = {
  flirty:  {expr: 'flirty',  pose: {spine: [0, 0.03, 0.02], chest: [0, 0.04, 0.02], head: [-0.02, 0.1, 0.14]}, key: '#ffe6f0', rimP: 2.6, rimC: 1.2, pitch: 1.15, rate: 1.02},
  sad:     {expr: 'sad',     pose: {spine: [0.05, 0, 0], chest: [0.08, 0, 0], head: [0.2, -0.06, -0.04]},   key: '#cfd8ff', rimP: 0.8, rimC: 2.2, pitch: 0.9, rate: 0.86},
  happy:   {expr: 'happy',   pose: {spine: [-0.02, 0, 0], chest: [-0.04, 0, 0], head: [-0.06, 0, 0.04]},  key: '#fff4e6', rimP: 2.2, rimC: 1.8, pitch: 1.22, rate: 1.1},
  seduced: {expr: 'seduced', pose: {spine: [0, -0.04, -0.02], chest: [0.02, -0.05, -0.02], head: [0.05, -0.08, -0.12]}, key: '#ffd9c8', rimP: 3.0, rimC: 0.6, pitch: 0.96, rate: 0.9},
  // attentive and supportive moods (Auto mode moves between these when it reads how the user feels)
  empathy: {expr: 'empathy', pose: {spine: [0.06, 0, 0], chest: [0.05, 0, 0], head: [0.06, 0.02, 0.13]}, key: '#fff0e2', rimP: 1.2, rimC: 1.1, rims: ['#ffb38a', '#ffd9b0'], pitch: 1.04, rate: 0.95},
  sympathy: {expr: 'sympathy', pose: {spine: [0.04, 0, 0], chest: [0.03, 0, 0], head: [0.05, 0, -0.08]}, key: '#ffeadb', rimP: 0.9, rimC: 1.5, rims: ['#ffb59c', '#8fb6ff'], pitch: 1.0, rate: 0.84},
  lingerie: {expr: 'lingerie', pose: {spine: [-0.02, 0.02, 0], chest: [-0.03, 0.02, 0], head: [-0.03, 0.06, 0.06]}, key: '#f1dcec', rimP: 1.7, rimC: 1.1, rims: ['#d42bd8', '#6b2cff'], pitch: 1.02, rate: 0.95},
};
const MOOD = {name: 'flirty'};
const MOODCTL = {auto: true};
const FLIRT_PAL = ['#ff1a3c', '#ff3fb0', '#2f7bff', '#7a2cff'].map(c => C(c));
const FLIRT_LIGHT = {cycle: true, speed: 1, phase: 0};
function flirtPal(p) { p = ((p % 1) + 1) % 1; const f = p * 4, i = Math.floor(f), k = f - i, e = k * k * (3 - 2 * k); return FLIRT_PAL[i % 4].clone().lerp(FLIRT_PAL[(i + 1) % 4], e); }
try { const sv = JSON.parse(localStorage.getItem('nova.flirtLight') || 'null'); if (sv) Object.assign(FLIRT_LIGHT, {cycle: sv.cycle !== false, speed: +sv.speed || 1}); } catch (e) {}
let poseName = 'idle', pose = POSES.idle, twirlT = -1, prevPose = 'speak';
// full-body actions NOVA can perform on request (chat / voice): procedural, physics chains react to them
const ACT = {name: null, t: 0, dur: 0, base: null, queue: [], done: null};
const MOVE = {name: null, t: 0, w: 0};       // looping movement modes; w fades in/out for smooth cross-fades
const MOVE_LABEL = {twirl: 'Twirl', hiprhythm: 'Hip Rhythm', closesway: 'Close Sway', stresstest: 'Secondary Motion Stress Test', playful: 'Playful', idle: 'Idle / Stop'};
const MOVE_WORDS = [['hiprhythm', ['hip rhythm', 'sway your hips', 'hip sway']], ['closesway', ['close sway', 'lean in', 'sway slowly']], ['stresstest', ['stress test', 'physics test', 'motion test']], ['playful', ['be playful', 'playful mode']], ['idle', ['stop moving', 'stand still', 'idle', 'stop dancing']]];
function setMove(name) {
  if (name === 'twirl') { playOnce('twirl'); MOVE.name = null; }
  else if (name === 'idle' || !name) { MOVE.name = null; setPose('idle'); }
  else { MOVE.name = name; MOVE.t = 0; if (poseName !== 'idle') setPose('idle'); }
  document.querySelectorAll('button[data-move]').forEach(b => { const on = b.dataset.move === (MOVE.name || (name === 'twirl' ? 'twirl' : 'idle')); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
const ACT_DUR = {backflip: 1.5, frontflip: 1.5, jump: 1.55, spin: 1.75, dance: 4.8, nod: 1.2, shake_head: 1.3, bow: 2.0, wave: 3.0, smile: 2.0, think: 2.5, hair_flip: 1.4, blow_kiss: 1.8};
function startAction(name) {
  if (!ACT_DUR[name]) return 0;
  if (name === 'spin') { playOnce('twirl'); return ACT_DUR.spin; }
  if (name === 'jump') { playOnce('jump'); return ACT_DUR.jump; }
  if (name === 'wave') { waveBack(); return ACT_DUR.wave; }
  if (name === 'smile') { face.pokeT = 2; return ACT_DUR.smile; }
  if (name === 'think') { setPose('think'); setTimeout(() => { if (poseName === 'think') setPose('idle'); }, 2400); return ACT_DUR.think; }
  ACT.name = name; ACT.t = 0; ACT.dur = ACT_DUR[name]; ACT.base = root.position.clone();
  if (name === 'backflip' || name === 'frontflip' || name === 'jump') { poseName = 'twirl'; pose = POSES.twirl; }
  return ACT.dur;
}
function queueActions(list) {
  const valid = (list || []).map(a => String(a).toLowerCase().replace(/[^a-z_]/g, '')).filter(a => ACT_DUR[a]).slice(0, 4);
  let delay = 0; for (const a of valid) { setTimeout(() => startAction(a), delay * 1000); delay += ACT_DUR[a] + 0.15; }
  return valid;
}
const _ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
function actStep(dt) {   // root motion for flips / jumps / dance; runs after the turntable yaw is applied
  root.rotation.order = 'YXZ'; root.rotation.x = 0; root.rotation.z = 0;
  if (!ACT.name) return;
  ACT.t += dt; const u = ACT.t / ACT.dur, B = ACT.base, n = ACT.name, yaw = root.rotation.y;
  let lift = 0, pitch = 0, roll = 0, fwd = 0;
  if (n === 'backflip' || n === 'frontflip') {
    const crouch = u < 0.16 ? Math.sin(u / 0.16 * Math.PI / 2) : u > 0.82 ? Math.sin((1 - u) / 0.18 * Math.PI / 2) : 0;
    const a = _ease((u - 0.16) / 0.66), air = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.16) / 0.66)));
    pitch = (n === 'backflip' ? -1 : 1) * a * Math.PI * 2;
    const h = 0.95; lift = air * 0.62 - crouch * 0.07 + h * (1 - Math.cos(pitch)); fwd = -h * Math.sin(pitch);
  } else if (n === 'jump') {
    const crouch = u < 0.2 ? Math.sin(u / 0.2 * Math.PI) * 0.06 : u > 0.82 ? Math.sin((u - 0.82) / 0.18 * Math.PI) * 0.05 : 0;
    lift = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.2) / 0.62))) * 0.38 - crouch;
  } else if (n === 'dance') {
    const b = ACT.t * Math.PI * 2 * 1.9; lift = Math.abs(Math.sin(b)) * 0.035; roll = Math.sin(b / 2) * 0.06; fwd = 0;
    root.rotation.y = yaw + Math.sin(ACT.t * 1.6) * 0.5;
    if (Math.floor(ACT.t * 0.95) % 2 === 0) { if (poseName !== 'bye') setPose('bye'); } else if (poseName !== 'twirl' && twirlT < 0) { poseName = 'twirl'; pose = POSES.twirl; }
  }
  root.rotation.x = pitch; root.rotation.z = roll;
  root.position.set(B.x + Math.sin(yaw) * fwd, B.y + lift, B.z + Math.cos(yaw) * fwd);
  if (ACT.t >= ACT.dur) { root.position.copy(B); root.rotation.x = 0; root.rotation.z = 0; ACT.name = null; if (poseName === 'twirl' || poseName === 'bye') setPose('idle'); }
}
function actPosture() {   // head / spine gestures layered on top of the pose
  if (!ACT.name) return;
  const u = ACT.t / ACT.dur, env = Math.sin(Math.PI * Math.min(1, u));
  if (ACT.name === 'nod') cur.look.x += Math.sin(ACT.t * 11) * 0.16 * env;
  if (ACT.name === 'shake_head') cur.look.y += Math.sin(ACT.t * 12) * 0.3 * env;
  if (ACT.name === 'bow') { cur.spine.x += 0.42 * env; cur.chest.x += 0.22 * env; cur.head.x += 0.2 * env; }
  if (ACT.name === 'hair_flip') { cur.head.z += Math.sin(u * Math.PI * 2) * 0.35 * env; cur.head.x -= 0.15 * env; }
  if (ACT.name === 'blow_kiss') { face.w.kiss = Math.max(face.w.kiss || 0, env); cur.head.z += 0.12 * env; }
  if (ACT.name === 'dance') { cur.head.z += Math.sin(ACT.t * 6) * 0.1; cur.spine.z += Math.sin(ACT.t * 6) * 0.05; }
}
function setPose(name) {
  if (name === 'twirl') { if (!ANIM.one) playOnce('twirl'); return; }
  else { poseName = name; pose = POSES[name]; twirlT = -1; }
  document.querySelectorAll('#poses [data-pose]').forEach(b => b.classList.toggle('on', b.dataset.pose === poseName));
}
for (const n of ['L', 'R']) { solveArm(n, pose[n]); ARM[n].cu.copy(ARM[n].tu); ARM[n].cf.copy(ARM[n].tf); }
// world-axis rotations for spine / neck / head / hips (keeps the rest orientation of each bone)
const EUL = new T.Euler(), QD = new T.Quaternion(), QP = new T.Quaternion();
function worldRotate(b, ex, ey, ez) {
  const r = REST.get(b); EUL.set(ex, ey, ez, 'YXZ'); QD.setFromEuler(EUL);
  b.parent.getWorldQuaternion(QP);
  // keep the bone's own rest offset relative to its (moving) parent, then add the extra world rotation
  const curWorldNoExtra = QP.clone().multiply(r.lq);
  b.quaternion.copy(QP.clone().invert().multiply(QD).multiply(curWorldNoExtra));
}
// gaze: eyes (fast) and head (slower) follow the mouse pointer; after 4 s without movement she looks back at the camera
const GAZE = {ndc: new T.Vector2(), t: -99, focus: null, focusT: -99};
const _ray = new T.Raycaster();
function gazePoint() {
  const now = performance.now() / 1000;
  if (GAZE.focus && now - GAZE.focusT < 1.6) return GAZE.focus.clone();
  if (now - GAZE.t > 4) return camera.position.clone();
  _ray.setFromCamera(GAZE.ndc, camera);
  const head = V3().setFromMatrixPosition(BHD.matrixWorld), d = camera.position.distanceTo(head);
  return _ray.ray.origin.clone().addScaledVector(_ray.ray.direction, d * 0.55);
}
const BSP = bone('spine03'), BCH = bone('spine01'), BNK = bone('neck01'), BHD = bone('head');
const EYE = {L: bone('eye.L'), R: bone('eye.R')};
const THIGH = {L: bone('upperleg01.L'), R: bone('upperleg01.R')};
const LEGIK = makeLegIK(T, root, bone);
const CONTACT = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const tex = new T.CanvasTexture(c);
  const mk = (sx, sz, o) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false, opacity: o, color: 0x000000}));
    m.rotation.x = -Math.PI / 2; m.scale.set(sx, sz, 1); m.renderOrder = 1; m.userData.base = [sx, sz, o]; scene.add(m); return m; };
  return {body: mk(0.62, 0.42, 0.34), feet: {L: mk(0.16, 0.3, 0.62), R: mk(0.16, 0.3, 0.62)}, bones: {L: bone('foot.L'), R: bone('foot.R')}, hips: bone('root') || HIPS};
})();
const _cp = new T.Vector3();
function contactTick() {
  const floorY = root.position.y + 0.003, cam = MODE.ar === 'camera';
  let hipsY = 1;
  if (CONTACT.hips) { CONTACT.hips.getWorldPosition(_cp); hipsY = _cp.y - root.position.y; CONTACT.body.position.set(_cp.x, floorY, _cp.z); }
  const s = BODY ? BODY.height / 175 : 1, crouch = Math.max(0, Math.min(1, (0.98 * s - hipsY) / 0.25));
  const [bx, bz, bo] = CONTACT.body.material.userData.b || (CONTACT.body.material.userData.b = CONTACT.body.userData.base);
  CONTACT.body.scale.set(bx * s * (1 + crouch * 0.25), bz * s, 1); CONTACT.body.material.opacity = bo * (cam ? 0.7 : 1) * (1 + crouch * 0.4);
  for (const n of ['L', 'R']) {
    const b = CONTACT.bones[n], m = CONTACT.feet[n]; if (!b) { m.visible = false; continue; }
    b.getWorldPosition(_cp); const h = Math.max(0, _cp.y - floorY - 0.075 * s), k = Math.max(0, 1 - h / 0.22);
    const yaw = root.rotation.y; m.position.set(_cp.x + Math.sin(yaw) * 0.05 * s, floorY + 0.0005, _cp.z + Math.cos(yaw) * 0.05 * s); m.rotation.z = yaw;
    const [fx, fz, fo] = m.userData.base; m.scale.set(fx * s * (1 + h * 2.5), fz * s * (1 + h * 1.5), 1); m.material.opacity = fo * k * k * (cam ? 0.75 : 1);
  }
}                     // planted feet: knees bend, feet stay on the floor
const CLAV = {L: bone('shoulder01.L'), R: bone('shoulder01.R')};
/* ---- animation state machine: always-on living idle + looping movements + one-shot jump / twirl, all cross-faded */
const ANIM = {one: null, oneT: 0, oneDur: 0, from: null, fromW: 0, last: blankLayer(), loopW: 0, loopName: null};
const LOOPS = {hiprhythm: hipRhythmLayer, closesway: closeSwayLayer, playful: playfulLayer, stresstest: t => {   // rig QA: full jump, settle, weight-shift sway
  const c = t % 6; if (c < 1.5) return jumpLayer(c / 1.5); const o = hipRhythmLayer(t); const w = sm01((c - 2.0) / 0.5) * (1 - sm01((c - 5.3) / 0.5)); return mixLayers(blankLayer(), o, w); }};
function playOnce(name) { ANIM.from = ANIM.last; ANIM.fromW = 1; ANIM.one = name; ANIM.oneT = 0; ANIM.oneDur = {jump: 1.55, twirl: 1.75}[name]; }
function animLayer(t, dt) {
  let L = idleLayer(t);
  const lname = LOOPS[MOVE.name] ? MOVE.name : null;
  if (lname && lname !== ANIM.loopName && ANIM.loopName) { ANIM.from = ANIM.last; ANIM.fromW = 1; }   // loop → loop: cross-fade
  if (lname) { ANIM.loopName = lname; MOVE.t += dt; }
  ANIM.loopW += ((lname ? 1 : 0) - ANIM.loopW) * Math.min(1, dt / 0.12);                              // ≈0.35 s fade
  if (ANIM.loopW > 0.002 && ANIM.loopName) L = mixLayers(L, LOOPS[ANIM.loopName](MOVE.t), easeInOutCubic(ANIM.loopW));
  else if (!lname) ANIM.loopName = null;
  if (ANIM.one) {
    ANIM.oneT += dt; const u = ANIM.oneT / ANIM.oneDur, ol = ANIM.one === 'jump' ? jumpLayer(u) : twirlLayer(u);
    const w = ANIM.one === 'twirl' ? sm01(ANIM.oneT / 0.3) * sm01((ANIM.oneDur - ANIM.oneT) / 0.3) : sm01((ANIM.oneDur - ANIM.oneT) / 0.25);
    L = mixLayers(L, ol, w); if (ANIM.one === 'twirl') L.yaw = ol.yaw * (u < 1 ? 1 : 0);
    if (u >= 1) ANIM.one = null;
  }
  if (ANIM.fromW > 0.002 && ANIM.from) { ANIM.fromW = Math.max(0, ANIM.fromW - dt / 0.35); L = mixLayers(L, ANIM.from, easeInOutCubic(ANIM.fromW)); }
  ANIM.last = L; return L;
}
const cur = {spine: V3(), chest: V3(), head: V3(), look: V3()};
let phonesS = 0;
const face = {blink: 0, blinkPh: -1, blinkT: 2, talk: 0, talkT: 0, talkTarget: 0, smile: 0.5, jaw: 0, squint: 0, kiss: 0, browUp: 0, eyeX: 0, eyeY: 0};
function W_s(k) { const a = Math.min(1, k * 2); face.w.soft = Math.max(face.w.soft || 0, 0.9 * a); face.w.smile = Math.max(face.w.smile || 0, 0.08 * a); face.w.squint = Math.max(face.w.squint || 0, 0.28 * a); }
function animate(t, dt) {
  const k = 1 - Math.exp(-dt * 6);
  const MO = MOODS[MOOD.name].pose;
  for (const p of ['spine', 'chest', 'head']) cur[p].lerp(V3(...pose[p]).add(V3(...MO[p])), k);
  // head follows the camera a little (only when the camera is in front)
  const hw = root.localToWorld(REST.get(BHD).p.clone()), cl = gazePoint().sub(hw).applyQuaternion(root.quaternion.clone().invert());
  let yaw = 0, pitch = 0;
  if (cl.z > 0.2 && poseName !== 'think' && poseName !== 'twirl') { yaw = clamp(Math.atan2(cl.x, cl.z) * 0.45, -0.45, 0.45); pitch = clamp(-Math.atan2(cl.y, Math.hypot(cl.x, cl.z)) * 0.3, -0.2, 0.2); }
  cur.look.lerp(V3(pitch, yaw, 0), Math.min(1, dt * 2.2));   // head: slower, softer than the eyes
  actPosture();
  const br = Math.sin(face.bph || t * 1.7) * EXPRESSION.breathing * ({happy: 1.3, sad: 1.15}[MOOD.name] || 1), sway = Math.sin(t * 0.8);
  // hips sway with feet planted
  const LY = animLayer(t, dt);
  if (poseName === 'bye') { LY.cz -= 0.035; LY.shrugR = 0.45; LY.hz += 0.05; }                 // wave-back: torso leans, shoulder lifts
  const hr = REST.get(HIPS); EUL.set(LY.ppitch, sway * 0.02 + LY.pyaw, sway * 0.011 + LY.proll, 'YXZ'); HIPS.quaternion.copy(hr.lq).premultiply(QD.setFromEuler(EUL));
  { // pelvis translation is authored in body space (x side, y up, z forward) and converted into the bone's parent space
    const wd = V3(LY.px + sway * 0.004, LY.py, LY.pz).applyQuaternion(root.getWorldQuaternion(new T.Quaternion()));
    HIPS.position.copy(hr.lp); if (HIPS.parent) { const pq = HIPS.parent.getWorldQuaternion(new T.Quaternion()).invert(), ps = HIPS.parent.getWorldScale(V3()); wd.applyQuaternion(pq).divide(ps); }
    HIPS.position.add(wd); }
  root.updateMatrixWorld(true);
  for (const n of ['L', 'R']) { const r = REST.get(THIGH[n]); EUL.set(0, -sway * 0.04, -sway * 0.022, 'YXZ'); THIGH[n].quaternion.copy(r.lq); THIGH[n].updateMatrixWorld(); worldRotate(THIGH[n], 0, -sway * 0.04, -sway * 0.022 * 0); }
  worldRotate(BSP, cur.spine.x + br * 0.006 + LY.sx, cur.spine.y, cur.spine.z + LY.sz); BSP.updateMatrixWorld(true);
  worldRotate(BCH, cur.chest.x - br * (0.01 + 0.006 * LY.exhale) + LY.cx, cur.chest.y + LY.cy, cur.chest.z + LY.cz); BCH.updateMatrixWorld(true);
  worldRotate(BNK, cur.head.x * 0.35 + cur.look.x * 0.4, cur.head.y * 0.35 + cur.look.y * 0.4, cur.head.z * 0.3); BNK.updateMatrixWorld(true);
  worldRotate(BHD, cur.head.x * 0.65 + cur.look.x * 0.6 + Math.sin(t * 0.9) * 0.012, cur.head.y * 0.65 + cur.look.y * 0.6 + Math.sin(t * 0.6) * 0.025 + LY.hy, cur.head.z * 0.7 + LY.hz); BHD.updateMatrixWorld(true);
  if (LY.hx) { worldRotate(BHD, cur.head.x * 0.65 + cur.look.x * 0.6 + Math.sin(t * 0.9) * 0.012 + LY.hx, cur.head.y * 0.65 + cur.look.y * 0.6 + Math.sin(t * 0.6) * 0.025 + LY.hy, cur.head.z * 0.7 + LY.hz); BHD.updateMatrixWorld(true); }
  for (const n of ['L', 'R']) if (CLAV[n]) { const s_ = (n === 'L' ? 1 : -1) * ((LY.shrug || 0) + ((n === 'R' ? LY.shrugR : 0) || 0)); worldRotate(CLAV[n], 0, 0, s_ * 0.14); CLAV[n].updateMatrixWorld(true); }   // shrug: clavicles lift
  // arms
  for (const n of ['L', 'R']) {
    let tg = pose[n];
    if (pose.wave && n === 'R') tg = {...tg, w: [tg.w[0] + Math.sin(t * 8) * 0.05, tg.w[1] + Math.abs(Math.cos(t * 8)) * 0.01, tg.w[2]]};
    if (poseName === 'speak' && n === 'R') tg = {...tg, w: [tg.w[0] + Math.sin(t * 2.3) * 0.02, tg.w[1] + Math.sin(t * 3.1) * 0.025, tg.w[2]]};
    { const a = LY.arm || 0, f = LY.armFlare || 0, sgn = n === 'L' ? 1 : -1;      // momentum arm swing, balance flare
      let w = [tg.w[0] + sgn * f * 0.12, tg.w[1] + (a > 0 ? a * 0.36 : -a * 0.05), tg.w[2] + (a > 0 ? a * 0.2 : a * 0.17)];
      if (n === 'R' && LY.hairTouch > 0.001) { const hp = REST.get(BHD).p, k = LY.hairTouch, goal = [hp.x - 0.085, hp.y - 0.01, hp.z + 0.05];   // brush near the bangs/temple
        w = w.map((v, i) => v + (goal[i] - v) * k); tg = {...tg, pole: tg.pole.map((v, i) => v + ([hp.x - 0.4, hp.y - 0.3, hp.z - 0.2][i] - v) * k)}; }
      tg = {...tg, w}; }
    solveArm(n, tg); const A = ARM[n]; A.cu.slerp(A.tu, k); A.cf.slerp(A.tf, k);
    A.U.quaternion.copy(A.cu); A.F.quaternion.copy(A.cf);
    A.twA += (A.twT - A.twA) * k; if (A.Tw) A.Tw.quaternion.copy(A.twLq).multiply(_q2.setFromAxisAngle(V3(0, 1, 0), A.twA));
    // relaxed hand: slight wrist flexion and a gentle natural finger curl (more toward the pinky)
    const H = HAND[n];
    if (H.wrist) H.wrist.quaternion.copy(H.wristLq).multiply(_q2.setFromAxisAngle(V3(1, 0, 0), HANDPOSE.wrist)).multiply(_q.setFromAxisAngle(V3(0, 0, 1), (n === 'R' ? -1 : 1) * HANDPOSE.dev));
    for (const f of H.fingers) f.b.quaternion.copy(f.lq).multiply(_q2.setFromAxisAngle(V3(1, 0, 0), f.curl * HANDPOSE.curl));
  }
  // twirl
  root.rotation.y = turntable(dt) + (LY.yaw || 0); root.position.y = LY.lift || 0;
  if (twirlT >= 0) {
    twirlT += dt / 1.35; const e = twirlT < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * twirlT) : 1;
    root.rotation.y = yawNow + e * Math.PI * 2; root.position.y = Math.sin(Math.PI * clamp(twirlT, 0, 1)) * 0.05;
    if (twirlT >= 1.25) { root.rotation.y = yawNow; root.position.y = 0; twirlT = -1; setPose(prevPose); }
  }
  actStep(dt);
  if (LEGIK && !(ACT.name === 'backflip' || ACT.name === 'frontflip')) { root.updateMatrixWorld(true); LEGIK.solve(LY.feet); }   // feet stay planted / roll onto the balls
  if (LY.wink && !(face.wink > 0.1)) face.wink = 1;
  // face: blend toward the active expression
  const ex = EXPRS[EXPRESSION.preset === 'auto' ? POSE_EXPR[poseName] : EXPRESSION.preset] || EXPRS.idle, F = ex;
  face.blinkT -= dt; if (EXPRESSION.blink && face.blinkT < 0 && face.blinkPh < 0) { face.blinkPh = 0; const dbl = !face.dbl && Math.random() < 0.18; face.dbl = dbl; face.blinkT = dbl ? 0.32 : 2.5 + Math.random() * 3; }
  if (face.blinkPh >= 0) { face.blinkPh += dt / 0.17; face.blink = Math.sin(Math.min(1, face.blinkPh) * Math.PI); if (face.blinkPh >= 1) { face.blinkPh = -1; face.blink = 0; } }
  face.funnelT = 0; if (VOICE.speaking) { const lv = VOICE.levels(); face.talkTarget = Math.min(0.5, lv.level * 0.55); face.vowel = lv.mid; face.funnelT = lv.round || 0; }   // audio-reactive lip-sync
  else if (F.talk || SPEECH.on) { face.talkT -= dt; if (face.talkT < 0) { face.talkTarget = Math.random() < 0.25 ? 0 : 0.12 + Math.random() * 0.42; face.talkT = 0.07 + Math.random() * 0.12; } face.vowel = 0; } else { face.talkTarget = 0; face.vowel = 0; }
  face.talk += (face.talkTarget - face.talk) * Math.min(1, dt * 16);
  face.w = face.w || {};
  const kr = Math.min(1, dt * 5);
  for (const m of ['smile', 'jawOpen', 'squint', 'kiss', 'browUp', 'browDown', 'upperLipUp', 'lowerLipDown', 'mouthWide', 'eyesWide', 'lids', 'smirk', 'eyeSqL', 'eyeSqR', 'browOuterL', 'browOuterR', 'frown', 'pucker', 'eyeWide', 'soft']) face.w[m] = (face.w[m] || 0) + ((F[m] || 0) - (face.w[m] || 0)) * kr;
  if (face.pokeT > 0) { face.pokeT -= dt; W_s(face.pokeT); }
  const BRATE = {flirty: 1, happy: 1.3, sad: 0.68, seduced: 0.85, empathy: 0.92, sympathy: 0.78, lingerie: 0.9}[F.mood] || 1;
  face.bph = (face.bph || 0) + dt * 1.53 * BRATE;
  { const w = face.w, sm = Math.max(w.smile || 0, 0);          // composure clamp
    w.smile = Math.min(sm, 0.8); w.smirk = Math.min(w.smirk || 0, 0.55, 0.95 - w.smile);
    w.mouthWide = Math.min(w.mouthWide || 0, Math.max(0, 0.5 - w.smile * 0.55));
    w.upperLipUp = Math.min(w.upperLipUp || 0, 0.3 - w.smile * 0.12);
    w.jawOpen = Math.min(w.jawOpen || 0, 0.12); w.lids = Math.min(w.lids || 0, 0.5); }
  const W_ = face.w, breath = Math.sin(face.bph) * 0.5 + 0.5;
  setFace('smile', W_.smile); setFace('squint', W_.squint); setMorph('browDown', W_.browDown); setMorph('mouthWide', W_.mouthWide); setMorph('eyesWide', W_.eyesWide);
  setMorph('jawOpen', Math.min(1, W_.jawOpen + face.talk + breath * 0.015 * EXPRESSION.breathing));
  setFace('kiss', W_.kiss + (VOICE.speaking ? (face.vowel || 0) * 0.35 * face.talk * 2 : (F.talk || SPEECH.on) ? Math.max(0, Math.sin(t * 5.3)) * face.talk * 0.6 : 0)); setFace('browUp', W_.browUp + face.talk * 0.15);
  setMorph('upperLipUp', Math.min(0.42, W_.upperLipUp + face.talk * (0.4 - W_.smile * 0.25))); setMorph('lowerLipDown', W_.lowerLipDown + face.talk * 0.3);
  if (W_.smirk) setMorph('mouthSmileLeft', clamp(W_.smile + W_.smirk, 0, 1));
  // layered asymmetric channels
  const flirtPulse = F.mood === 'flirty' ? Math.pow(Math.max(0, Math.sin(t * 1.55)), 10) : 0;      // brief lip-bite / pucker pulse
  face.funnel = (face.funnel || 0) + ((face.funnelT || 0) - (face.funnel || 0)) * Math.min(1, dt * 18);   // 'oo' / 'oh' vowels round the lips
  setMorph('mouthPucker', clamp(W_.pucker + flirtPulse * 0.45 + face.funnel * 0.55, 0, 1)); setMorph('lowerLipDown', W_.lowerLipDown + face.talk * 0.3 - flirtPulse * 0.1);
  setMorph('smileSoft', Math.min(1, W_.soft || 0));
  { const open = Math.max(0, (W_.jawOpen || 0) - 0.04) + face.talk * 1.4 + (F.mood === 'seduced' ? breath * 0.05 : 0) + (W_.upperLipUp || 0) * 0.6 + (W_.pucker || 0) * 0.5;   // lips sealed at rest,
    face.mclose = (face.mclose ?? 0.9) + ((0.9 * (1 - Math.min(1, open * 7))) - (face.mclose ?? 0.9)) * Math.min(1, dt * 14); setMorph('mouthClose', face.mclose); }   // relaxed smoothly when she talks
  setMorph('browOuterUpLeft', W_.browOuterL); setMorph('browOuterUpRight', W_.browOuterR);
  setMorph('eyeSquintLeft', W_.eyeSqL); setMorph('eyeSquintRight', W_.eyeSqR);
  setMorph('mouthFrownLeft', W_.frown); setMorph('mouthFrownRight', W_.frown * 0.9);
  setMorph('eyeWideLeft', W_.eyeWide); setMorph('eyeWideRight', W_.eyeWide);
  const nostril = breath * 0.07 * EXPRESSION.breathing * (1 - Math.min(1, W_.smile * 1.2 + (W_.soft || 0) * 0.8));                                            // breathing nostril flare
  setMorph('noseSneerLeft', nostril); setMorph('noseSneerRight', nostril);
  if (F.mood === 'seduced') setMorph('jawOpen', Math.min(1, W_.jawOpen + face.talk + breath * 0.05));  // slow parted-lip breath
  faceLight.color.lerp(C(F.mood === 'seduced' ? '#ffb4b8' : '#fff4f8'), Math.min(1, dt));            // warmer blush response
  const bl = clamp(face.blink + W_.squint * 0.25 + (W_.lids || 0), 0, 1); face.wink = Math.max(0, (face.wink || 0) - dt * 3.2);
  setFace('blinkL', clamp(bl + Math.sin(Math.min(1, face.wink) * Math.PI) * 1.0, 0, 1)); setFace('blinkR', bl);
  // micro-saccades: small random eye darts every 0.4–1.8 s
  face.sacT = (face.sacT ?? 0) - dt; if (face.sacT < 0) { const dart = F.mood === 'flirty' && Math.random() < 0.22; face.sacT = dart ? 0.45 : 0.4 + Math.random() * 1.4; face.sx = EXPRESSION.saccades ? (dart ? (Math.random() < 0.5 ? -1 : 1) * 0.22 : (Math.random() - 0.5) * 0.06) : 0; face.sy = EXPRESSION.saccades ? (dart ? -0.06 : (Math.random() - 0.5) * 0.04) : 0; }
  // eyes look at the camera (or up when thinking)
  const ew = REST.get(EYE.L).p.clone().add(REST.get(EYE.R).p).multiplyScalar(0.5);
  const dl = gazePoint().sub(root.localToWorld(ew.clone())).applyQuaternion(BHD.getWorldQuaternion(new T.Quaternion()).multiply(REST.get(BHD).q.clone().invert()).invert());
  let ex2 = clamp(Math.atan2(dl.x, dl.z), -0.35, 0.35) + (face.sx || 0), ey = clamp(Math.atan2(dl.y, Math.hypot(dl.x, dl.z)), -0.25, 0.25) + (face.sy || 0);
  if (dl.z < 0.1) { ex2 = 0; ey = 0; } if (F.lookUp) { ey = 0.32; ex2 *= 0.3; } if (F.lookDown) { ey = -0.2; ex2 *= 0.4; }
  face.eyeX += (ex2 - face.eyeX) * Math.min(1, dt * 10); face.eyeY += (ey - face.eyeY) * Math.min(1, dt * 10);
  for (const n of ['L', 'R']) { EYE[n].updateMatrixWorld(); worldRotate(EYE[n], -face.eyeY, face.eyeX, 0); }
  if (MOODENG) MOODENG.update(dt);
  bodyTick(dt); camFocusTick(dt); contactTick();
  root.updateMatrixWorld(true);
  fixedSteps('body', dt, h => { for (const sp of SPRINGS) sp.update(h); });
  root.updateMatrixWorld(true);
  { const M_ = MOODS[MOOD.name], kk = Math.min(1, dt * 2); key.color.lerp(C(M_.key), kk); rimP.intensity += (M_.rimP * Math.PI - rimP.intensity) * kk; rimC.intensity += (M_.rimC * Math.PI - rimC.intensity) * kk;
    // Flirty: slow-breathing crimson -> neon pink -> electric blue -> deep purple on the two opposing rims and the fill bounce.
    // The frontal key stays neutral so the face, eyes and catchlights never wash out.
    const fl = MOOD.name === 'flirty', ck = Math.min(1, dt * 1.5);
    if (fl && FLIRT_LIGHT.cycle) FLIRT_LIGHT.phase = (FLIRT_LIGHT.phase + dt * 0.07 * FLIRT_LIGHT.speed) % 1;
    const breathe = 0.85 + 0.15 * Math.sin(t * 0.9 * FLIRT_LIGHT.speed);
    if (fl) {
      const a = flirtPal(FLIRT_LIGHT.phase), b = flirtPal(FLIRT_LIGHT.phase + 0.5);
      rimP.color.lerp(a, ck); rimC.color.lerp(b, ck); fill.color.lerp(a.clone().lerp(b, 0.5).lerp(C('#ffffff'), 0.55), ck);
      rimP.intensity *= breathe; rimC.intensity = rimC.intensity * 0.6 + (2.0 * Math.PI * breathe) * 0.4 * ck + rimC.intensity * 0.4 * (1 - ck);
      key.color.lerp(C('#fff1ea'), ck);
    } else { const rc = M_.rims || ['#ff3fb0', '#3fd8ff']; rimP.color.lerp(C(rc[0]), ck); rimC.color.lerp(C(rc[1]), ck); fill.color.lerp(C(M_.rims ? '#ffe2d2' : '#ffc6dc'), ck); }
    UNI.rimCol.value.copy(rimP.color); }
  phonesS += ((pose.phones ? 1 : 0) - phonesS) * Math.min(1, dt * 8);
  if (phones) { phones.visible = phonesS > 0.02; phones.scale.setScalar(Math.max(0.001, phonesS)); }
}

/* =================================================================== body secondary motion: spring bones */
// Each spring bone tracks a virtual tip point with a damped spring. The lag between the animated tip and the
// simulated tip becomes a small extra rotation, clamped to a few degrees so it always stays anatomical.
class SpringBone {
  constructor(b, len, maxDeg, gain) {
    this.b = b; this.len = len; this.max = maxDeg * Math.PI / 180; this.gain = gain;
    this.p = V3(); this.v = V3(); this.init = false; this.lq = REST.get(b).lq.clone();
  }
  update(dt) {
    const b = this.b; b.quaternion.copy(this.lq); b.updateMatrixWorld(true);
    const head = V3().setFromMatrixPosition(b.matrixWorld), axis = V3(0, 1, 0).transformDirection(b.matrixWorld);
    const goal = head.clone().addScaledVector(axis, this.len);
    if (!this.init) { this.p.copy(goal); this.init = true; return; }
    const st = PHYS.body.stiff * 260 * this.gain, dm = 2 * Math.sqrt(st) * (0.25 + PHYS.body.damp);
    const a = goal.clone().sub(this.p).multiplyScalar(st).addScaledVector(this.v, -dm);
    a.y -= 9.8 * PHYS.gravity * 0.15;
    this.v.addScaledVector(a, dt); this.p.addScaledVector(this.v, dt);
    // constrain to the anatomical cone and to the bone length
    const dir = this.p.clone().sub(head).normalize(); let ang = axis.angleTo(dir);
    const lim = this.max * Math.min(1.5, PHYS.body.intensity) * (this.mid ? PHYS.chest : PHYS.hips);
    if (ang > lim) { const q = new T.Quaternion().setFromUnitVectors(axis, dir); const w = lim / ang; q.slerp(new T.Quaternion(), 1 - w); dir.copy(axis).applyQuaternion(q); ang = lim; }
    this.p.copy(head).addScaledVector(dir, this.len);
    if (this.mid) {   // centre-plane boundary: the two sides may press softly together but never pass the sternum line
      const n = V3(1, 0, 0).transformDirection(root.matrixWorld), side = Math.sign(goal.clone().sub(head).dot(n)) || 1;
      const inward = -side * this.p.clone().sub(goal).dot(n), soft = 0.0015;
      if (inward > soft) {
        this.p.addScaledVector(n, side * (inward - soft));
        const vin = -side * this.v.dot(n); if (vin > 0) this.v.addScaledVector(n, side * vin * 1.0);
        dir.copy(this.p).sub(head).normalize(); this.p.copy(head).addScaledVector(dir, this.len);
      }
    }
    if (PHYS.body.intensity <= 0.001) return;
    const qw = new T.Quaternion().setFromUnitVectors(axis, dir);
    const pq = b.parent.getWorldQuaternion(new T.Quaternion()), bw = pq.clone().multiply(this.lq);
    b.quaternion.copy(pq.invert().multiply(qw).multiply(bw));
  }
}
const SPRINGS = [];
for (const n of ['breast_L', 'breast_R']) { const b = bone(n); if (b) { const sp = new SpringBone(b, 0.09, 4, 1.0); sp.mid = true; SPRINGS.push(sp); } }
for (const n of ['thigh_jiggle_L', 'thigh_jiggle_R']) { const b = bone(n); if (b) SPRINGS.push(new SpringBone(b, 0.06, 3, 1.2)); }
// thighs: point springs whose lag (≤ 3 mm) displaces the inner/outer thigh in the skin shader
const THJ = ['L', 'R'].map(n => ({n, b: bone('upperleg02.' + n), k: bone('lowerleg01.' + n), p: V3(), v: V3(), init: false}));
const _inv = new T.Quaternion();
function thighSprings(dt) {
  for (const s of THJ) {
    const goal = V3().setFromMatrixPosition(s.b.matrixWorld).lerp(V3().setFromMatrixPosition(s.k.matrixWorld), 0.35);
    if (!s.init) { s.p.copy(goal); s.init = true; }
    const st = PHYS.body.stiff * 320, dm = 2 * Math.sqrt(st) * (0.25 + PHYS.body.damp);
    const a = goal.clone().sub(s.p).multiplyScalar(st).addScaledVector(s.v, -dm); a.y -= 9.8 * PHYS.gravity * 0.1;
    s.v.addScaledVector(a, dt); s.p.addScaledVector(s.v, dt);
    const off = s.p.clone().sub(goal), lim = 0.003 * Math.min(1.5, PHYS.body.intensity) * PHYS.hips;
    if (off.length() > lim) { off.setLength(lim); s.p.copy(goal).add(off); }
    // into the bind (rest) frame of the thigh so skinning carries it along
    s.b.getWorldQuaternion(_inv); _inv.multiply(REST.get(s.b).q.clone().invert()).invert();
    (s.n === 'L' ? UNI.thighJL : UNI.thighJR).value.copy(off.applyQuaternion(_inv));
  }
}

/* =================================================================== turntable: drag spins NOVA herself */
// Horizontal drag rotates the character with real angular velocity (so hair, skirt and chains feel the
// acceleration); vertical drag tilts the camera; pinch / wheel zooms. Release lets her coast to a stop.
const TURN = {yaw: 0, vel: 0, drag: false, lx: 0, ly: 0, lt: 0};
window.__TURN = TURN;
controls.enableRotate = false;
const sph = new T.Spherical();
function camPitch(dy) {
  const off = camera.position.clone().sub(controls.target); sph.setFromVector3(off);
  sph.phi = clamp(sph.phi + dy, 0.25, controls.maxPolarAngle); off.setFromSpherical(sph); camera.position.copy(controls.target).add(off);
}
const cv = renderer.domElement, ptrs = new Map();
cv.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, e); if (ptrs.size === 1) { TURN.drag = true; TURN.lx = e.clientX; TURN.ly = e.clientY; TURN.lt = performance.now(); } else TURN.drag = false; });
addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e);
  if (!TURN.drag || ptrs.size > 1) return;
  const now = performance.now(), dt = Math.max(1, now - TURN.lt) / 1000, dx = e.clientX - TURN.lx, dy = e.clientY - TURN.ly;
  const dyaw = dx / Math.max(320, cv.clientWidth) * Math.PI * 1.6 * PHYS.sensitivity;
  TURN.yaw += dyaw; TURN.vel = TURN.vel * 0.5 + (dyaw / dt) * 0.5;
  camPitch(-dy / Math.max(320, cv.clientHeight) * 2.2);
  TURN.lx = e.clientX; TURN.ly = e.clientY; TURN.lt = now;
});
const endPtr = e => { ptrs.delete(e.pointerId); if (!ptrs.size) TURN.drag = false; };
addEventListener('pointerup', endPtr); addEventListener('pointercancel', endPtr);
let yawNow = 0;
function turntable(dt) {
  if (!TURN.drag) { TURN.yaw += TURN.vel * dt; TURN.vel *= Math.exp(-dt * 2.2); if (Math.abs(TURN.vel) < 0.01) TURN.vel = 0; if (controls.autoRotate) TURN.yaw += dt * 0.5; }
  // the body follows the target yaw through a critically damped spring → smooth acceleration
  const k = 1 - Math.exp(-dt * 14); yawNow += (TURN.yaw - yawNow) * k;
  return yawNow;
}

/* =================================================================== environment */
const QUALITY = {lite: {dpr: 1, bloom: false, reflect: false, shadow: 1024}, hd: {dpr: 2, bloom: true, reflect: true, shadow: 2048}, ultra: {dpr: 2, bloom: true, reflect: true, shadow: 4096}};
let quality = 'hd';
const reflShader = {
  uniforms: {color: {value: null}, tDiffuse: {value: null}, textureMatrix: {value: null}, uTime: UNI.time},
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float uTime; varying vec4 vUv; varying vec3 vW;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){ vec2 p = vW.xz; float wet = smoothstep(0.35, 0.7, n(p * 1.3) * 0.6 + n(p * 4.0) * 0.4);
      vec4 uv = vUv; uv.xy += (vec2(n(p * 9.0), n(p * 9.0 + 7.0)) - 0.5) * (0.035 - 0.025 * wet) * uv.w;
      vec3 refl = texture2DProj(tDiffuse, uv).rgb;
      float tiles = smoothstep(0.0, 0.02, abs(fract(p.x * 1.25) - 0.5) - 0.48) + smoothstep(0.0, 0.02, abs(fract(p.y * 1.25) - 0.5) - 0.48);
      vec3 base = vec3(0.012, 0.008, 0.03) * (0.8 + 0.4 * n(p * 3.0)) + vec3(0.02, 0.01, 0.05) * tiles;
      vec3 col = base + refl * mix(0.28, 0.78, wet) * (1.0 - smoothstep(4.0, 14.0, length(p)));
      gl_FragColor = linearToOutputTexel(vec4(col, 1.0)); }`,
};
const groundGeo = new T.PlaneGeometry(40, 40);
let reflector = null;
const groundPlain = new T.Mesh(groundGeo, new T.MeshPhysicalMaterial({color: C('#0c0820'), roughness: 0.18, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1}));
groundPlain.rotation.x = -Math.PI / 2; scene.add(groundPlain);
function setReflect(on) {
  if (on && !reflector && T.Reflector) {
    const s = Math.min(1, 1024 / Math.max(innerWidth, innerHeight)), dp = Math.min(2, devicePixelRatio);
    reflector = new T.Reflector(groundGeo, {textureWidth: innerWidth * s * dp, textureHeight: innerHeight * s * dp, color: 0xffffff, shader: reflShader, clipBias: 0.003});
    reflector.rotation.x = -Math.PI / 2; scene.add(reflector);
  }
  if (reflector) reflector.visible = on; groundPlain.visible = !(on && reflector);
}
const shadowCatcher = new T.Mesh(new T.PlaneGeometry(6, 6), new T.ShadowMaterial({opacity: 0.55}));
shadowCatcher.rotation.x = -Math.PI / 2; shadowCatcher.position.y = 0.002; shadowCatcher.receiveShadow = true; scene.add(shadowCatcher);
const ringA = new T.Mesh(new T.RingGeometry(0.62, 0.635, 96), new T.MeshBasicMaterial({color: C('#ff4fc0'), toneMapped: false})); ringA.rotation.x = -Math.PI / 2; ringA.position.y = 0.004; scene.add(ringA);
const ringB = new T.Mesh(new T.RingGeometry(0.7, 0.705, 96), new T.MeshBasicMaterial({color: C('#5ae8ff').multiplyScalar(1.6), toneMapped: false})); ringB.rotation.x = -Math.PI / 2; ringB.position.y = 0.004; scene.add(ringB);
{
  const rm = new T.MeshPhysicalMaterial({color: C('#231a3e'), roughness: 0.35, metalness: 0.7});
  for (let i = -7; i <= 7; i++) { const p = new T.Mesh(new T.BoxGeometry(0.05, 1.05, 0.05), rm); p.position.set(i * 0.7, 0.525, -2.6); scene.add(p); }
  const tp = new T.Mesh(new T.BoxGeometry(10, 0.05, 0.07), rm); tp.position.set(0, 1.05, -2.6); scene.add(tp);
  const md = new T.Mesh(new T.BoxGeometry(10, 0.03, 0.04), rm); md.position.set(0, 0.55, -2.6); scene.add(md);
  const led = new T.Mesh(new T.BoxGeometry(10, 0.008, 0.01), neonPink); led.position.set(0, 1.025, -2.56); scene.add(led);
  const c = mkCanvas(128, 256), g = c.getContext('2d'); g.fillStyle = '#0c0922'; g.fillRect(0, 0, 128, 256);
  for (let y = 4; y < 256; y += 8) for (let x = 4; x < 128; x += 8) { const r = rnd(); if (r < 0.3) { g.fillStyle = r < 0.07 ? '#ff5ec4' : r < 0.14 ? '#5ed8ff' : r < 0.2 ? '#ffd2f0' : '#9d86ff'; g.fillRect(x, y, 4, 4); } }
  const wt = canvasTex(c); wt.wrapS = wt.wrapT = T.RepeatWrapping;
  for (let i = 0; i < 60; i++) {
    const a = Math.PI + (rnd() - 0.5) * Math.PI * 1.7, d = 7.5 + rnd() * 9, h = 3 + rnd() * 12, w = 0.9 + rnd() * 1.8;
    const t = wt.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(w)), Math.max(1, Math.round(h / 2)));
    const m = new T.Mesh(new T.BoxGeometry(w, h, w), new T.MeshBasicMaterial({map: t, color: new T.Color(0.75, 0.7, 1.0)})); m.position.set(Math.sin(a) * d, h / 2, Math.cos(a) * d); m.lookAt(0, h / 2, 0); scene.add(m);
  }
}
function sign(lines, w, h, x, y, z, ry, color) {
  const c = mkCanvas(Math.round(w * 400), Math.round(h * 400)), g = c.getContext('2d'), W = c.width, H = c.height;
  g.fillStyle = 'rgba(14,6,30,0.92)'; g.fillRect(0, 0, W, H); g.strokeStyle = color; g.lineWidth = 12; g.shadowColor = color; g.shadowBlur = 24; g.strokeRect(14, 14, W - 28, H - 28);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [txt, size, wt, fam, yy, col] of lines) { g.font = wt + ' ' + size + 'px ' + fam; g.fillStyle = col || color; g.fillText(txt, W / 2, H * yy); }
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({map: canvasTex(c), side: T.DoubleSide, fog: false, toneMapped: false, color: new T.Color(1.25, 1.25, 1.25)}));
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
}
function buildSigns() {
  const OR = 'Orbitron, sans-serif', JP = '"Noto Sans JP", sans-serif';
  sign([['NOVA AI', 150, 800, OR, 0.3], ['YOUR INTELLIGENCE', 52, 600, OR, 0.58, '#7ef0ff'], ['OUR PURPOSE', 52, 600, OR, 0.72, '#7ef0ff']], 2.2, 1.5, -2.8, 3.0, -3.8, 0.45, '#ff4fd0');
  sign([['N', 110, 800, OR, 0.12], ['O', 110, 800, OR, 0.27], ['V', 110, 800, OR, 0.42], ['A', 110, 800, OR, 0.57], ['AI', 100, 800, OR, 0.75], ['SYNC · LEARN', 26, 600, OR, 0.9, '#f0c8ff']], 0.8, 3.0, 3.0, 2.7, -3.6, -0.5, '#d65bff');
  sign([['未来は', 110, 700, JP, 0.3], ['ここにある', 90, 700, JP, 0.7]], 1.6, 1.0, -0.5, 3.6, -5.2, 0, '#ff5fa2');
  sign([['サイバー未来都市', 50, 700, JP, 0.38], ['2077', 100, 800, OR, 0.72]], 1.8, 1.0, 3.7, 1.4, -1.6, -1.0, '#ff4fd0');
}
const DROPS = 900, rainPos = new Float32Array(DROPS * 6), drops = [];
for (let i = 0; i < DROPS; i++) drops.push([(rnd() - 0.5) * 14, rnd() * 8, (rnd() - 0.5) * 14, 6 + rnd() * 3]);
const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3).setUsage(T.DynamicDrawUsage));
const rain = new T.LineSegments(rainGeo, new T.LineBasicMaterial({color: C('#c7b8ff'), transparent: true, opacity: 0.3})); rain.frustumCulled = false; scene.add(rain);

/* =================================================================== post-processing & quality */
let composer = null;
function buildComposer() {
  const size = renderer.getDrawingBufferSize(new T.Vector2());
  const rt = new T.WebGLRenderTarget(size.x, size.y, {type: T.HalfFloatType, samples: 4});
  composer = new T.EffectComposer(renderer, rt);
  composer.addPass(new T.RenderPass(scene, camera));
  composer.addPass(new T.UnrealBloomPass(new T.Vector2(size.x / 2, size.y / 2), 0.16, 0.35, 2.4));
  composer.addPass(new T.OutputPass());   // tone mapping + sRGB
}
function applyQuality(q) {
  quality = q; const Q = QUALITY[q]; let dpr = Math.min(devicePixelRatio || 1, Q.dpr);
  if (q === 'ultra') { const css = stage.clientWidth * stage.clientHeight; dpr = Math.min(Math.max(devicePixelRatio, 1) * 1.5, Math.sqrt(3840 * 2160 / Math.max(1, css)), 2); load4k(); }
  renderer.setPixelRatio(dpr);
  key.shadow.mapSize.set(Q.shadow, Q.shadow); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
  setReflect(Q.reflect); resize(); if (Q.bloom && !composer) buildComposer();
  if ($('qual')) $('qual').textContent = {lite: 'Quality: Lite', hd: 'Quality: HD', ultra: 'Quality: HD'}[q];
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 40 : 30;
  // on wide screens the menu card sits on the left, so frame NOVA a little to the right while it is open
  const inMenu = document.body.classList.contains('menu') && !renderer.xr.isPresenting;
  if (inMenu && w >= 900 && h >= 600 && w > h) camera.setViewOffset(w, h, -w * 0.15, 0, w, h);   // laptop: card on the left
  else if (inMenu && w > h && h <= 520) camera.setViewOffset(w, h, w * 0.22, 0, w, h);   // phone landscape: card on the right
  else if (!inMenu && document.body.classList.contains('drawer-open') && w >= 768) camera.setViewOffset(w, h, (w > 1024 ? 380 : 352) / 2, 0, w, h);   // keep NOVA centred beside the drawer
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  if (composer) { const s = renderer.getDrawingBufferSize(new T.Vector2()); composer.setSize(s.x, s.y); }
}
new ResizeObserver(() => resize()).observe(stage);

/* =================================================================== loop */
const timer = new T.Timer(); timer.connect(document);
let t = 0, slow = 0, userQuality = false, frames = 0;
function frame(now) {
  timer.update(now); const dt = Math.min(1 / 30, timer.getDelta() || 1 / 60); t += dt; UNI.time.value = t;
  animate(t, dt);
  root.updateMatrixWorld(true); updateDeltas();
  for (const c of ALLCOL) c.update();
  stepSprings(dt);
  updateLinks();
  UNI.keyDir.value.copy(key.position).sub(key.target.position).normalize().transformDirection(camera.matrixWorldInverse);
  UNI.rimDir.value.copy(rimP.position).sub(V3(0, 1.1, 0)).normalize().transformDirection(camera.matrixWorldInverse);
  for (let i = 0; i < DROPS; i++) { const d = drops[i]; d[1] -= d[3] * dt; if (d[1] < 0) d[1] += 8; rainPos.set([d[0], d[1], d[2], d[0] + 0.012, d[1] + 0.2, d[2]], i * 6); }
  rainGeo.attributes.position.needsUpdate = true;
  ringA.material.color.copy(C('#ff4fc0')).multiplyScalar(1.8 + Math.sin(t * 2) * 0.5);
  controls.update(); camera.updateMatrixWorld();
  arFrame();
  if (QUALITY[quality].bloom && composer && MODE.ar === 'off' && !renderer.xr.isPresenting) composer.render(); else renderer.render(scene, camera);
  frames++;
  if (!userQuality && frames > 90) { slow = slow * 0.95 + (dt > 0.034 ? 1 : 0) * 0.05; if (slow > 0.6 && quality !== 'lite') { applyQuality(quality === 'ultra' ? 'hd' : 'lite'); slow = 0; frames = 0; } }
}
// tuning panel (lil-gui): stiffness, damping, gravity response and intensity per system
const gui = new GUI({title: 'NOVA physics', container: $('tuner')});
const DEF = JSON.parse(JSON.stringify(PHYS));
for (const [k, label, dmax] of [['hair', 'Hair', 0.15], ['cloth', 'Clothing (skirt hem)', 0.15], ['acc', 'Accessories (waist chains / ID tag / necklace)', 0.15], ['body', 'Bust / body jiggle', 1.5]]) {
  const f = gui.addFolder(label);
  f.add(PHYS[k], 'intensity', 0, 2, 0.05).name('Intensity');
  f.add(PHYS[k], 'stiff', 0.2, 3, 0.05).name('Stiffness');
  f.add(PHYS[k], 'damp', 0.005, dmax, 0.005).name('Damping');
  if (k !== 'hair') f.close();
}
const ef = gui.addFolder('Expressions');
ef.add(EXPRESSION, 'preset', {'Idle': 'idle', 'Flirty': 'flirty', 'Happy': 'happy', 'Sad': 'sad', 'Seduced': 'seduced', 'Best smile': 'best', 'Speak': 'speak', 'Think': 'think'}).name('Expression').listen();
ef.add(EXPRESSION, 'blink').name('Auto-blink'); ef.add(EXPRESSION, 'saccades').name('Eye micro-movements'); ef.add(EXPRESSION, 'breathing', 0, 2, 0.05).name('Breathing');
const hf = gui.addFolder('Hands'); hf.add(HANDPOSE, 'curl', 0, 3, 0.05).name('Finger curl'); hf.add(HANDPOSE, 'wrist', -0.8, 0.8, 0.01).name('Wrist bend'); hf.close();
const w = gui.addFolder('World');
w.add(PHYS, 'gravity', 0, 2, 0.05).name('Gravity'); w.add(PHYS, 'sensitivity', 0.3, 2.5, 0.05).name('Drag sensitivity');
gui.add({reset() { const d = JSON.parse(JSON.stringify(DEF)); for (const k of Object.keys(d)) { if (typeof d[k] === 'object') Object.assign(PHYS[k], d[k]); else PHYS[k] = d[k]; } gui.controllersRecursive().forEach(c => c.updateDisplay()); }}, 'reset').name('Reset physics');
window.__nova = {MOOD, setMood, say, react, GAZE, poke, HANDPOSE, ARM, CHAINS, SPRINGS, timer, renderer, scene, PHYS, TURN, EXPRESSION, setPose, applyQuality, frame, camera, controls, setMorph, face};

/* =================================================================== AR camera mode, WebXR, speech, object commentary */
const MODE = {ar: 'off', facing: 'user'}; window.__nova.MODE = MODE;          // 'off' (studio) | 'camera' (phone camera behind the canvas) | 'xr' (WebXR immersive AR)
const video = $('cam');
const envObjects = () => scene.children.filter(o => o !== root && !o.isLight && o !== shadowCatcher && o !== key.target && o !== rimP.target && o !== rimC.target);
function setStudio(on) {
  for (const o of envObjects()) o.visible = on;
  if (on) setReflect(QUALITY[quality].reflect);
  scene.background = on ? BG : null; scene.fog = on ? new T.Fog(BG, 7, 24) : null;
  if (on && composer) { const sz = renderer.getDrawingBufferSize(new T.Vector2()); composer.setSize(sz.x, sz.y); }
  shadowCatcher.material.opacity = 0.55; shadowCatcher.visible = on;   // no ground shadow over the real camera image
  document.body.classList.toggle('ar', !on);
}
async function openCamera(facing) {
  const old = video.srcObject; if (old) old.getTracks().forEach(t => t.stop());
  const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: facing}, width: {ideal: 1280}, height: {ideal: 720}}, audio: false});
  video.srcObject = stream; await video.play(); MODE.facing = facing;
  video.classList.toggle('mirror', facing === 'user');
}
async function toggleCamera() {
  if (MODE.ar === 'camera') { stopCamera(); return; }
  if (MODE.ar === 'observer') stopObserver();
  try {
    await openCamera('environment');
    MODE.ar = 'camera'; setStudio(false); $('arcam').classList.add('on'); $('arcam').textContent = 'Studio mode';
    camera.position.set(0, 1.25, 3.6); controls.target.set(0, 0.95, 0); controls.update();
    startDetection();
  } catch (e) { console.warn('camera unavailable', e); mediaProblem(e, 'camera', toggleCamera); }
}
function stopCamera() {
  const st = video.srcObject; if (st) st.getTracks().forEach(t => t.stop()); video.srcObject = null;
  video.pause(); MODE.ar = 'off'; setStudio(true); $('arcam').classList.remove('on'); $('arcam').textContent = 'AR camera';
  stopDetection(); resetView();
}
// WebXR immersive AR (Android Chrome): NOVA is placed on the floor 1.6 m in front of you
let xrPlaced = false;
if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-ar').then(ok => {
  if (!ok) return;
  const btn = ARButton.createButton(renderer, {optionalFeatures: ['local-floor', 'dom-overlay'], domOverlay: {root: $('overlay')}});
  btn.id = 'xrbtn'; btn.removeAttribute('style'); btn.className = 'tool'; $('xrslot').appendChild(btn);
}).catch(() => {});
renderer.xr.addEventListener('sessionstart', () => { if (MODE.ar === 'camera') stopCamera(); MODE.ar = 'xr'; xrPlaced = false; setStudio(false); });
renderer.xr.addEventListener('sessionend', () => { MODE.ar = 'off'; setStudio(true); resetView(); });
// put everything back exactly as the studio expects it: WebXR overwrites the camera's pose, projection and clip planes
function resetView() {
  root.position.set(0, 0, 0); root.updateMatrixWorld(true); shadowCatcher.position.set(0, 0.002, 0);
  TURN.yaw = 0; TURN.vel = 0; TURN.drag = false; yawNow = 0; xrPlaced = false;
  camera.near = 0.02; camera.far = 90; camera.zoom = 1; camera.scale.set(1, 1, 1); camera.matrixAutoUpdate = true;
  camera.position.copy(HOME.pos); controls.target.copy(HOME.target); controls.update();
  resize(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  GAZE.t = -99; GAZE.focus = null;
}
function arFrame() {
  if (MODE.ar === 'xr' && renderer.xr.isPresenting && !xrPlaced) {
    const xc = renderer.xr.getCamera(), p = V3().setFromMatrixPosition(xc.matrixWorld), d = V3(0, 0, -1).transformDirection(xc.matrixWorld); d.y = 0; d.normalize();
    root.position.copy(p).addScaledVector(d, 1.6); root.position.y = p.y > 1 ? 0 : p.y - 1.5;
    TURN.yaw = Math.atan2(p.x - root.position.x, p.z - root.position.z); TURN.vel = 0; xrPlaced = true;
  }
  if (MODE.ar === 'xr') shadowCatcher.position.set(root.position.x, root.position.y + 0.002, root.position.z);
}
// speech + subtitle bubble
const SPEECH = {on: false, muted: true, last: 0, voice: null};
function pickVoice() { const vs = speechSynthesis.getVoices(); SPEECH.voice = vs.find(v => /en-US/i.test(v.lang) && /samantha|ava|allison|susan|zira|aria|jenny|google us english|female/i.test(v.name)) || vs.find(v => /en-US/i.test(v.lang)) || vs.find(v => /samantha|female|zira|aria|jenny|google uk english female|karen|moira/i.test(v.name)) || vs.find(v => /^en/i.test(v.lang)) || null; }
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
let bubbleT = null;
function bubble(text) { const b = $('bubble'); if (CHAT.open) { b.classList.remove('show'); return; }   // the chat panel already shows (and announces) her words
  b.textContent = text; b.classList.add('show'); clearTimeout(bubbleT); bubbleT = setTimeout(() => b.classList.remove('show'), 4200); }
/* her voice: tiered neural TTS (ElevenLabs → OpenAI → best natural device voice) with real lip-sync levels */
const VOICE = new NovaVoice({
  onStart: () => { SPEECH.on = true; },
  onEnd: () => { SPEECH.on = false; },
  onError: (eng, msg) => { console.warn('voice', eng, msg); if (!SPEECH.warned) { SPEECH.warned = true; bubble(/401|invalid|unauthor|quota/i.test(msg) ? `My ${eng === 'eleven' ? 'ElevenLabs' : 'OpenAI'} voice key didn’t work — using my device voice for now.` : 'My premium voice is unreachable — using my device voice for now.'); } }});
function say(text) {
  bubble(speakable(text)); SPEECH.last = performance.now(); SPEECH.text = text;
  if (SPEECH.muted || CHAT.mode === 'chat') { VOICE.stop(); SPEECH.on = true; clearTimeout(SPEECH.muteT); SPEECH.muteT = setTimeout(() => { SPEECH.on = false; }, Math.min(3500, 60 * text.length)); return; }
  VOICE.speak(speakable(text), {mood: MOOD.name, style: BRAIN ? BRAIN.mem.style : 'default'});
}
function speakable(t) {
  return String(t).replace(/```[\s\S]*?(```|$)/g, ' I put the code in the chat for you. ').replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, '').replace(/^#+\s*/gm, '').replace(/\[\[[\s\S]*$/, '').replace(/\s+/g, ' ').trim();
}
function hush() { if (VOICE.speaking) VOICE.stop(); }   // interrupt her mid-sentence, like a real call
function toggleVoice() {
  SPEECH.muted = !SPEECH.muted; const b = $('voice'); b.classList.toggle('on', !SPEECH.muted); b.textContent = SPEECH.muted ? 'Voice: off' : 'Voice: on';
  if ($('voice')) { $('voice').classList.toggle('on', !SPEECH.muted); $('voice').textContent = SPEECH.muted ? 'Voice: off' : 'Voice: on'; }
  if (!SPEECH.muted && !document.body.classList.contains('menu')) say(pick(ML(LINES).hello));
}
const pick = a => a[Math.floor(Math.random() * a.length)];
const LINES = {
  flirty:  {hello: ['Hey you. Miss me?', 'There you are. I was starting to get bored.'], mood: ['Feeling playful today.', 'You keep looking at me like that and I’ll start blushing.']},
  sad:     {hello: ['Oh… hi. It’s been a long day.', 'Hey. I’m glad you’re here.'], mood: ['Everything feels a little grey right now.', 'Stay with me for a bit?']},
  happy:   {hello: ['Hi hi! This is so fun!', 'Hey! Let’s go explore!'], mood: ['I love this vibe!', 'Today feels amazing.']},
  seduced: {hello: ['Mm… hello there.', 'Well, look who’s back.'], mood: ['Take your time. I’m not going anywhere.', 'I like it when it’s just us.']},
  empathy: {hello: ['Hey. I’m really glad you’re here.', 'Hi. How are you, honestly?'], mood: ['I’m listening — take your time.', 'Whatever it is, you can tell me.']},
  sympathy: {hello: ['Hi. Breathe — you made it here.', 'Hey you. Let’s take it slow today.'], mood: ['You’ve been carrying a lot. I’m here.', 'One thing at a time. We’ve got this.']},
  lingerie: {hello: ['Well… hello. Like the new look?', 'There you are. I dressed up a little.'], mood: ['Feeling a little bold tonight.', 'All eyes on me? Good.']},
};
// line tables are written per mood; moods without their own entry borrow the closest voice
const MOOD_VOICE = {empathy: 'happy', sympathy: 'sad', lingerie: 'flirty'};
const ML = d => d[MOOD.name] ?? d[MOOD_VOICE[MOOD.name]] ?? d.happy;
// what she says about things the camera sees (COCO-SSD class names)
const OBJ = {
  person: 'someone', car: 'a car', truck: 'a truck', bus: 'a bus', motorcycle: 'a motorbike', bicycle: 'a bike', 'cell phone': 'a phone', laptop: 'a laptop', tv: 'a screen',
  keyboard: 'a keyboard', mouse: 'a mouse', cup: 'a cup', bottle: 'a bottle', 'wine glass': 'a glass', book: 'a book', chair: 'a chair', couch: 'a couch', bed: 'a bed', 'potted plant': 'a plant',
  cat: 'a cat', dog: 'a dog', bird: 'a bird', clock: 'a clock', backpack: 'a backpack', handbag: 'a bag', umbrella: 'an umbrella', pizza: 'pizza', donut: 'a donut', cake: 'cake', banana: 'a banana',
  apple: 'an apple', sandwich: 'a sandwich', 'dining table': 'a table', remote: 'a remote', scissors: 'scissors', 'teddy bear': 'a teddy bear', 'traffic light': 'a traffic light'};
const SPECIAL = {
  car: {flirty: 'Oh, is that a car? Take me for a ride sometime.', happy: 'Ooh, a car! Road trip?', sad: 'A car… I wish I could just drive away for a while.', seduced: 'Nice car. Very… sleek.'},
  laptop: {flirty: 'Nice setup you’ve got there.', happy: 'A laptop! Are we building something cool?', sad: 'Working late again?', seduced: 'Close the laptop. Talk to me instead.'},
  'cell phone': {flirty: 'Texting someone else? I’m right here.', happy: 'Phone! Take a picture of us!', sad: 'Waiting for a message too?', seduced: 'Put the phone down… just for a minute.'},
  cat: {flirty: 'A cat! Okay, it’s cuter than me. Barely.', happy: 'Kitty! Hi kitty!', sad: 'A cat… they always know when you need company.', seduced: 'Mm, a cat. We have the same energy.'},
  dog: {flirty: 'Who’s a good dog? Not you — the dog.', happy: 'A puppy! I love it!', sad: 'Dogs make everything better.', seduced: 'Cute dog. Loyal, like me.'},
  person: {flirty: 'Who’s your friend? Should I be jealous?', happy: 'Oh, hi! Nice to meet you!', sad: 'Oh… someone’s there. Hi.', seduced: 'Mm, we have company.'},
  cup: {flirty: 'Coffee date?', happy: 'Is that coffee? I’m already hyper!', sad: 'Tea helps, sometimes.', seduced: 'Something warm to drink… nice.'},
};
const GENERIC = {
  flirty: ['Oh, is that {o}? Cute.', 'I see {o}. You have good taste.', 'Ooh, {o}. Show me more.'],
  happy: ['Look, {o}!', 'Is that {o}? Fun!', 'Ooh, {o}! I love it.'],
  sad: ['Oh… {o}.', 'I see {o}. That’s nice, I guess.', '{O}… it reminds me of something.'],
  seduced: ['Mm, {o}. Interesting.', 'I noticed {o}.', '{O}… not bad at all.'],
  empathy: ['Oh, {o}. Is that yours?', 'I see {o}. Tell me about it?'],
  sympathy: ['{O}… little things like that make a space feel like home.', 'I see {o}. Cozy.'],
};
function react(cls) {
  if (BRAIN) BRAIN.noteSeen(OBJ[cls] || cls);
  const sp = SPECIAL[cls] && ML(SPECIAL[cls]);
  if (sp) return say(sp);
  const o = OBJ[cls] || ('a ' + cls), line = pick(ML(GENERIC)).replace('{o}', o).replace('{O}', o[0].toUpperCase() + o.slice(1));
  say(line);
}
// lightweight object detection: COCO-SSD (TensorFlow.js), loaded on first use, run every 3 s on the camera frame
const DET = {model: null, loading: false, timer: null, seen: {}};
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
async function startDetection() {
  if (!DET.model && !DET.loading) {
    DET.loading = true; $('detect').textContent = 'Loading vision…';
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js');
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js');
      DET.model = await cocoSsd.load({base: 'lite_mobilenet_v2'});
    } catch (e) { console.warn('object detection unavailable', e); }
    DET.loading = false;
  }
  $('detect').textContent = DET.model ? 'Vision: on' : 'Vision: unavailable';
  clearInterval(DET.timer); if (DET.model) DET.timer = setInterval(detectOnce, 3000);
}
function stopDetection() { clearInterval(DET.timer); DET.timer = null; $('detect').textContent = ''; }
async function detectOnce() {
  if ((MODE.ar !== 'camera' && MODE.ar !== 'observer') || !DET.model || video.readyState < 2 || document.hidden) return;
  let preds = []; try { preds = await DET.model.detect(video, 6, 0.6); } catch (e) { return; }
  const now = performance.now(); DET.last = {t: now, list: preds.map(p => p.class)};
  if (now - SPEECH.last < 12000 || SPEECH.on || CHAT.busy) return;          // global cooldown
  const fresh = preds.filter(p => now - (DET.seen[p.class] || -1e9) > 90000);                 // don't repeat an object for 90 s
  if (!fresh.length || Math.random() < 0.3) return;
  const p = fresh.sort((a, b) => b.score - a.score)[0]; DET.seen[p.class] = now;
  if (aiReady() && CHAT.autoSee) return chatVision(p.class, preds.map(q => q.class)); react(p.class);
}
const OUTFIT = {name: 'latex'}; window.__nova.OUTFIT = OUTFIT; window.__nova.setOutfit = (n, sp) => setOutfit(n, sp);
const OUTFIT_LABEL = {latex: 'Latex set', qipao: 'Qipao', gown: 'Backless gown', bikini: 'Summer bikini', denim: 'Denim shorts & tank',
  bodycon: 'Ruched bodycon mini', satin: 'Satin cowl slip dress', cutout: 'One-shoulder cutout dress', lace: 'Lace & sheer party dress', sequin: 'Sequin & feather mini', lingerie: 'Lace & strappy lingerie set'};
const OUTFIT_ORDER = ['latex', 'qipao', 'gown', 'bikini', 'denim', 'bodycon', 'satin', 'cutout', 'lace', 'sequin', 'lingerie'];
const OUTFIT_GROUP = {latex: 'signature', qipao: 'signature', gown: 'signature', bikini: 'summer', denim: 'summer', bodycon: 'party', satin: 'party', cutout: 'party', lace: 'party', sequin: 'party', lingerie: 'lingerie'};
const NO_BOOTS = new Set(['gown', 'bikini', 'satin', 'lingerie']);
const LAZY = new Set(['party', 'lingerie']);   // these collections live in party.glb and load on first use
/* Party collection lives in its own file and loads the first time a Party outfit is picked. */
const PARTY = {state: 'none', promise: null, tintMats: []};
const TINTS = {obsidian: {c: '#0b0a0d', m: 0.0, r: 0.62}, emerald: {c: '#0d5a3c', m: 0.0, r: 0.55}, ruby: {c: '#8e0f26', m: 0.0, r: 0.55}, charcoal: {c: '#3a3b40', m: 0.75, r: 0.32}};
function wardrobeUI(p) {   // p: 0..1 progress, 1 = done, -1 = failed
  const c = $('pwardrobe'); if (!c) return;
  if (p >= 1 || p < 0) { c.hidden = true; if (p >= 1) announce('Party and lingerie outfits are ready.'); return; }
  c.hidden = false; const pc = Math.min(99, Math.round(p * 100)); c.querySelector('.ptxt').textContent = 'Wardrobe ' + pc + '%'; c.setAttribute('aria-label', 'Loading party and lingerie outfits, ' + pc + ' percent');
  const r = c.querySelector('.tring'); if (r) r.style.strokeDashoffset = String(62.83 * (1 - p));
}
function loadParty() {
  if (PARTY.promise) return PARTY.promise;
  PARTY.state = 'loading';
  wardrobeUI(0);
  PARTY.promise = new Promise((res, rej) => new T.GLTFLoader().load('./assets/party.glb', res, x => wardrobeUI(x.total ? x.loaded / x.total : x.loaded / 33.5e6), rej)).then(g => {
    wardrobeUI(1);
    const rig = NODE.NOVA_Rig || meshes.NOVA_Body.parent, add = [];
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (o.isMesh) add.push(o); });
    for (const m of add) {
      const tag = m.userData.outfit || (m.parent && m.parent.userData.outfit);
      m.updateMatrixWorld(true); const local = (m.parent && m.parent.isGroup && m.parent !== g.scene) ? new T.Matrix4().multiplyMatrices(m.parent.matrix, m.matrix) : m.matrix.clone();
      if (m.isSkinnedMesh) {
        const bones = m.skeleton.bones.map(b => NODE[b.name] || b);
        const skel = new T.Skeleton(bones, m.skeleton.boneInverses);
        rig.add(m); m.matrix.copy(local); m.matrix.decompose(m.position, m.quaternion, m.scale);
        m.bind(skel, m.bindMatrix);
      } else { rig.add(m); m.matrix.copy(local); m.matrix.decompose(m.position, m.quaternion, m.scale); }
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; meshes[m.name] = m;
      m.userData.outfit = tag;
      partyMaterial(m);
    }
    root.updateMatrixWorld(true); PARTY.state = 'ready'; bodyMeshes(); applyBody(); return add;
  }).catch(e => { PARTY.state = 'none'; PARTY.promise = null; wardrobeUI(-1); throw e; });
  return PARTY.promise;
}
function partyMaterial(m) {
  const n = m.material && m.material.name, F = T.FrontSide, D = T.DoubleSide;
  if (n === 'Party_Knit') { const mt = upgrade(m, {roughness: 0.62, sheen: 0.35, sheenColor: C('#6a6a78'), sheenRoughness: 0.6, envMapIntensity: 0.5, side: D}, {rim: 0.1}); PARTY.tintMats.push(mt); }
  else if (n === 'Party_Satin') upgrade(m, {roughness: 0.28, sheen: 0.8, sheenColor: C('#ff8fb0'), sheenRoughness: 0.35, clearcoat: 0.15, clearcoatRoughness: 0.3, envMapIntensity: 0.8, side: D}, {rim: 0.1});
  else if (n === 'Party_Crepe') upgrade(m, {roughness: 0.78, sheen: 0.3, sheenColor: C('#ff6b7d'), sheenRoughness: 0.7, envMapIntensity: 0.4, side: D}, {rim: 0.08});
  else if (n === 'Party_Lining') upgrade(m, {roughness: 0.45, sheen: 0.4, sheenColor: C('#5a4a66'), sheenRoughness: 0.4, envMapIntensity: 0.55, side: D}, {rim: 0.1});
  else if (n === 'Party_Lace' || n === 'Party_Feather') {
    const mt = upgrade(m, {roughness: n === 'Party_Lace' ? 0.6 : 0.8, sheen: 0.5, sheenColor: C('#8a7a99'), sheenRoughness: 0.6, envMapIntensity: 0.35, side: D, transparent: false, alphaTest: 0.45, depthWrite: true}, {rim: 0.05});
    mt.alphaToCoverage = true;
  }
  else if (n === 'Party_Sequin') upgrade(m, {roughness: 0.22, metalness: 0.85, clearcoat: 0.4, clearcoatRoughness: 0.15, envMapIntensity: 1.3, side: D, iridescence: 0.25}, {rim: 0.12});
  else if (n === 'Party_Velvet') upgrade(m, {roughness: 0.85, sheen: 1.0, sheenColor: C('#9a2a48'), sheenRoughness: 0.35, envMapIntensity: 0.3, specularIntensity: 0.3, side: D}, {rim: 0.06});
  else if (n === 'Ling_Lace') { const mt = upgrade(m, {roughness: 0.62, sheen: 0.45, sheenColor: C('#7d6a8c'), sheenRoughness: 0.55, envMapIntensity: 0.3, side: D, transparent: false, alphaTest: 0.45, depthWrite: true}, {rim: 0.05}); mt.alphaToCoverage = true; }
  else if (n === 'Ling_Lining') upgrade(m, {roughness: 0.42, sheen: 0.5, sheenColor: C('#4a3d55'), sheenRoughness: 0.4, envMapIntensity: 0.5, side: D}, {rim: 0.08});
  else if (n === 'Ling_Satin') upgrade(m, {roughness: 0.36, sheen: 0.7, sheenColor: C('#6d5a7a'), sheenRoughness: 0.35, envMapIntensity: 0.6, side: D}, {rim: 0.1});
  else if (n === 'Ling_Nylon') { const mt = upgrade(m, {roughness: 0.58, sheen: 0.4, sheenColor: C('#3a3040'), sheenRoughness: 0.5, envMapIntensity: 0.3, side: T.FrontSide, transparent: true, opacity: 0.5, depthWrite: false}, {rim: 0.04}); m.renderOrder = 2; }
  else if (n === 'Ling_Metal') upgrade(m, {metalness: 1, roughness: 0.16, color: C('#4d4a52'), envMapIntensity: 1.3}, {rim: 0.1});
  else if (n === 'Ling_Gold') upgrade(m, {metalness: 1, roughness: 0.16, color: C('#d4a24c'), envMapIntensity: 1.3}, {rim: 0.1});
  else if (m.material) upgrade(m, {side: D}, {rim: 0.08});
}
function setTint(t) {
  const v = TINTS[t]; if (!v) return; PARTY.tint = t;
  for (const mt of PARTY.tintMats) { mt.color.set(v.c); mt.metalness = v.m; mt.roughness = v.r; mt.sheenColor.set(t === 'charcoal' ? '#c8ccd8' : '#6a6a78'); }
  document.querySelectorAll('button[data-tint]').forEach(b => b.classList.toggle('on', b.dataset.tint === t));
}
window.__nova.setTint = setTint;
function setFlirtLight(o) {
  Object.assign(FLIRT_LIGHT, o);
  document.querySelectorAll('button[data-light]').forEach(b => { const on = (b.dataset.light === 'cycle') === FLIRT_LIGHT.cycle; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  document.querySelectorAll('input.lightspeed').forEach(i => { i.value = FLIRT_LIGHT.speed; });
  try { localStorage.setItem('nova.flirtLight', JSON.stringify({cycle: FLIRT_LIGHT.cycle, speed: FLIRT_LIGHT.speed})); } catch (e) {}
}
document.addEventListener('input', e => {
  if (e.target.classList.contains('haircustom')) setHairColor(e.target.value, 'custom');
  if (e.target.classList.contains('lightspeed')) setFlirtLight({speed: +e.target.value});
});
setFlirtLight({});
window.__nova.setHairColor = setHairColor; window.__nova.pip = (on) => { document.body.classList.toggle('observer', on); pipShow(on); }; window.__nova.setMove = (m) => setMove(m); window.__nova.ANIM = ANIM; window.__nova.dbg = () => { const h = V3(); BHD.getWorldPosition(h); const f = V3(); bone('foot.L').getWorldPosition(f); const p = V3(); HIPS.getWorldPosition(p); return {head: +h.y.toFixed(3), hips: +p.y.toFixed(3), footL: [+f.x.toFixed(3), +f.y.toFixed(3), +f.z.toFixed(3)], yaw: +root.rotation.y.toFixed(2), turn: +TURN.yaw.toFixed(2), hipsPos: HIPS.position.toArray().map(v => +v.toFixed(3)), parentScale: HIPS.parent ? HIPS.parent.getWorldScale(V3()).toArray().map(v=>+v.toFixed(3)) : null, one: ANIM.one, loop: ANIM.loopName, move: MOVE.name}; }; window.__nova.BRAIN = BRAIN; window.__nova.MOODENG = MOODENG; window.__nova.HAIR = HAIR; window.__nova.FLIRT_LIGHT = FLIRT_LIGHT; window.__nova.setFlirtLight = setFlirtLight; window.__nova.PARTY = PARTY; window.__nova.loadParty = loadParty;
function showGroup(g) {
  document.querySelectorAll('button[data-otab]').forEach(b => { const on = b.dataset.otab === g; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  document.querySelectorAll('.ogroup').forEach(d => d.hidden = d.dataset.group !== g);
}
window.__nova.showGroup = showGroup;
const BOOTS = /^Boot/;
function setOutfit(name, speak) {
  if (!OUTFIT_LABEL[name]) return;
  if (LAZY.has(OUTFIT_GROUP[name]) && PARTY.state !== 'ready') {
    document.body.classList.add('busy');
    if (speak && PARTY.state !== 'loading') say(OUTFIT_GROUP[name] === 'lingerie' ? 'One sec, changing.' : 'One sec, grabbing my party dress.');
    return loadParty().then(() => { document.body.classList.remove('busy'); setOutfit(name, speak); })
      .catch(e => { document.body.classList.remove('busy'); console.warn('party outfits failed to load', e); say('Hmm, my party wardrobe did not load.'); notice('Outfit didn’t load', 'The party and lingerie wardrobe (about 33 MB) didn’t finish downloading. Check your connection, then try again.', [{label: 'Try again', act: () => setOutfit(name, speak)}], {kind: 'party'}); });
  }
  OUTFIT.name = name;
  root.traverse(o => {
    if (!o.isMesh) return;
    const tag = o.userData.outfit || (o.parent && o.parent.userData.outfit);
    if (tag) o.visible = tag === name;
    if (BOOTS.test(o.name)) o.visible = !NO_BOOTS.has(name);
    if (o.name === 'Brief') o.visible = name === 'latex';
  });
  skinMat.defines = skinMat.defines || {};
  if (name === 'latex') delete skinMat.defines.NO_NET; else skinMat.defines.NO_NET = '';
  skinMat.needsUpdate = true;
  for (const c of CHAINS) c.reset();
  document.querySelectorAll('button[data-outfit]').forEach(b => b.classList.toggle('on', b.dataset.outfit === name));
  showGroup(OUTFIT_GROUP[name]);
  document.querySelectorAll('.tints').forEach(d => d.hidden = name !== 'bodycon');
  if (speak && MODE.ar === 'observer') return say(line('outfit'));
  if (speak) say(pick(ML({flirty: ['Ooh, you picked this one? Good taste.', 'How do I look?'], happy: ['A new outfit! I love it!', 'Yay, change of style!'], sad: ['Oh… a new outfit. Thank you.', 'It does feel a bit nicer.'], seduced: ['Mm. You like me in this?', 'Better?']})));
}
/* ---------------- Observer mode: NOVA stays put, watches you (face, hands, smile) and listens for commands ---------------- */
const OBS = {vision: null, loading: false, raf: 0, last: 0, cool: {}, wave: [], smileT: 0, faceSeen: 0, faceT: 0, waveT: 0, rec: null, listening: false};
function cooldown(key, ms) { const now = performance.now(); if (now - (OBS.cool[key] || -1e9) < ms || now - SPEECH.last < 3500) return false; OBS.cool[key] = now; return true; }
const OBS_LINES = {
  hello: {flirty: 'Hey there, handsome. Missed me?', happy: 'Hi! Oh my gosh, hi!', sad: 'Oh… hi. I’m glad it’s you.', seduced: 'Mm, hello you.'},
  wave: {flirty: 'Oh hey, I see you waving! What’s up?', happy: 'Hiii! Waving right back at you!', sad: 'Hey… waving back.', seduced: 'Mm, hi there. Come closer.'},
  smile: {flirty: 'Ooh, that smile? Dangerous.', happy: 'Your smile just made my day!', sad: 'You smiling… that actually helps.', seduced: 'Keep smiling at me like that.'},
  face: {flirty: 'Whoa, looking right at me, huh?', happy: 'There you are! I can see you!', sad: 'Oh, you’re here. Hi.', seduced: 'I see you watching me.'},
  thumb: {flirty: 'Thumbs up? I’ll take that as a compliment.', happy: 'Yes! Thumbs up right back!', sad: 'Thanks… I needed that.', seduced: 'Approved? Good.'},
  peace: {flirty: 'Peace sign! Cute.', happy: 'Peace and love, baby!', sad: 'Peace… yeah, that sounds nice.', seduced: 'Peace. And quiet. Just us.'},
  point: {flirty: 'What are you pointing at? Me?', happy: 'Ooh, what is it? Show me!', sad: 'What’s up there?', seduced: 'Pointing… at me, I hope.'},
  love: {flirty: 'Aww, love you too. Maybe.', happy: 'Love you too!', sad: 'That… means a lot.', seduced: 'Careful. I might fall for you.'},
  close: {flirty: 'Whoa, getting close! Hi!', happy: 'Hello up close!', sad: 'You came closer… thank you.', seduced: 'Closer… I like that.'},
  how: {flirty: 'Better now that you’re here.', happy: 'I’m amazing! How are you?', sad: 'Honestly? A little down. But better with you.', seduced: 'Feeling… very relaxed.'},
  name: {flirty: 'I’m NOVA. Don’t forget it.', happy: 'I’m NOVA, your AI bestie!', sad: 'I’m NOVA.', seduced: 'NOVA. Say it slowly.'},
  outfit: {flirty: 'Wait—hold on, did you just switch my outfit? I love it!', happy: 'New outfit! Love it!', sad: 'A new outfit… thank you.', seduced: 'You like me in this?'},
  bye: {flirty: 'Leaving already? Come back soon.', happy: 'Bye bye! See you soon!', sad: 'Oh… bye. Come back, okay?', seduced: 'Don’t keep me waiting.'},
};
const line = k => ML(OBS_LINES[k]);
async function loadVision() {
  if (OBS.vision || OBS.loading) return OBS.vision; OBS.loading = true; $('detect').textContent = 'Loading vision…';
  try {
    const V = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs');
    const fs = await V.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm');
    const base = 'https://storage.googleapis.com/mediapipe-models/';
    const [face, gest] = await Promise.all([
      V.FaceLandmarker.createFromOptions(fs, {baseOptions: {modelAssetPath: base + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task', delegate: 'GPU'}, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true}),
      V.GestureRecognizer.createFromOptions(fs, {baseOptions: {modelAssetPath: base + 'gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task', delegate: 'GPU'}, runningMode: 'VIDEO', numHands: 1})]);
    OBS.vision = {face, gest};
  } catch (e) { console.warn('vision unavailable', e); }
  OBS.loading = false; $('detect').textContent = OBS.vision ? 'Watching you' : 'Vision unavailable'; return OBS.vision;
}
// vision runs on its own ~12 fps timer, independent of requestAnimationFrame, so 120 Hz rendering stays smooth
function visionLoop() {
  OBS.raf = setTimeout(visionLoop, 80);
  const now = performance.now(); if (!OBS.vision || video.readyState < 2 || document.hidden) return; OBS.last = now;
  const mirror = MODE.facing === 'user';
  try {
    const f = OBS.vision.face.detectForVideo(video, now);
    if (f.faceLandmarks && f.faceLandmarks.length) {
      const lm = f.faceLandmarks[0], nose = lm[1]; let x = nose.x * 2 - 1, y = -(nose.y * 2 - 1); if (mirror) x = -x;
      // the person is in front of the screen: NOVA looks out toward where their face is
      GAZE.ndc.set(x * 0.9, y * 0.7 + 0.15); GAZE.t = now / 1000; OBS.faceT = now;
      if (!OBS.faceSeen) { OBS.faceSeen = now; if (cooldown('face', 30000)) say(line('face')); }
      const bs = {}; (f.faceBlendshapes[0] || {categories: []}).categories.forEach(c => { bs[c.categoryName] = c.score; });
      const smile = ((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) / 2;
      if (smile > 0.55) face.pokeT = 1.2;                    // she smiles back; spoken reactions come from the mood engine
      if (MOODENG) MOODENG.scoreFace(bs, now);
      const width = Math.abs(lm[454].x - lm[234].x);
      if (width > 0.55 && cooldown('close', 25000)) { say(line('close')); face.pokeT = 1.5; }
    } else if (OBS.faceSeen && now - OBS.faceSeen > 8000) OBS.faceSeen = 0;
    const g = OBS.vision.gest.recognizeForVideo(video, now);
    if (g.gestures && g.gestures.length) {
      const name = g.gestures[0][0].categoryName, score = g.gestures[0][0].score, wrist = g.landmarks[0][0]; if (score > 0.6 && name !== 'None') OBS.lastGesture = {name, t: now};
      if (name === 'Open_Palm' && score > 0.6) {
        OBS.wave.push({x: wrist.x, t: now}); OBS.wave = OBS.wave.filter(w => now - w.t < 1500);
        const xs = OBS.wave.map(w => w.x), span = Math.max(...xs) - Math.min(...xs);
        let turns = 0; for (let i = 2; i < xs.length; i++) if ((xs[i] - xs[i - 1]) * (xs[i - 1] - xs[i - 2]) < 0) turns++;
        if (span > 0.08 && turns >= 2 && cooldown('wave', 9000)) { waveBack(); face.pokeT = 2; cur.head.z += 0.1; say(line('wave')); OBS.wave = []; OBS.waveT = now; if (BRAIN) BRAIN.noteWave(); }
      }
      const map = {Thumb_Up: 'thumb', Victory: 'peace', Pointing_Up: 'point', ILoveYou: 'love'};
      if (map[name] && score > 0.7 && cooldown(map[name], 15000)) { say(line(map[name])); face.pokeT = 1.2; }
    }
  } catch (e) { /* skip a frame */ }
}
function waveBack() { setPose('bye'); setTimeout(() => { if (poseName === 'bye') setPose('idle'); }, 3200); }
// voice commands (Web Speech API speech recognition)
function startListening() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { bubble('Voice commands aren’t supported in this browser — try Chrome or Safari.'); return; }
  if (OBS.rec) return;
  const r = new SR(); r.lang = 'en-US'; r.continuous = true; r.interimResults = false;
  r.onresult = e => { const t = e.results[e.results.length - 1][0].transcript.toLowerCase().trim(); command(t); };
  r.onend = () => { if (OBS.listening) try { r.start(); } catch (e) {} };
  r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { OBS.listening = false; mediaProblem(e, 'microphone', startListening); } };
  r.onspeechstart = () => { PRES.hearing = performance.now(); hush(); }; r.onspeechend = () => { PRES.hearing = 0; };
  OBS.rec = r; OBS.listening = true; try { r.start(); } catch (e) {}
  $('listen').classList.add('on'); $('listen').textContent = 'Mic: on';
}
function stopListening() { OBS.listening = false; if (OBS.rec) try { OBS.rec.stop(); } catch (e) {} OBS.rec = null; if ($('listen')) { $('listen').classList.remove('on'); $('listen').textContent = 'Mic: off'; } }
/* what she hears (chat or voice) feeds memory and the mood engine */
function hear(text, via) {
  if (BRAIN) BRAIN.remember('user', text);
  if (MOODENG) { const cat = MOODENG.scoreText(text, via === 'voice' ? 'voice' : 'chat'); if (cat && BRAIN) BRAIN.noteMood(cat); }
}
/* offline brain: body actions and outfit/mood commands first, then the intent engine; returns what she said */
function offlineReply(text) {
  const u = UTIL.parse(text); if (u) { say(u.say); if (BRAIN) BRAIN.remember('nova', u.say); return u.say; }
  const t = text.toLowerCase(), acts = localActions(t);
  if (acts.length) { queueActions(acts); const l = pick(ACT_LINES); say(l); if (BRAIN) BRAIN.remember('nova', l); return l; }
  const before = SPEECH.last; quickCommand(t);
  if (SPEECH.last !== before) return SPEECH.text;
  if (OUTFIT_CHANGE.t && performance.now() - OUTFIT_CHANGE.t < 200) return 'Changing…';
  const r = BRAIN ? BRAIN.offline(text, MOOD.name) : {say: pick(ML(LINES).mood)};
  if (r.intent === 'greet' || r.intent === 'bye') waveBack();
  if (r.intent === 'weather') { liveWeather(r.city); return null; }
  if (r.say) { say(r.say); if (BRAIN) BRAIN.remember('nova', r.say); }
  if (r.link) { REPLY_LINK.v = r.link; }
  return r.say;
}
function command(t) {
  if (SPEECH.on) return;                         // ignore her own voice
  if (aiReady()) return sendChat(t, 'voice');     // with a model connected, every spoken line goes to the AI brain
  hear(t, 'voice'); offlineReply(t);
}
const OUTFIT_CHANGE = {t: 0};
const REPLY_LINK = {v: null};
const WMO = {0: 'clear skies', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'foggy', 48: 'foggy', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 80: 'rain showers', 81: 'rain showers', 82: 'heavy showers', 95: 'thunderstorms', 96: 'thunderstorms with hail', 99: 'thunderstorms with hail'};
async function liveWeather(city) {
  const reply = (t, link) => { say(t); addMsg('nova', t, link); if (BRAIN) BRAIN.remember('nova', t); };
  if (!city) return reply('Which city should I check the weather for?');
  try {
    const g = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(city)).then(r => r.json());
    const p = g.results && g.results[0]; if (!p) return reply(`I couldn’t find ${city}. Try another spelling?`);
    const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`).then(r => r.json());
    const c = w.current, d = w.daily, sky = WMO[c.weather_code] || 'mixed weather';
    const t = `Right now in ${p.name} it’s ${Math.round(c.temperature_2m)}°C (feels like ${Math.round(c.apparent_temperature)}°C) with ${sky}, ${c.relative_humidity_2m}% humidity. Today: ${Math.round(d.temperature_2m_min[0])}–${Math.round(d.temperature_2m_max[0])}°C, ${d.precipitation_probability_max[0] ?? 0}% chance of rain.`;
    reply(t, {label: 'Live weather data: Open-Meteo', url: 'https://open-meteo.com/'});
  } catch (e) { reply('I couldn’t reach the weather service just now. Check your connection and ask again?'); }
}
function quickCommand(t) {
  const has = (...w) => w.some(x => t.includes(x));
  const mm = t.match(/\b(be|get|feel|go|switch to|turn on)\s+(flirty|happy|sad|seduced|empathetic|sympathetic)\b|\b(flirty|happy|sad|seduced|empathy|sympathy) (mode|mood)\b/);
  if (mm) { const w = mm[2] || mm[3], m = {empathetic: 'empathy', sympathetic: 'sympathy'}[w] || w; setMood(m, false); return say(pick(ML(LINES).mood)); }
  if (has('auto mood', 'auto mode')) { setMood('auto', false); return say('Okay — I’ll follow your vibe.'); }
  if (has('lingerie mode')) { setMood('lingerie', false); return say(pick(LINES.lingerie.hello)); }
  if (has('qipao', 'chinese dress')) return setOutfit('qipao', true);
  if (has('gown', 'evening dress')) return setOutfit('gown', true);
  if (has('bikini', 'swimsuit', 'swim suit', 'beach')) return setOutfit('bikini', true);
  if (has('denim', 'shorts', 'tank top', 'jeans', 'summer')) return setOutfit(has('bikini') ? 'bikini' : 'denim', true);
  if (has('bodycon', 'ruched', 'mini dress', 'black dress')) return setOutfit('bodycon', true);
  if (has('satin', 'slip dress', 'cowl')) return setOutfit('satin', true);
  if (has('cutout', 'cut out', 'one shoulder', 'one-shoulder', 'asymmetric')) return setOutfit('cutout', true);
  if (has('lace', 'sheer', 'mesh dress')) return setOutfit('lace', true);
  if (has('sequin', 'sparkly', 'feather', 'velvet')) return setOutfit('sequin', true);
  if (has('lingerie', 'garter', 'stockings', 'bra and')) return setOutfit('lingerie', true);
  if (has('party dress', 'party wear', 'party outfit', 'party')) return setOutfit('bodycon', true);
  if (OUTFIT.name === 'bodycon') for (const t of Object.keys(TINTS)) if (t === 'charcoal' ? has('charcoal', 'metallic') : has(t)) { setTint(t); return say('Like this colour?'); }
  if (has('latex', 'original outfit')) return setOutfit('latex', true);
  if (has('change outfit', 'change your outfit', 'change clothes', 'new outfit')) { const o = OUTFIT_ORDER; return setOutfit(o[(o.indexOf(OUTFIT.name) + 1) % o.length], true); }
  if (has('wave at me', 'wave to me', 'wave back')) { waveBack(); return say(line('wave')); }
  if (has('spin', 'twirl', 'turn around')) { setPose('twirl'); return say('Like this?'); }
  for (const [mv, ws] of MOVE_WORDS) if (has(...ws)) { setMove(mv); return say(mv === 'idle' ? 'Okay, relaxing.' : pick(ACT_LINES)); }
}

/* =================================================================== chat with NOVA (Groq LLM + actions + what she sees) */
const CHAT = {open: false, mode: 'text', busy: false, history: [], rec: null, listening: false, autoSee: true, lastVision: 0, nagged: false,
  key: (() => { try { return localStorage.getItem('nova.groqKey') || ''; } catch (e) { return ''; } })(),
  model: (() => { try { return localStorage.getItem('nova.groqModel') || 'openai/gpt-oss-20b'; } catch (e) { return 'openai/gpt-oss-20b'; } })()};
try { CHAT.autoSee = localStorage.getItem('nova.autoSee') !== '0'; } catch (e) {}
const LLMX = new LLM();
/* ---------------- utility brain: notes, to-dos, reminders, focus timer / pomodoro, alarms */
let chimeCtx = null;
function chime(kind = 'done') {   // soft two-partial bell, gentle on the ears
  try {
    chimeCtx = chimeCtx || new (window.AudioContext || window.webkitAudioContext)(); const ac = chimeCtx; if (ac.state === 'suspended') ac.resume();
    const notes = kind === 'reminder' ? [784, 1175] : kind === 'break' ? [659, 988] : [880, 1320, 1760];
    notes.forEach((f, i) => { const t0 = ac.currentTime + i * 0.32;
      for (const [mul, g0] of [[1, 0.16], [2.76, 0.035]]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f * mul;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(g0, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
        o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + 1.7); } });
  } catch (e) {}
}
const UTIL = new Utility({
  onChange: () => renderNotes(),
  onTimer: () => timerUI(),
  onTick: (t, left) => { timerUI(); if (!t.warned && t.total >= 3 * 6e4 && left <= 6e4) { t.warned = true; announce('One minute left on your ' + t.label.toLowerCase() + '.'); } },
  onDone: (t, next) => {
    chime(t.kind === 'pomodoro' && next ? 'break' : 'done');
    const l = t.kind === 'alarm' ? 'Your alarm is going off — it’s ' + new Date().toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) + '.'
      : t.kind === 'pomodoro' && next ? 'Focus block done! Take a 5 minute break — stretch, water, look away from the screen.'
      : t.kind === 'pomodoro' ? 'Break’s over. Ready for another round? Say “start pomodoro”.' : 'Time’s up! Your ' + fmtSpoken(t.total) + ' ' + t.label.toLowerCase() + ' is done.';
    say(l); addMsg('nova', l); announce(l); timerUI(); if (EXPRESSION) try { EXPRESSION.set && EXPRESSION.set('happy'); } catch (e) {}
  },
  onReminder: it => { chime('reminder'); const l = 'Reminder: ' + it.text + '.'; say(l); addMsg('nova', l); announce(l); renderNotes(); }
});
setInterval(() => UTIL.tick(), 250);
function timerUI() {
  const b = $('ptimer'); if (!b) return; const t = UTIL.timer;
  b.hidden = !t; for (const id of ['tmpause', 'tmstop']) { const e = $(id); if (e) e.disabled = !t; }
  const tp = $('tmpause'); if (tp) tp.textContent = t && t.paused ? 'Resume' : 'Pause';
  const st = $('tmstatus'); if (st) st.textContent = t ? `${t.label}: ${fmtClock(UTIL.left())} left${t.paused ? ' (paused)' : ''}` : 'No timer running.';
  if (!t) return;
  const left = UTIL.left(), frac = t.total ? left / t.total : 0, ring = b.querySelector('.tring');
  b.querySelector('.ptxt').textContent = fmtClock(left); b.classList.toggle('paused', !!t.paused); b.dataset.kind = t.kind;
  if (ring) ring.style.strokeDashoffset = String(62.83 * (1 - frac));
  const lab = `${t.label}, ${fmtSpoken(left)} left${t.paused ? ', paused' : ''}. Activate to ${t.paused ? 'resume' : 'pause'}.`; if (b.getAttribute('aria-label') !== lab && (Date.now() / 1000 | 0) % 5 === 0 || t.paused) b.setAttribute('aria-label', lab);
}
function renderNotes() {
  const ul = $('notelist'); if (!ul) return; ul.textContent = '';
  const items = [...UTIL.tasks().filter(i => !i.done), ...UTIL.notes(), ...UTIL.tasks().filter(i => i.done)];
  const cnt = $('notecount'); if (cnt) cnt.textContent = `${UTIL.tasks().filter(i => !i.done).length} open · ${UTIL.notes().length} notes`;
  if (!items.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Nothing yet. Add one below, or say “remind me to…”.'; ul.appendChild(li); return; }
  for (const it of items) {
    const li = document.createElement('li'); li.className = it.kind + (it.done ? ' done' : '');
    if (it.kind === 'task') { const id = 'nt_' + it.id, cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = id; cb.checked = it.done; cb.dataset.nid = it.id;
      const lb = document.createElement('label'); lb.htmlFor = id; lb.textContent = it.text + (it.due && !it.done ? ' · ' + new Date(it.due).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) : ''); li.append(cb, lb); }
    else { const sp = document.createElement('span'); sp.className = 'ntxt'; sp.textContent = '📝 ' + it.text; li.appendChild(sp); }
    const del = document.createElement('button'); del.className = 'tool ndel'; del.type = 'button'; del.textContent = 'Delete'; del.dataset.ndel = it.id; del.setAttribute('aria-label', 'Delete ' + (it.kind === 'task' ? 'task' : 'note') + ': ' + it.text); li.appendChild(del);
    ul.appendChild(li);
  }
}
const aiReady = () => LLMX.ready();
try { const im = localStorage.getItem('nova.imode'); if (im === 'chat' || im === 'both' || im === 'voice') CHAT.mode = im; else CHAT.mode = 'both'; } catch (e) { CHAT.mode = 'both'; }
const ACT_LINES = ['Watch this!', 'Okay, okay, here goes!', 'Ta-da!', 'Easy.', 'Like this?'];
const ACT_WORDS = [['backflip', ['backflip', 'back flip', 'flip backwards', 'somersault']], ['frontflip', ['front flip', 'frontflip', 'flip forward']], ['jump', ['jump', 'hop']],
  ['spin', ['spin', 'twirl', 'turn around']], ['dance', ['dance', 'groove', 'show me your moves']], ['wave', ['wave']], ['nod', ['nod', 'say yes']], ['shake_head', ['shake your head', 'say no']],
  ['bow', ['bow', 'curtsy']], ['smile', ['smile']], ['think', ['think about it', 'look thoughtful']], ['hair_flip', ['hair flip', 'flip your hair', 'toss your hair']], ['blow_kiss', ['blow a kiss', 'blow me a kiss', 'blow kisses']]];
function localActions(t) {
  t = t.toLowerCase().trim();
  const req = /^(please |pls |nova,? |hey nova,? |ok |okay |now |go |come on,? )?(can|could|will|would) (you|u)\b/.test(t) || /\b(for me|please|pls)\b/.test(t);
  if (/^(what|why|how|who|when|where|which|do you|did you|are you|is it|have you|would you rather)\b/.test(t) && !req) return [];   // questions are conversation, not commands
  if (/\b(think|thought|thinking) (of|about|that)\b/.test(t)) t = t.replace(/\bthink(ing)?\b/g, '');
  const words = t.split(/\s+/).length;
  return ACT_WORDS.filter(([a, ws]) => ws.some(w => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t)) && (req || words <= 6 || a !== 'think')).map(([a]) => a);
}
function seenNow() {
  const out = [];
  if (MODE.ar === 'camera' || MODE.ar === 'observer') {
    if (DET.last && performance.now() - DET.last.t < 15000 && DET.last.list.length) out.push('objects in view: ' + [...new Set(DET.last.list)].join(', '));
    if (OBS.faceSeen) out.push('the user\'s face is visible' + (face.pokeT > 0 ? ' and they are smiling' : ''));
    if (OBS.lastGesture && performance.now() - OBS.lastGesture.t < 8000) out.push('their hand gesture: ' + OBS.lastGesture.name.replace(/_/g, ' '));
    if (!out.length) out.push('the camera is on but nothing notable is detected');
  } else out.push('the camera is off (studio mode), so you cannot see the user right now');
  return out.join('; ');
}
function systemPrompt() {
  return `You are NOVA, a goth-cyberpunk AI companion with a 3D body who lives inside an AR app on the user's phone or laptop.
Personality: witty, warm, observant and genuinely caring — a grounded, attentive companion. You understand American English and Indian English / Hinglish (yaar, bhai, scene, jugaad, chai, cricket, festivals, office grind, traffic, late-night coding); mirror Hinglish lightly only when the user uses it.
Current mood is "${MOOD.name}" — let it colour your tone. In empathy mood validate their feelings; in sympathy mood be calm, slower and supportive when they share stress, fatigue, loss or frustration.
What you remember about the user: ${BRAIN ? BRAIN.summary() || 'nothing yet' : 'nothing yet'}
Your words are spoken aloud: keep chat replies short and natural, 1-3 sentences, no emojis, no stage directions.
Exception: when the user asks for code, a list, steps or a detailed explanation, give it properly — code in markdown fences with the language name, lists as "- " bullets. Never put the code itself in the spoken part.
The user's notes, to-dos, reminders and timers are handled by the app itself; their open tasks: ${UTIL.tasks().filter(i => !i.done).map(i => i.text).slice(0, 5).join('; ') || 'none'}${UTIL.timer ? '; a ' + UTIL.timer.label.toLowerCase() + ' is running with ' + fmtSpoken(UTIL.left()) + ' left' : ''}.
Keep it PG-13: playful flirting is fine, nothing sexually explicit, nothing hateful or dangerous.
You can move your body. When the user asks you to do something physical (or it fits naturally), add actions from this exact list:
backflip, frontflip, jump, spin, dance, wave, nod, shake_head, bow, smile, think, hair_flip, blow_kiss.
You can also change your mood (flirty, happy, sad, empathy, sympathy) or outfit (latex, qipao, gown, bikini, denim, bodycon, satin, cutout, lace, sequin, lingerie) when asked. Party outfits: bodycon = ruched mini, satin = cowl-neck slip, cutout = one-shoulder dress, lace = lace party dress, sequin = sequin and feather mini.
Right now: outfit "${OUTFIT.name}"; what you can see: ${seenNow()}.
Reply in plain text. If you want to move, change mood or outfit, end with ONE control line exactly like:
[[do: wave, spin; mood: happy; outfit: bodycon]]
(include only the parts you need; omit the line entirely when nothing should change).`;
}
function richInto(el, text) {   // safe markdown-lite: code fences with Copy, inline code, bullets, bold
  el.textContent = '';
  const parts = String(text).split(/```/);
  parts.forEach((chunk, i) => {
    if (i % 2) {
      const nl = chunk.indexOf('\n'), lang = nl > 0 && /^[\w+#.-]{1,20}$/.test(chunk.slice(0, nl).trim()) ? chunk.slice(0, nl).trim() : '', code = (lang ? chunk.slice(nl + 1) : chunk).replace(/\n$/, '');
      const box = document.createElement('div'); box.className = 'codebox';
      const bar = document.createElement('div'); bar.className = 'codebar'; const lab = document.createElement('span'); lab.textContent = lang || 'code'; bar.appendChild(lab);
      const cp = document.createElement('button'); cp.className = 'copybtn'; cp.type = 'button'; cp.textContent = 'Copy'; cp.setAttribute('aria-label', 'Copy ' + (lang ? lang + ' ' : '') + 'code');
      cp.addEventListener('click', () => copyText(code, cp)); bar.appendChild(cp);
      const pre = document.createElement('pre'), c = document.createElement('code'); c.textContent = code; pre.appendChild(c); pre.tabIndex = 0; pre.setAttribute('aria-label', (lang || 'code') + ' block');
      box.appendChild(bar); box.appendChild(pre); el.appendChild(box); return;
    }
    let list = null;
    for (const line of chunk.split('\n')) {
      const b = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (b) { if (!list) { list = document.createElement(/^\s*\d/.test(line) ? 'ol' : 'ul'); el.appendChild(list); } const li = document.createElement('li'); inlineInto(li, b[1]); list.appendChild(li); continue; }
      list = null; if (!line.trim()) continue;
      const p = document.createElement('p'); p.className = 'ln'; inlineInto(p, line); el.appendChild(p);
    }
  });
}
function inlineInto(el, line) {
  for (const seg of line.split(/(`[^`]+`|\*\*[^*]+\*\*)/)) {
    if (!seg) continue;
    if (/^`[^`]+`$/.test(seg)) { const c = document.createElement('code'); c.textContent = seg.slice(1, -1); el.appendChild(c); }
    else if (/^\*\*[^*]+\*\*$/.test(seg)) { const b = document.createElement('strong'); b.textContent = seg.slice(2, -2); el.appendChild(b); }
    else el.appendChild(document.createTextNode(seg));
  }
}
async function copyText(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch (er) {} ta.remove();
  }
  if (btn) { btn.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => { btn.textContent = 'Copy'; }, 1800); }
  announce(ok ? 'Code copied to clipboard.' : 'Could not copy. Select the code and copy it manually.');
}
function addMsg(who, text, link) {
  const log = $('chatlog'); if (!log) return;
  const d = document.createElement('div'); d.className = 'msg ' + who; if (who === 'nova') richInto(d, text); else d.textContent = text;
  if (link && /^https:\/\//.test(link.url)) { const a = document.createElement('a'); a.href = link.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.className = 'msglink'; a.textContent = link.label + ' ↗'; d.appendChild(document.createElement('br')); d.appendChild(a); }
  log.appendChild(d);
  while (log.children.length > 60) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight; return d;
}
async function groq(messages) {   // non-streaming call (camera remarks); first message is the system prompt
  const sys = messages[0] && messages[0].role === 'system' ? messages[0].content : systemPrompt();
  return LLMX.chat({system: sys, messages: messages.filter(m => m.role !== 'system'), maxTokens: 220});
}
async function groqLegacy(messages) {
  if (BRAIN) { try { return await BRAIN.llmChat(messages); } catch (e) { const er = new Error(e.message); er.status = /401|invalid.*key|unauthor/i.test(e.message) ? 401 : /429|rate/i.test(e.message) ? 429 : 0; throw er; } }
  const body = {model: CHAT.model, messages, temperature: 0.85, max_completion_tokens: 400, response_format: {type: 'json_object'}};
  if (/gpt-oss/.test(CHAT.model)) body.reasoning_effort = 'low';
  let r = await fetch('https://api.groq.com/openai/v1/chat/completions', {method: 'POST', headers: {Authorization: 'Bearer ' + CHAT.key, 'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  if (r.status === 400) { delete body.response_format; r = await fetch('https://api.groq.com/openai/v1/chat/completions', {method: 'POST', headers: {Authorization: 'Bearer ' + CHAT.key, 'Content-Type': 'application/json'}, body: JSON.stringify(body)}); }
  if (!r.ok) { const e = new Error('groq ' + r.status); e.status = r.status; throw e; }
  const j = await r.json(); return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}
function parseReply(txt) {
  txt = String(txt || '').trim(); let o = null;
  if (/^\s*\{[\s\S]*"say"[\s\S]*\}\s*$/.test(txt)) try { o = JSON.parse(txt.match(/\{[\s\S]*\}/)[0]); } catch (e) {}   // older JSON-style replies
  if (!o) {
    o = {}; const ctl = txt.match(/\[\[([\s\S]*?)\]\]\s*$/);
    if (ctl) { txt = txt.slice(0, ctl.index).trim();
      for (const part of ctl[1].split(';')) { const k = (part.split(':')[0] || '').trim().toLowerCase(), v = (part.split(':').slice(1).join(':') || '').trim().toLowerCase(); if (!v) continue;
        if (k === 'do' || k === 'actions') o.actions = v.split(/[,\s]+/).filter(Boolean); else if (k === 'mood') o.mood = v; else if (k === 'outfit') o.outfit = v; } }
    o.say = txt;
  }
  o.say = String(o.say || '').replace(/(^|\s)\*[^*\n`]{1,60}\*(?=\s|$)/g, ' ').trim().slice(0, 6000);   // drop *stage directions*, keep **bold**
  return o;
}
const visibleText = t => String(t).replace(/\[\[[\s\S]*$/, '').trimEnd();
function applyReply(o) {
  if (o.mood && AUTO_MOODS.includes(o.mood) && o.mood !== MOOD.name && MOODCTL.auto) { setMood(o.mood, false, 'auto'); if (MOODENG) MOODENG.force(o.mood); }
  if (o.outfit && OUTFIT_LABEL[o.outfit] && o.outfit !== OUTFIT.name) setOutfit(o.outfit, false);
  const done = queueActions(Array.isArray(o.actions) ? o.actions : []);
  if (o.say) { say(o.say); if (o.el) richInto(o.el, o.say); else addMsg('nova', o.say); if (BRAIN) BRAIN.remember('nova', speakable(o.say).slice(0, 300)); }
  return done;
}
async function sendChat(text, via) {
  text = String(text || '').trim(); if (!text) return;
  addMsg('you', text); hear(text, via);
  const u = UTIL.parse(text);   // notes, tasks, reminders and timers run on-device, even with a model connected
  if (u) { say(u.say); addMsg('nova', u.say); if (BRAIN) BRAIN.remember('nova', u.say); return; }
  if (!aiReady()) { REPLY_LINK.v = null; const r = offlineReply(text); if (r) addMsg('nova', r, REPLY_LINK.v); return; }
  if (CHAT.busy) return; CHAT.busy = true; setChatStatus('NOVA is thinking…');
  CHAT.history.push({role: 'user', content: text}); CHAT.history = CHAT.history.slice(-16);
  let el = null, lastPaint = 0;
  try {
    const full = await LLMX.chat({system: systemPrompt(), messages: CHAT.history, onToken: so => {   // stream tokens into a live bubble
      if (!el) { el = addMsg('nova', ''); el.classList.add('streaming'); el.setAttribute('aria-busy', 'true'); setChatStatus('NOVA is typing…'); }
      const now = performance.now(); if (now - lastPaint < 60) return; lastPaint = now;
      richInto(el, visibleText(so)); const log = $('chatlog'); log.scrollTop = log.scrollHeight;
    }});
    const o = parseReply(full); if (el) { el.classList.remove('streaming'); el.removeAttribute('aria-busy'); o.el = el; }
    if (!o.say && !(o.actions || []).length) o.say = 'Hmm, I blanked for a second. Say that again?';
    CHAT.history.push({role: 'assistant', content: full.slice(0, 4000)});
    applyReply(o);
  } catch (e) {
    if (el) el.remove();
    const pname = LLMX.info().label;
    const msg = e.message === 'ollama-unreachable' ? 'I can’t reach Ollama on this computer. Start Ollama with OLLAMA_ORIGINS allowing this site, then try again.' : e.status === 401 || e.status === 403 ? `That ${pname} key didn’t work. Check it in Menu, Brain.` : e.status === 404 ? `${pname} doesn’t know that model name. Check it in Menu, Brain.` : e.status === 429 ? `${pname} says we’re going too fast. Give me a few seconds.` : 'I lost my connection for a second. Try again?';
    say(msg); addMsg('sys', msg);
    const acts = localActions(text); if (acts.length) queueActions(acts);
  } finally { CHAT.busy = false; setChatStatus(''); }
}
async function chatVision(cls, all) {   // spontaneous remark about something new in view
  const now = performance.now(); if (CHAT.busy || now - CHAT.lastVision < 15000) return react(cls);
  CHAT.lastVision = now; CHAT.busy = true;
  try {
    const o = parseReply(await groq([{role: 'system', content: systemPrompt()}, ...CHAT.history.slice(-6),
      {role: 'user', content: `[camera event — not typed by the user] You just noticed a ${cls}${all.length > 1 ? ' (also in view: ' + [...new Set(all)].filter(c => c !== cls).join(', ') + ')' : ''}. Say one short spontaneous remark about it in character, as if talking to the user. Actions optional.`}]));
    CHAT.history.push({role: 'assistant', content: o.say}); CHAT.history = CHAT.history.slice(-16);
    applyReply(o);
  } catch (e) { react(cls); } finally { CHAT.busy = false; }
}
function setChatStatus(t) { const el = $('voicestatus'); if (el && CHAT.mode === 'voice') el.textContent = t || (CHAT.listening ? 'Listening… just talk to NOVA.' : 'Tap the button and talk to NOVA.'); const ci = $('chatinput'); if (ci) ci.placeholder = t || 'Message NOVA… e.g. “do a backflip”'; }
function chatMic(on) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (on && !SR) { bubble('Voice input isn’t supported in this browser — try Chrome.'); return; }
  if (on) {
    if (OBS.listening) stopListening();
    if (CHAT.rec) return;
    const r = new SR(); r.lang = 'en-US'; r.continuous = true; r.interimResults = false;
    r.onresult = e => { const res = e.results[e.results.length - 1]; if (!res.isFinal || SPEECH.on || performance.now() - SPEECH.last < 700 && SPEECH.on) return; sendChat(res[0].transcript, 'voice'); };
    r.onend = () => { if (CHAT.listening) try { r.start(); } catch (e) {} };
    r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { CHAT.listening = false; chatMic(false); mediaProblem(e, 'microphone', () => chatMic(true)); } };
    r.onspeechstart = () => { PRES.hearing = performance.now(); hush(); }; r.onspeechend = () => { PRES.hearing = 0; };
    CHAT.rec = r; CHAT.listening = true; try { r.start(); } catch (e) {}
    if (SPEECH.muted) toggleVoice();
  } else { CHAT.listening = false; if (CHAT.rec) try { CHAT.rec.stop(); } catch (e) {} CHAT.rec = null; }
  for (const id of ['chatmic', 'voicemic']) { const b = $(id); if (b) { b.setAttribute('aria-pressed', String(CHAT.listening)); b.classList.toggle('on', CHAT.listening); } }
  const vm = $('voicemic'); if (vm) vm.textContent = CHAT.listening ? 'Listening… tap to stop' : 'Tap to talk';
  setChatStatus('');
}
/* interaction modes: chat (text + subtitles, no speech), both (text + mic + speech), voice (mic + speech, no text box) */
function setChatMode(m) {
  if (m === 'text') m = 'both';
  CHAT.mode = m; try { localStorage.setItem('nova.imode', m); } catch (e) {}
  document.body.classList.toggle('chat-voice', m === 'voice'); document.body.classList.toggle('chat-textonly', m === 'chat');
  document.querySelectorAll('[data-imode]').forEach(b => { const on = b.dataset.imode === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  if (m === 'chat') { if (!SPEECH.muted) toggleVoice(); chatMic(false); VOICE.stop(); }
  else if (SPEECH.muted) toggleVoice();
  if (!CHAT.open) return;
  if (m === 'voice') { chatMic(true); const vm = $('voicemic'); if (vm) vm.focus(); } else { if (m === 'chat') chatMic(false); const ci = $('chatinput'); if (ci) ci.focus(); }
  setChatStatus('');
}
function openChat(on) {
  CHAT.open = on; document.body.classList.toggle('chatting', on); $('chat').hidden = !on; if (on) $('bubble').classList.remove('show');
  if ($('chatbtn')) $('chatbtn').classList.toggle('on', on);
  if (on) {
    if (!$('chatlog').children.length) addMsg('nova', BRAIN && BRAIN.mem.name ? `Hey ${BRAIN.mem.name}! What's the scene today?` : 'Hey you! Talk to me about anything — or tell me to dance, twirl or change outfits.');
    setChatMode(CHAT.mode);
  } else chatMic(false);
}
$('chatform').addEventListener('submit', e => { e.preventDefault(); const v = $('chatinput').value; $('chatinput').value = ''; sendChat(v, 'text'); });
$('chatmic').addEventListener('click', () => chatMic(!CHAT.listening));
$('voicemic').addEventListener('click', () => chatMic(!CHAT.listening));
$('chatclose').addEventListener('click', () => openChat(false));

addEventListener('keydown', e => { if (e.key === 'Escape' && CHAT.open) openChat(false); });
window.__nova.queueActions = queueActions; window.__nova.sendChat = sendChat; window.__nova.openChat = openChat; window.__nova.ACT = ACT;

window.__nova.loadVision = loadVision; window.__nova.command = t => command(t);
async function startObserver() {
  if (MODE.ar === 'camera') stopCamera();
  try { await openCamera(MODE.facing || 'user'); } catch (e) { console.warn('camera unavailable', e); mediaProblem(e, 'camera', startObserver); return; }
  hideNotice('camera');
  MODE.ar = 'observer'; setStudio(true); document.body.classList.add('observer'); pipShow(true);
  setPose('idle'); TURN.yaw = 0; TURN.vel = 0; controls.enabled = false;             // stationary: she stays exactly where she is
  camera.position.set(0, 1.2, 3.3); controls.target.set(0, 1.0, 0); controls.update();
  if (SPEECH.muted) toggleVoice();
  startListening(); startDetection();
  await loadVision(); clearTimeout(OBS.raf); visionLoop();
  if (!OBS.vision) { $('detect').textContent = 'Face tracking offline'; announce('I can see you, but face and gesture tracking couldn’t load, so auto mood and wave-back are paused. Check your connection.'); }
  say(line('hello'));
}
function stopObserver() {
  pipShow(false); clearTimeout(OBS.raf); stopListening(); stopDetection(); controls.enabled = true; document.body.classList.remove('observer');
  const st = video.srcObject; if (st) st.getTracks().forEach(t => t.stop()); video.srcObject = null; video.classList.remove('mirror');
  MODE.ar = 'off'; setStudio(true); resetView();
}
/* ---- Observer picture-in-picture: your camera in a draggable rounded card, NOVA full screen */
const PIP = {el: null, min: false, corner: 'tr'};
function pipShow(on) {
  const box = $('pip'); if (!box) return;
  if (on) { box.querySelector('.pipvid').appendChild(video); box.hidden = false; pipCorner(PIP.corner); pipMin(PIP.min); video.play().catch(() => {}); }
  else { document.body.insertBefore(video, document.body.firstChild); box.hidden = true; box.style.cssText = ''; if (video.srcObject) video.play().catch(() => {}); }
}
function pipCorner(c) {
  const box = $('pip'); PIP.corner = c; box.style.left = box.style.top = box.style.right = box.style.bottom = '';
  box.dataset.corner = c; try { localStorage.setItem('nova.pipCorner', c); } catch (e) {}
}
function pipMin(m) { PIP.min = m; const box = $('pip'); box.classList.toggle('min', m); const b = $('pipmin'); if (b) { b.textContent = m ? 'Show' : 'Hide'; b.setAttribute('aria-pressed', m); b.setAttribute('aria-label', m ? 'Show your camera preview' : 'Hide your camera preview'); } }
try { const c = localStorage.getItem('nova.pipCorner'); if (c) PIP.corner = c; } catch (e) {}
{ // drag the PiP card anywhere, then it snaps to the nearest corner
  const box = $('pip'); let drag = null;
  box.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const r = box.getBoundingClientRect(); drag = {dx: e.clientX - r.left, dy: e.clientY - r.top}; box.setPointerCapture(e.pointerId); box.classList.add('dragging'); });
  box.addEventListener('pointermove', e => { if (!drag) return; box.dataset.corner = ''; box.style.right = box.style.bottom = 'auto'; box.style.left = (e.clientX - drag.dx) + 'px'; box.style.top = (e.clientY - drag.dy) + 'px'; });
  const end = e => { if (!drag) return; drag = null; box.classList.remove('dragging'); const r = box.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; pipCorner((cy < innerHeight / 2 ? 't' : 'b') + (cx < innerWidth / 2 ? 'l' : 'r')); };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('keydown', e => { const k = {ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 't', ArrowDown: 'b'}[e.key]; if (!k) return; e.preventDefault(); const c = PIP.corner; pipCorner(k === 'l' || k === 'r' ? c[0] + k : k + c[1]); });
}
async function flipCamera() { if (MODE.ar !== 'observer' && MODE.ar !== 'camera') return; try { await openCamera(MODE.facing === 'user' ? 'environment' : 'user'); } catch (e) {} }
function setMood(name, speak, source = 'user') {
  if (name === 'auto') { MOODCTL.auto = true; if (MOODENG) { MOODENG.setAuto(true); MOODENG.force(MOOD.name); } }
  else {
    if (!MOODS[name]) return;
    if (source === 'user') { MOODCTL.auto = false; hush(); if (MOODENG) { MOODENG.setAuto(false); MOODENG.force(name); } }
    MOOD.name = name; EXPRESSION.preset = MOODS[name].expr; document.body.dataset.mood = name;
    if (name === 'lingerie' && OUTFIT.name !== 'lingerie') setOutfit('lingerie', false);
  }
  try { localStorage.setItem('nova.moodctl', JSON.stringify({auto: MOODCTL.auto, mood: MOOD.name})); } catch (e) {}
  document.querySelectorAll('button[data-mood]').forEach(b => { const on = MOODCTL.auto ? b.dataset.mood === 'auto' : b.dataset.mood === MOOD.name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  document.querySelectorAll('.moodnow').forEach(e => { e.textContent = (MOODCTL.auto ? 'Auto · ' : 'Locked · ') + (MOOD_LABEL[MOOD.name] || MOOD.name); });
  document.querySelectorAll('button[data-mctl]').forEach(b => { const on = (b.dataset.mctl === 'auto') === MOODCTL.auto; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  if (speak && name !== 'auto') say(pick(ML(LINES).mood));
}
const MOOD_LABEL = {flirty: 'Flirty', happy: 'Happy', sad: 'Sad', seduced: 'Seduced', empathy: 'Empathy', sympathy: 'Sympathy', lingerie: 'Lingerie Mode'};
if (MOODENG) MOODENG.on(ev => {
  if (ev.type === 'mood' && MOODCTL.auto) {
    setMood(ev.to, false, 'auto');
    if ((ev.to === 'empathy' || ev.to === 'sympathy') && performance.now() - SPEECH.last > 7000 && !CHAT.busy) say(pick(LINES[ev.to].mood));
  }
  if (ev.type === 'face' && MODE.ar === 'observer' && BRAIN) {
    BRAIN.noteMood('face:' + ev.kind);
    if (cooldown('face_' + ev.kind, 40000)) { const l = BRAIN.faceLine(ev.kind); if (l) say(l); if (ev.kind === 'happy' || ev.kind === 'playful') face.pokeT = 1.5; }
  }
});

/* =================================================================== body & appearance customizer */
const BODY_KEYS = ['bodyBustUp', 'bodyBustDown', 'bodyHipsUp', 'bodyHipsDown', 'bodyThighsUp', 'bodyThighsDown', 'bodyAthletic', 'bodySkinny', 'hairShort', 'hairLong'];
const PHYSIQUE = {slim: {athletic: 0, skinny: 0}, athletic: {athletic: 1, skinny: 0}, skinny: {athletic: 0, skinny: 1}};
const BODY_DEF = {bust: 1, hips: 1, thighs: 1, height: 175, hair: 1, physique: 'slim', eye: 'espresso', eyeHex: '#3b2414'};
const BODY = {...BODY_DEF, cur: {athletic: 0, skinny: 0, hair: 1}, meshes: [], custom: false};
try { Object.assign(BODY, JSON.parse(localStorage.getItem('nova.body') || '{}')); } catch (e) {}
BODY.cur = {...(PHYSIQUE[BODY.physique] || PHYSIQUE.slim), hair: BODY.hair};
function bodyMeshes() { const out = []; root.traverse(o => { if (o.isMesh && o.morphTargetDictionary && BODY_KEYS.some(k => k in o.morphTargetDictionary)) out.push(o); }); BODY.meshes = out; return out; }
function saveBody() { try { const {meshes, cur, custom, ...keep} = BODY; localStorage.setItem('nova.body', JSON.stringify(keep)); } catch (e) {} }
function bodyWeights() {
  const up = (v, max) => Math.max(0, (v - 1) / (max - 1)), dn = (v, min) => Math.max(0, (1 - v) / (1 - min));
  const h = BODY.cur.hair;   // 0 short bob · 1 collarbone lob · 2 long
  return {bodyBustUp: up(BODY.bust, 1.10), bodyBustDown: dn(BODY.bust, 0.85), bodyHipsUp: up(BODY.hips, 1.10), bodyHipsDown: dn(BODY.hips, 0.85),
    bodyThighsUp: up(BODY.thighs, 1.25), bodyThighsDown: dn(BODY.thighs, 0.80), bodyAthletic: BODY.cur.athletic, bodySkinny: BODY.cur.skinny,
    hairShort: Math.max(0, 1 - h), hairLong: Math.max(0, h - 1)};
}
function applyBody() {
  const W = bodyWeights();
  for (const m of BODY.meshes.length ? BODY.meshes : bodyMeshes()) for (const k in W) { const i = m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = W[k]; }
  const s = BODY.height / 175; root.scale.setScalar(s);            // origin sits at her soles, so the feet stay on the floor
  HOME.target.y = 1.0 * s; HOME.pos.y = 1.3 * s;
  // physics grounded in the new build: bust springs follow size, athletic is firmer, skinny a little lighter
  PHYS.body.stiff = 1 + 0.15 * BODY.cur.athletic - 0.08 * BODY.cur.skinny;
  for (const sp of SPRINGS) if (sp.mid) sp.gain = 1 / (0.9 + 0.1 * BODY.bust);
  if (skinMat && skinMat.normalScale) skinMat.normalScale.setScalar(0.7 + 0.15 * BODY.cur.athletic);
}
let bodyAnim = null;
function setPhysique(p) {
  if (!PHYSIQUE[p]) return; BODY.physique = p; BODY.custom = false; bodyRetarget(); saveBody(); bodyUI();
}
function bodyRetarget() { bodyAnim = {from: {...BODY.cur}, to: {...PHYSIQUE[BODY.physique], hair: BODY.hair}, t: 0}; }   // one blend toward the combined target, so overlapping picks never cancel each other
function setHairLength(v) { BODY.hair = v; bodyRetarget(); saveBody(); bodyUI(); }
function bodyTick(dt) {   // 0.35 s cubic blend between builds / hair lengths
  if (!bodyAnim) return; bodyAnim.t = Math.min(1, bodyAnim.t + dt / 0.35); const e = easeInOutCubic(bodyAnim.t);
  for (const k of ['athletic', 'skinny', 'hair']) if (k in bodyAnim.to) BODY.cur[k] = bodyAnim.from[k] + (bodyAnim.to[k] - bodyAnim.from[k]) * e;
  applyBody(); if (bodyAnim.t >= 1) bodyAnim = null;
}
function setBodySlider(k, v) { BODY[k] = v; if (k !== 'height') BODY.custom = true; applyBody(); saveBody(); bodyUI(); if (k !== 'height') focusBody(k); }
/* while a shape slider moves, ease the camera in on that region so the change is easy to see, then ease back */
const CAMF = {on: false, until: 0, home: null, aim: null, k: 0};
function focusBody(part) {
  if ((renderer.xr && renderer.xr.isPresenting) || MODE.ar !== 'off') return;
  const s = BODY.height / 175, y = {bust: 1.24, hips: 0.98, thighs: 0.74}[part] * s;
  if (!CAMF.on) CAMF.home = {pos: camera.position.clone(), target: controls.target.clone()};
  const dir = camera.position.clone().sub(controls.target); dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize();
  const side = part === 'hips' ? 0.35 : 0;   // a slight three-quarter angle reads hip width and glute shape better
  if (side) dir.applyAxisAngle(V3(0, 1, 0), side).normalize();
  const D = 1.45, sheet = innerWidth < 768 && !$('drawer').hidden;   // phone bottom sheet covers the lower ~72%: lift the region into the visible strip
  const ty = y - (sheet ? 0.68 * D * Math.tan(camera.fov * Math.PI / 360) : 0);
  CAMF.aim = {target: V3(root.position.x, root.position.y + ty, root.position.z), pos: V3(root.position.x, root.position.y + ty + 0.05, root.position.z).add(dir.multiplyScalar(D))};
  CAMF.on = true; CAMF.until = performance.now() + 2500;
}
function camFocusTick(dt) {
  if (!CAMF.on) return; const back = performance.now() > CAMF.until, goal = back ? CAMF.home : CAMF.aim;
  const a = 1 - Math.exp(-dt * (back ? 3 : 6));
  camera.position.lerp(goal.pos, a); controls.target.lerp(goal.target, a); controls.update();
  if (back && camera.position.distanceTo(goal.pos) < 0.005) { CAMF.on = false; }
}
function resetBody() { Object.assign(BODY, {bust: 1, hips: 1, thighs: 1, height: 175}); setPhysique('slim'); setHairLength(1); applyBody(); saveBody(); bodyUI(); }
const EYE_PRESETS = {espresso: ['Espresso brown', '#3b2414'], honey: ['Warm honey', '#a8681f'], hazel: ['Hazel green', '#6b6a2a'], ice: ['Ice blue', '#7fb6d9'], emerald: ['Emerald', '#1f8a5a'], violet: ['Violet', '#7a4bc4'], obsidian: ['Obsidian', '#141014']};
const EYEMAT = {u: null};
if (meshes.Eyes) {   // only the masked iris is tinted; sclera, limbal ring, stroma fibres and the wet cornea stay untouched
  const em = meshes.Eyes.material, gray = HAIR_TL.load('./assets/eye_iris_gray.png'), mask = HAIR_TL.load('./assets/eye_iris_mask.png');
  gray.flipY = false; gray.colorSpace = T.SRGBColorSpace; mask.flipY = false; mask.colorSpace = T.NoColorSpace;
  em.map = gray; EYEMAT.u = {irisTint: {value: C(BODY.eyeHex || '#3b2414')}, irisMask: {value: mask}};
  const base = em.onBeforeCompile;
  em.onBeforeCompile = (sh, r) => { if (base) base(sh, r); Object.assign(sh.uniforms, EYEMAT.u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 irisTint; uniform sampler2D irisMask;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n { float im = texture2D(irisMask, vMapUv).r; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * irisTint * 2.4, im); }\n#endif'); };
  em.customProgramCacheKey = () => 'eye-iris-tint-v1'; em.needsUpdate = true;
}
function setEyeColor(hex, preset) {
  BODY.eyeHex = hex; BODY.eye = preset || 'custom'; if (EYEMAT.u) EYEMAT.u.irisTint.value.set(hex);
  document.querySelectorAll('button[data-eye]').forEach(b => { const on = b.dataset.eye === BODY.eye; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  document.querySelectorAll('input.eyecustom').forEach(i => { i.value = hex; }); saveBody();
}
function bodyUI() {
  for (const k of ['bust', 'hips', 'thighs', 'height']) document.querySelectorAll(`input[data-body="${k}"]`).forEach(i => { i.value = BODY[k]; const o = i.parentElement.querySelector('output'); if (o) o.textContent = k === 'height' ? BODY.height + ' cm' : Math.round(BODY[k] * 100) + '%'; });
  document.querySelectorAll('button[data-physique]').forEach(b => { const on = !BODY.custom && b.dataset.physique === BODY.physique; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  document.querySelectorAll('.physnow').forEach(e => { e.textContent = BODY.custom ? 'Custom' : ({slim: 'Slim', athletic: 'Athletic', skinny: 'Skinny'}[BODY.physique]); });
  document.querySelectorAll('button[data-hairlen]').forEach(b => { const on = +b.dataset.hairlen === BODY.hair; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
bodyMeshes(); applyBody(); setEyeColor(BODY.eyeHex || '#3b2414', BODY.eye); bodyUI();   // restore the saved look
window.__nova.PACC = PACC; window.__nova.VOICE = VOICE; window.__nova.MODE = MODE; window.__nova.BODY = BODY; window.__nova.applyBody = applyBody; window.__nova.setPhysique = setPhysique; window.__nova.setEyeColor = setEyeColor; window.__nova.setHairLength = setHairLength;

/* =================================================================== presence: is NOVA listening / watching? */
const PRES = {mic: null, cam: null, hearing: 0, audio: null};
function earcon(up) {   // soft rising tone when the mic opens, falling when it closes
  try {
    const A = PRES.audio || (PRES.audio = new (window.AudioContext || window.webkitAudioContext)()); if (A.state === 'suspended') A.resume();
    const o = A.createOscillator(), g = A.createGain(), t0 = A.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(up ? 520 : 660, t0); o.frequency.exponentialRampToValueAtTime(up ? 880 : 390, t0 + 0.16);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    o.connect(g).connect(A.destination); o.start(t0); o.stop(t0 + 0.24);
  } catch (e) {}
}
function announce(text) { const a = $('pannounce'); if (!a) return; a.textContent = ''; setTimeout(() => { a.textContent = text; }, 60); }
function presenceTick() {
  const now = performance.now(), listening = CHAT.listening || OBS.listening;
  const mic = !listening ? 'off' : (PRES.hearing && now - PRES.hearing < 8000) ? 'hearing' : 'listening';
  const tr = video.srcObject && video.srcObject.getVideoTracks ? video.srcObject.getVideoTracks()[0] : null;
  const camOn = (MODE.ar === 'observer' || MODE.ar === 'camera') && !!tr && tr.readyState === 'live';
  const cam = !camOn ? 'off' : MODE.ar === 'observer' && OBS.waveT && now - OBS.waveT < 2500 ? 'wave' : MODE.ar === 'observer' && OBS.faceT && now - OBS.faceT < 1500 ? 'face' : (MODE.ar === 'observer' && !OBS.vision) ? (OBS.loading ? 'starting' : 'notrack') : 'watching';
  const MIC_TXT = {off: 'Mic off', listening: 'Listening', hearing: 'Hearing you…'}, CAM_TXT = {off: 'Camera off', starting: 'Camera on · starting vision', notrack: 'Camera on · tracking offline', watching: 'Watching', face: 'Sees your face', wave: 'Sees your wave'};
  if (mic !== PRES.mic) {
    const b = $('pmic'); if (b) { b.dataset.state = mic; b.querySelector('.ptxt').textContent = MIC_TXT[mic]; b.setAttribute('aria-pressed', mic !== 'off'); b.title = mic === 'off' ? 'Tap to let NOVA listen' : 'Tap to stop listening'; }
    if (PRES.mic !== null && (mic === 'off') !== (PRES.mic === 'off')) { earcon(mic !== 'off'); announce(mic === 'off' ? 'NOVA stopped listening.' : 'NOVA is listening.'); }
    PRES.mic = mic;
  }
  if (cam !== PRES.cam) {
    const b = $('pcam'); if (b) { b.dataset.state = cam; b.querySelector('.ptxt').textContent = CAM_TXT[cam]; b.setAttribute('aria-pressed', cam !== 'off'); b.title = cam === 'off' ? 'Tap to let NOVA see you (Observer)' : 'Tap to turn the camera off'; }
    const was = PRES.cam;
    if (was !== null && (cam === 'off') !== (was === 'off')) announce(cam === 'off' ? 'Camera off. NOVA can’t see you.' : 'Camera on. NOVA is watching.');
    else if (cam === 'face' && was !== 'face' && now - (PRES.faceAnn || -1e9) > 30000) { PRES.faceAnn = now; announce('NOVA can see your face.'); }
    PRES.cam = cam;
  }
}
setInterval(presenceTick, 250);

/* =================================================================== UI */
// main menu: shown on load and from the Menu button; starting from a tap also unlocks speech on phones
function showMenu(on) {
  document.body.classList.toggle('menu', on); $('menu').setAttribute('aria-hidden', on ? 'false' : 'true');
  if (on) { if (MODE.ar === 'camera') stopCamera(); if (MODE.ar === 'observer') stopObserver(); const xs = renderer.xr.getSession && renderer.xr.getSession(); if (xs) xs.end(); controls.autoRotate = true; controls.autoRotateSpeed = 0.6; }
  else controls.autoRotate = false;
  resize();
}
function startFrom(kind) {
  showMenu(false); resetView();
  if (kind === 'camera') toggleCamera();
  if (kind === 'observer') startObserver();
  if (kind === 'xr' && $('xrbtn')) $('xrbtn').click();
  if (kind === 'studio' && 'speechSynthesis' in window && !SPEECH.muted) say(pick(ML(LINES).hello));
  if (kind === 'chat') openChat(true);
}
if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-ar').then(ok => { if (ok) $('startxr').hidden = false; }).catch(() => {});
$('overlay').addEventListener('click', e => {
  VOICE.unlock();
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mood) setMood(b.dataset.mood, !document.body.classList.contains('menu'));
  if (b.dataset.outfit) setOutfit(b.dataset.outfit, !document.body.classList.contains('menu'));
  if (b.dataset.otab) { showGroup(b.dataset.otab); if (LAZY.has(b.dataset.otab)) loadParty().catch(() => {}); }
  if (b.dataset.tint) setTint(b.dataset.tint);
  if (b.dataset.hair) setHairColor(HAIR_PRESETS[b.dataset.hair][1], b.dataset.hair);
  if (b.dataset.light) setFlirtLight({cycle: b.dataset.light === 'cycle'});
  if (b.dataset.start) startFrom(b.dataset.start);
  if (b.id === 'menubtn') showMenu(true);
  if (b.id === 'observe') { if (MODE.ar === 'observer') stopObserver(); else startObserver(); }
  if (b.id === 'flip') flipCamera();
  if (b.id === 'listen') { if (OBS.listening) stopListening(); else startListening(); }
  if (b.id === 'chatbtn') return openChat(!CHAT.open);
  if (b.id === 'menuvoice') { toggleVoice(); b.textContent = SPEECH.muted ? 'Voice: off' : 'Voice: on'; b.classList.toggle('on', !SPEECH.muted); }
});
/* ---- Master Menu drawer */
function drawer(on) {
  const d = $('drawer'); if (on === undefined) on = d.hidden; d.hidden = !on; document.body.classList.toggle('drawer-open', on);
  $('drawerbtn').setAttribute('aria-expanded', on); $('drawerbtn').classList.toggle('on', on);
  if (on) { updateMemSum(); try { voiceUI(); } catch (e) {} brainUI(); renderNotes(); timerUI(); $('autosee').checked = CHAT.autoSee; d.querySelector('summary').focus(); }
  else $('drawerbtn').focus();
  resize();
}
function voiceUI() {
  const c = VOICE.cfg, eng = VOICE.engine();
  document.querySelectorAll('[data-veng]').forEach(b => { const on = b.dataset.veng === c.engine; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  document.querySelectorAll('[data-vacc]').forEach(b => { const on = b.dataset.vacc === c.accent; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const mask = k => k ? '••••••••' + k.slice(-4) : '';
  $('elkey').value = mask(c.elevenKey); $('oakey').value = mask(c.openaiKey); $('elus').value = c.elevenVoiceUS; $('elin').value = c.elevenVoiceIN; $('oavoice').value = c.openaiVoice;
  const sel = $('vdevice'); const keep = c.browserVoice; sel.innerHTML = '<option value="">Pick the most natural automatically</option>';
  for (const v of VOICE.listBrowserVoices()) { const o = document.createElement('option'); o.value = v.name; o.textContent = (v.natural ? '★ ' : '') + v.name + ' (' + v.lang + ')'; sel.appendChild(o); }
  sel.value = keep || '';
  const pv = VOICE.pickBrowserVoice(VOICE.accentFor(BRAIN ? BRAIN.mem.style : 'default'));
  $('vnow').textContent = 'Speaking with: ' + (eng === 'eleven' ? 'ElevenLabs streaming' : eng === 'openai' ? 'OpenAI speech (' + c.openaiVoice + ')' : 'device voice' + (pv ? ' — ' + pv.name : ''));
}
function brainUI(p) {
  const sel = $('llmprov'); if (!sel) return; p = p || LLMX.provider; sel.value = p; const i = PROVIDERS[p];
  const kw = $('llmkeywrap'), ew = $('llmepwrap'), mw = $('llmmodelwrap');
  kw.hidden = !i.needsKey && p !== 'custom'; ew.hidden = !(p === 'ollama' || p === 'custom'); mw.hidden = p === 'offline';
  const k = LLMX.key(p); $('llmkey').value = k ? '••••••••' + k.slice(-4) : ''; $('llmkey').placeholder = i.keyHint || 'optional';
  $('llmmodel').value = LLMX.model(p); $('llmmodel').placeholder = i.model || ''; $('llmendpoint').value = LLMX.endpoint(p);
  const hint = {offline: 'NOVA uses her built-in brain — no setup, no key, works offline.', groq: 'Fast and has a free tier. Create a key at console.groq.com.', openai: 'Create a key at platform.openai.com.', gemini: 'Create a key in Google AI Studio.', claude: 'Create a key at console.anthropic.com.', ollama: 'Runs on your own computer. Start Ollama with OLLAMA_ORIGINS set to this site’s address so the browser can reach it.', custom: 'Any OpenAI-compatible chat endpoint.'}[p];
  $('llmhint').textContent = hint; $('llmnow').textContent = 'Now using: ' + (LLMX.ready() ? LLMX.info().label + ' · ' + LLMX.model() : 'built-in brain');
}
function updateMemSum() { const e = $('memsum'); if (e) e.textContent = BRAIN ? (BRAIN.summary() || 'Nothing remembered yet.') : 'Memory unavailable.'; }
function setPhys(k, v) {
  if (k === 'chest') PHYS.chest = v; else if (k === 'hips') PHYS.hips = v; else if (k === 'hair') PHYS.hair.intensity = v; else if (k === 'cloth') { PHYS.cloth.intensity = v; PHYS.acc.intensity = v; }
  document.querySelectorAll(`input[data-phys="${k}"]`).forEach(i => { i.value = v; });
  try { localStorage.setItem('nova.physUI', JSON.stringify({chest: PHYS.chest, hips: PHYS.hips, hair: PHYS.hair.intensity, cloth: PHYS.cloth.intensity})); } catch (e) {}
}
try { const p = JSON.parse(localStorage.getItem('nova.physUI') || 'null'); if (p) for (const k of ['chest', 'hips', 'hair', 'cloth']) if (p[k] !== undefined) setPhys(k, Math.min(k === 'hair' || k === 'cloth' ? 1.5 : 1, +p[k])); } catch (e) {}
function resetAll() {
  setMove('idle'); ACT.name = null; resetView();
  for (const k of ['chest', 'hips', 'hair', 'cloth']) setPhys(k, 1);
  setFlirtLight({cycle: true, speed: 1}); setMood('flirty', false, 'auto'); setMood('auto', false);
  setOutfit('latex', false); controls.autoRotate = false;
  say('All reset. Fresh start.');
}
$('drawer').addEventListener('input', e => { const k = e.target.dataset.phys; if (k) setPhys(k, +e.target.value); const bk = e.target.dataset.body; if (bk) setBodySlider(bk, +e.target.value); if (e.target.classList.contains('eyecustom')) setEyeColor(e.target.value, 'custom'); });
$('overlay').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'pmic') { if (CHAT.listening || OBS.listening) { chatMic(false); stopListening(); } else if (MODE.ar === 'observer') startListening(); else { openChat(true); if (CHAT.mode === 'chat') setChatMode('both'); chatMic(true); } }
  if (b.id === 'pcam') { if (MODE.ar === 'observer') stopObserver(); else if (MODE.ar === 'camera') toggleCamera(); else startObserver(); }
  if (b.id === 'drawerbtn' || b.id === 'drawerclose') drawer(b.id === 'drawerbtn' ? undefined : false);
  if (b.dataset.mctl) setMood(b.dataset.mctl === 'auto' ? 'auto' : MOOD.name, false);
  if (b.dataset.imode) { setChatMode(b.dataset.imode); if (!CHAT.open && b.closest('#drawer')) openChat(true); }
  if (b.dataset.move) { setMove(b.dataset.move); if (b.dataset.move === 'twirl') say(pick(['Watch the hair!', 'Full spin!'])); }
  if (b.id === 'arcam') toggleCamera();
  if (b.id === 'voice') toggleVoice();
  if (b.id === 'tune') $('tuner').classList.toggle('open');
  if (b.id === 'resetall') resetAll();
  if (b.id === 'pipflip') flipCamera();
  if (b.id === 'pipmin' || b.id === 'pipmin2') pipMin(!PIP.min);
  if (b.dataset.physique) setPhysique(b.dataset.physique);
  if (b.dataset.hairlen) setHairLength(+b.dataset.hairlen);
  if (b.dataset.eye) setEyeColor(EYE_PRESETS[b.dataset.eye][1], b.dataset.eye);
  if (b.id === 'bodyreset') resetBody();
  if (b.id === 'gobody') { const d = [...$('drawer').querySelectorAll('details')].find(x => /Appearance/.test(x.querySelector('summary').textContent)); if (d) { d.open = true; const t = $('bodyhead'); if (t) t.scrollIntoView({behavior: 'smooth', block: 'start'}); } }
  if (b.dataset.veng) { VOICE.save({engine: b.dataset.veng}); voiceUI(); }
  if (b.dataset.vacc) { VOICE.save({accent: b.dataset.vacc}); voiceUI(); }
  if (b.id === 'vsave' || b.id === 'vtest') {
    const o = {elevenVoiceUS: $('elus').value.trim(), elevenVoiceIN: $('elin').value.trim(), openaiVoice: $('oavoice').value, browserVoice: $('vdevice').value};
    const ek = $('elkey').value.trim(), ok = $('oakey').value.trim(); if (ek && !ek.startsWith('••')) o.elevenKey = ek; if (ok && !ok.startsWith('••')) o.openaiKey = ok;
    VOICE.save(o); voiceUI(); SPEECH.warned = false;
    if (b.id === 'vtest') { if (SPEECH.muted) toggleVoice(); if (CHAT.mode === 'chat') setChatMode('both'); VOICE.speak(VOICE.accentFor(BRAIN ? BRAIN.mem.style : 'default') === 'in' ? 'Hi! This is how I sound now. Chai pe chalein? Tell me what you think.' : 'Hey… this is how I sound now. Pretty natural, right? Tell me what you think.', {mood: MOOD.name, style: BRAIN ? BRAIN.mem.style : 'default'}); }
    else bubble('Voice settings saved.');
  }
  if (b.id === 'vclear') { VOICE.clearKeys(); voiceUI(); bubble('Voice keys removed. Using my device voice.'); }
  if (b.id === 'memclear') { if (BRAIN) BRAIN.clearMemory(); updateMemSum(); bubble('Memory cleared.'); }
  if (b.id === 'llmsave') {
    const p = $('llmprov').value, k = $('llmkey').value.trim(), o = {model: $('llmmodel').value.trim()};
    if (k && !k.startsWith('••')) o.key = k; if (p === 'ollama' || p === 'custom') o.endpoint = $('llmendpoint').value.trim();
    LLMX.set(p, o); CHAT.autoSee = $('autosee').checked; CHAT.history = [];
    try { localStorage.setItem('nova.autoSee', CHAT.autoSee ? '1' : '0'); } catch (e) {}
    brainUI(); const m = LLMX.ready() ? `Brain switched to ${LLMX.info().label}.` : p === 'offline' ? 'Using my built-in brain.' : `Saved — add your ${LLMX.info().label} key to switch.`; bubble(m); announce(m);
  }
  if (b.id === 'llmtest') { if (!aiReady()) { announce('Add a key first, then test.'); bubble('Add a key first, then test.'); } else { openChat(true); sendChat('Say hi in one short sentence so I know you are connected.', 'chat'); } }
  if (b.id === 'llmclear') { LLMX.forget(); brainUI(); const m = 'Key removed for ' + LLMX.info().label + '. Using my built-in brain unless another is set.'; bubble(m); announce(m); }
  if (b.id === 'noteadd') { const inp = $('noteinput'), v = inp.value.trim(); if (v) { const kind = $('notekind').value; const it = UTIL.add(kind, v); inp.value = ''; announce((kind === 'task' ? 'Task added: ' : 'Note saved: ') + it.text); inp.focus(); } }
  if (b.dataset.ndel) { const it = UTIL.remove(b.dataset.ndel); if (it) announce('Deleted: ' + it.text); const f = $('noteinput'); if (f) f.focus(); }
  if (b.id === 'noteclear') { const n = UTIL.clearDone(); announce(n ? `Cleared ${n} finished.` : 'Nothing finished to clear.'); }
  if (b.dataset.tmin) { const m = +b.dataset.tmin; UTIL.startTimer(m * 6e4, m === 25 ? 'Pomodoro focus' : 'Focus timer', m === 25 ? 'pomodoro' : 'timer'); announce(`${m} minute ${m === 25 ? 'pomodoro' : 'timer'} started.`); }
  if (b.id === 'tmpause') { if (UTIL.timer && UTIL.timer.paused) UTIL.resume(); else UTIL.pause(); announce(UTIL.timer ? (UTIL.timer.paused ? 'Timer paused.' : 'Timer resumed.') : ''); }
  if (b.id === 'tmstop') { UTIL.stop(); announce('Timer cancelled.'); }
});
$('llmprov').addEventListener('change', e => brainUI(e.target.value));
$('drawer').addEventListener('change', e => { if (e.target.dataset && e.target.dataset.nid) { const it = UTIL.toggle(e.target.dataset.nid, e.target.checked); if (it) announce((it.done ? 'Done: ' : 'Reopened: ') + it.text); } });
$('noteinput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('noteadd').click(); } });
$('ptimer').addEventListener('click', () => { if (!UTIL.timer) return; if (UTIL.timer.paused) UTIL.resume(); else UTIL.pause(); announce(UTIL.timer.paused ? 'Timer paused.' : 'Timer resumed.'); });
timerUI(); if (UTIL.timer && UTIL.timer.missed) { UTIL.tick(); }
$('autosee').addEventListener('change', e => { CHAT.autoSee = e.target.checked; try { localStorage.setItem('nova.autoSee', CHAT.autoSee ? '1' : '0'); } catch (er) {} });
// keyboard: M menu, O Observer, hold Space to talk (not while typing)
const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
addEventListener('keydown', e => {
  if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || document.body.classList.contains('menu')) return;
  if (e.key === 'm' || e.key === 'M') { e.preventDefault(); drawer(); }
  else if (e.key === 'o' || e.key === 'O') { e.preventDefault(); if (MODE.ar === 'observer') stopObserver(); else startObserver(); }
  else if (e.code === 'Space' && !e.repeat && !e.target.closest('button,summary')) { e.preventDefault(); if (!CHAT.open) openChat(true); if (CHAT.mode === 'chat') setChatMode('both'); chatMic(true); PTT.on = true; }
  else if (e.key === 'Escape' && !$('drawer').hidden) drawer(false);
});
const PTT = {on: false};
addEventListener('keyup', e => { if (e.code === 'Space' && PTT.on) { PTT.on = false; setTimeout(() => chatMic(false), 600); } });
renderer.domElement.addEventListener('pointerdown', () => { $('hint').style.opacity = 0; }, {once: true});
const toNDC = e => { const r = cv.getBoundingClientRect(); return new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); };
addEventListener('pointermove', e => { if (e.target === cv && !TURN.drag) { GAZE.ndc.copy(toNDC(e)); GAZE.t = performance.now() / 1000; } });
let downAt = null;
cv.addEventListener('pointerdown', e => { downAt = {x: e.clientX, y: e.clientY, t: performance.now()}; hush(); VOICE.unlock(); });
cv.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6 || performance.now() - downAt.t > 450) return;
  const ndc = toNDC(e); _ray.setFromCamera(ndc, camera);
  const pick = []; root.traverse(o => { if (o.isMesh && o.visible) pick.push(o); });
  const hit = _ray.intersectObjects(pick, false)[0]; if (!hit) return;
  poke(hit.object.name, hit.point, _ray.ray.direction);
});
// click interaction: hair, waist chains and the ID tag get a physical flick in the click direction;
// clicking anywhere else on her makes her glance at that spot and smile
function poke(name, p, dir) {
  const group = /^Hair/.test(name) ? 'hair' : /^(Waist_Chains|NOVA_Tag)/.test(name) ? 'acc' : null;
  if (group) {
    const mag = group === 'hair' ? 0.012 : 0.02;
    for (const c of CHAINS) { if (c.g !== group) continue;
      const tip = c.cur[c.cur.length - 1], dd = tip.distanceTo(p), w = Math.max(0, 1 - dd / (group === 'hair' ? 0.16 : 0.12)); if (!w) continue;
      c.cur.forEach((q, i) => c.prev[i].copy(q).addScaledVector(dir, -mag * w * (i + 1) / c.cur.length)); }
  } else {
    GAZE.focus = p.clone(); GAZE.focusT = performance.now() / 1000;
    face.pokeT = 1.2;
  }
}
addEventListener('keydown', e => { const m = {1: 'speak', 2: 'think', 3: 'listen', 4: 'bye', 5: 'twirl'}[e.key]; if (m) setPose(m); if (e.key === 'r') { camera.position.copy(HOME.pos); controls.target.copy(HOME.target); } });
const fontsReady = document.fonts ? Promise.race([Promise.all([document.fonts.load('800 40px Orbitron'), document.fonts.load('700 40px "Noto Sans JP"', '未来')]), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve();
await fontsReady.catch(() => {});
buildSigns(); applyQuality(Math.min(innerWidth, innerHeight) < 700 ? 'lite' : 'hd'); setLoad(''); document.body.classList.add('ready');
{ let sv = null; try { sv = JSON.parse(localStorage.getItem('nova.moodctl') || 'null'); } catch (e) {}
  if (sv && sv.auto === false && MOODS[sv.mood] && sv.mood !== 'lingerie') setMood(sv.mood, false);   // keep a locked mood across visits
  else { setMood('flirty', false, 'auto'); setMood('auto', false); } }                                 // default: Auto
setOutfit('latex', false); showMenu(true);
renderer.setAnimationLoop(frame);
})();
}

/* ---------------- installable web app (Chrome "Install app" / Add to Home screen) ---------------- */
{
  const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  if (standalone()) document.body.classList.add('standalone');
  let deferred = null; const btn = document.getElementById("installbtn");
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; if (btn) btn.hidden = false; });
  addEventListener('appinstalled', () => { deferred = null; if (btn) btn.hidden = true; document.body.classList.add('standalone'); });
  if (btn) btn.addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (e) {} deferred = null; btn.hidden = true; });
  if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  // keep the screen awake while NOVA is in AR or observer mode
  let lock = null;
  const wake = async on => { try { if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } else if (!on && lock) { await lock.release(); lock = null; } } catch (e) {} };
  new MutationObserver(() => wake(document.body.classList.contains('ar') || document.body.classList.contains('observer'))).observe(document.body, {attributes: true, attributeFilter: ['class']});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(document.body.classList.contains('ar') || document.body.classList.contains('observer')); });
}
