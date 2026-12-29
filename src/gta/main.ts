// ============================================================================
//  LOS SANTOS MINI — ett GTA 5-inspirerat bilspel (originala, proceduralla tillgångar)
//  Demonstrerar: PBR-material · Instancing · Normal maps · HDRI-sky · Soft shadows
//                 · Bloom · Reflections · Volumetric light · Motion blur
//  Teknik: Three.js (samma renderingspipeline som Blender använder i realtid).
// ============================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  makeAsphalt, makeStucco, makeConcrete, makeGroundTexture, makeBark, PBRSet,
} from './textures';

// ----------------------------- Konstanter ----------------------------------
const HALF = 620;            // stadens halva utsträckning (enhet: meter)
const BLOCK = 95;            // kvartersstorlek
const ROAD = 24;             // vägbredd
const SUN_POS = new THREE.Vector3(620, 360, -880);
const BUILDING_TEX = [
  '#cfc7b4', '#d8cfb8', '#c2b9a3', '#e3dccb', '#b7ad95', '#d0c4a6',
];

// ----------------------------- Renderer ------------------------------------
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;      // Soft shadows
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 6000);
camera.position.set(0, 12, 24);

const maxAniso = renderer.capabilities.getMaxAnisotropy();

// ----------------------------- HIMMEL / HDRI -------------------------------
const horizonColor = new THREE.Color('#f3b59a'); // sunset-pink horisont
const topColor = new THREE.Color('#3f7fc4');      // kalifornisk blå
const bottomColor = new THREE.Color('#caa98c');
const sunColor = new THREE.Color('#ffdca8');

function makeGlowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,250,235,1)');
  grad.addColorStop(0.2, 'rgba(255,225,180,0.9)');
  grad.addColorStop(0.5, 'rgba(255,190,140,0.35)');
  grad.addColorStop(1, 'rgba(255,180,130,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = makeGlowTexture();

const skyUniforms = {
  topColor: { value: topColor },
  horizonColor: { value: horizonColor },
  bottomColor: { value: bottomColor },
  sunColor: { value: sunColor },
  sunDir: { value: SUN_POS.clone().normalize() },
};
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: skyUniforms,
  vertexShader: `
    varying vec3 vDir;
    void main(){
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec3 vDir;
    uniform vec3 topColor, horizonColor, bottomColor, sunColor, sunDir;
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col;
      if(h > 0.0) col = mix(horizonColor, topColor, pow(clamp(h,0.0,1.0), 0.45));
      else        col = mix(horizonColor, bottomColor, pow(clamp(-h,0.0,1.0), 0.5));
      float s = max(dot(d, normalize(sunDir)), 0.0);
      col += sunColor * pow(s, 6.0) * 0.35;   // atmosfärisk glöd
      col += sunColor * pow(s, 350.0) * 4.0;  // solskiva (HDR > 1 -> bloom/godrays)
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const skyGeo = new THREE.SphereGeometry(4000, 32, 16);
const skyDome = new THREE.Mesh(skyGeo, skyMat);
scene.add(skyDome);

// Synlig solskiva + glöd (källa för bloom & volumetriskt ljus)
const sunMesh = new THREE.Mesh(
  new THREE.SphereGeometry(90, 24, 24),
  new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
);
sunMesh.position.copy(SUN_POS);
scene.add(sunMesh);
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTex, color: 0xffe6bf, blending: THREE.AdditiveBlending,
  transparent: true, depthWrite: false, toneMapped: false,
}));
sunGlow.scale.set(900, 900, 1);
sunGlow.position.copy(SUN_POS);
scene.add(sunGlow);

// HDRI-liknande omgivningskarta via PMREM från en ren himmelsscen
const skyScene = new THREE.Scene();
const skyDome2 = new THREE.Mesh(skyGeo, skyMat);
skyScene.add(skyDome2);
const sunGlow2 = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTex, color: 0xffe6bf, blending: THREE.AdditiveBlending,
  transparent: true, depthWrite: false, toneMapped: false,
}));
sunGlow2.scale.set(900, 900, 1);
sunGlow2.position.copy(SUN_POS);
skyScene.add(sunGlow2);
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(skyScene, 0.04);
const envTex = envRT.texture;
scene.environment = envTex;          // Reflections (PBR-envmap)
skyScene.clear();
pmrem.dispose();

// ----------------------------- LJUS ----------------------------------------
const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x6b5a44, 0.55);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.position.copy(SUN_POS);
sun.target.position.set(0, 0, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 3200;
const sc = sun.shadow.camera as THREE.OrthographicCamera;
sc.left = -HALF * 1.15; sc.right = HALF * 1.15;
sc.top = HALF * 1.15; sc.bottom = -HALF * 1.15;
sc.updateProjectionMatrix();
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 6;               // Soft shadows (PCF-soft)
scene.add(sun);
scene.add(sun.target);

scene.fog = new THREE.Fog(horizonColor.clone().getHex(), HALF * 0.9, HALF * 2.4);

// ----------------------------- MATERIAL-REGISTER ---------------------------
const normalMats: THREE.MeshStandardMaterial[] = [];
function track(mat: THREE.MeshStandardMaterial) { normalMats.push(mat); return mat; }

// ----------------------------- MARK / VÄG ----------------------------------
const groundPBR = makeGroundTexture({ size: 4096, half: HALF, blockSize: BLOCK, roadWidth: ROAD, seed: 99 });
const groundMat = track(new THREE.MeshStandardMaterial({
  map: groundPBR.map,
  normalMap: groundPBR.normalMap,
  normalScale: new THREE.Vector2(0.6, 0.6),
  roughness: 0.82,
  metalness: 0.0,
  envMapIntensity: 0.5,        // subtil himmelsreflektion på våt asfalt
}));
groundMat.map!.anisotropy = maxAniso;
groundMat.normalMap!.anisotropy = maxAniso;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, 2 * HALF), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Ocean (kust) på -Z-sidan för Los Santos-känsla
const oceanMat = new THREE.MeshStandardMaterial({
  color: 0x2b6ea8, roughness: 0.12, metalness: 0.0, envMapIntensity: 1.2,
});
const ocean = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, 2 * HALF), oceanMat);
ocean.rotation.x = -Math.PI / 2;
ocean.position.set(0, -3, -HALF * 1.9);
scene.add(ocean);

// ----------------------------- STAD (INSTANCING) --------------------------
const dummy = new THREE.Object3D();
const buildings: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];

const stuccoPBR: PBRSet[] = BUILDING_TEX.map((c, i) => makeStucco(256, 11 + i * 7, c));
const stuccoMat = track(new THREE.MeshStandardMaterial({
  map: stuccoPBR[0].map, normalMap: stuccoPBR[0].normalMap,
  roughness: 0.86, metalness: 0.0,
}));
const glassMat = track(new THREE.MeshStandardMaterial({
  color: 0x9fc6e0, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.5, // Reflections
}));

// Planera byggnader per kvarter
interface Plan { x: number; z: number; w: number; d: number; h: number; glass: boolean; color: number }
const plan: Plan[] = [];
const rnd = (() => { let s = 1234; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
const nB = Math.round(HALF / BLOCK);
for (let gx = -nB; gx <= nB; gx++) {
  for (let gz = -nB; gz <= nB; gz++) {
    const cx = gx * BLOCK;
    const cz = gz * BLOCK;
    const distC = Math.hypot(cx, cz);
    const tall = distC < BLOCK * 2.2;       // skyskrapor i centrum
    const count = 1 + ((rnd() * (tall ? 2 : 3)) | 0);
    for (let k = 0; k < count; k++) {
      const w = 26 + rnd() * 26;
      const d = 26 + rnd() * 26;
      const margin = ROAD / 2 + 8;
      const ox = (rnd() - 0.5) * (BLOCK - w - margin * 2);
      const oz = (rnd() - 0.5) * (BLOCK - d - margin * 2);
      let h = 24 + rnd() * 60;
      if (tall) h = 120 + rnd() * 220;
      const glass = tall ? rnd() > 0.4 : rnd() > 0.85;
      const col = new THREE.Color(BUILDING_TEX[(rnd() * BUILDING_TEX.length) | 0]);
      plan.push({ x: cx + ox, z: cz + oz, w, d, h, glass, color: col.getHex() });
    }
  }
}
const glassPlans = plan.filter((p) => p.glass);
const stuccoPlans = plan.filter((p) => !p.glass);

function fillInstanced(mesh: THREE.InstancedMesh, list: Plan[], useMap: boolean) {
  list.forEach((p, i) => {
    dummy.position.set(p.x, p.h / 2, p.z);
    dummy.scale.set(p.w, p.h, p.d);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (!useMap) mesh.setColorAt(i, new THREE.Color(p.color));
    buildings.push({ minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2 });
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const stuccoMesh = new THREE.InstancedMesh(boxGeo, stuccoMat, stuccoPlans.length);
stuccoMesh.castShadow = true; stuccoMesh.receiveShadow = true;
fillInstanced(stuccoMesh, stuccoPlans, true);
scene.add(stuccoMesh);

const glassMesh = new THREE.InstancedMesh(boxGeo, glassMat, Math.max(1, glassPlans.length));
glassMesh.castShadow = true; glassMesh.receiveShadow = true;
glassPlans.forEach((p, i) => {
  dummy.position.set(p.x, p.h / 2, p.z);
  dummy.scale.set(p.w, p.h, p.d);
  dummy.updateMatrix();
  glassMesh.setMatrixAt(i, dummy.matrix);
  buildings.push({ minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2 });
});
glassMesh.instanceMatrix.needsUpdate = true;
scene.add(glassMesh);

// ----------------------------- PROPS (INSTANCING) -------------------------
// Palmträd: stam + krona
const barkPBR = makeBark();
const trunkMat = track(new THREE.MeshStandardMaterial({
  map: barkPBR.map, normalMap: barkPBR.normalMap, roughness: 0.95, metalness: 0.0,
}));
const leafMat = track(new THREE.MeshStandardMaterial({
  color: 0x3d8c5c, roughness: 0.7, metalness: 0.0,
}));
const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 9, 8);
const leafGeo = new THREE.IcosahedronGeometry(3.4, 1);
const palmCount = 220;
const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, palmCount);
trunkMesh.castShadow = leafMesh.castShadow = true;
const palmPos: THREE.Vector3[] = [];
for (let i = 0; i < palmCount; i++) {
  const gx = (Math.floor(rnd() * (2 * nB + 1)) - nB) * BLOCK;
  const gz = (Math.floor(rnd() * (2 * nB + 1)) - nB) * BLOCK;
  const side = rnd() > 0.5 ? 1 : -1;
  const along = (rnd() - 0.5) * (BLOCK - ROAD);
  const px = gx + side * (ROAD / 2 + 6);
  const pz = gz + along;
  palmPos.push(new THREE.Vector3(px, 0, pz));
  dummy.position.set(px, 4.5, pz); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, rnd() * 6.28, 0);
  dummy.updateMatrix(); trunkMesh.setMatrixAt(i, dummy.matrix);
  dummy.position.set(px, 9, pz); dummy.scale.set(1 + rnd() * 0.4, 1, 1 + rnd() * 0.4);
  dummy.rotation.set(0, rnd() * 6.28, 0); dummy.updateMatrix(); leafMesh.setMatrixAt(i, dummy.matrix);
}
trunkMesh.instanceMatrix.needsUpdate = true;
leafMesh.instanceMatrix.needsUpdate = true;
scene.add(trunkMesh, leafMesh);

// Gatlyktor (emissive -> bloom)
const poleGeo = new THREE.CylinderGeometry(0.25, 0.3, 11, 6);
const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.6, metalness: 0.4 });
const lampGeo = new THREE.SphereGeometry(0.7, 10, 10);
const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffcf7a, emissiveIntensity: 4 });
const lampCount = 300;
const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
const lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, lampCount);
poleMesh.castShadow = true;
for (let i = 0; i < lampCount; i++) {
  const gx = (Math.floor(rnd() * (2 * nB + 1)) - nB) * BLOCK;
  const gz = (Math.floor(rnd() * (2 * nB + 1)) - nB) * BLOCK;
  const side = rnd() > 0.5 ? 1 : -1;
  const px = gx + side * (ROAD / 2 + 2);
  const pz = gz + (rnd() - 0.5) * (BLOCK - ROAD);
  dummy.position.set(px, 5.5, pz); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0);
  dummy.updateMatrix(); poleMesh.setMatrixAt(i, dummy.matrix);
  dummy.position.set(px, 11, pz); dummy.updateMatrix(); lampMesh.setMatrixAt(i, dummy.matrix);
}
poleMesh.instanceMatrix.needsUpdate = true;
lampMesh.instanceMatrix.needsUpdate = true;
scene.add(poleMesh, lampMesh);

// Neon-skyltar (emissive, bloom) på några byggnader
const neonColors = [0x3de0ff, 0x7a2ee8, 0xf26b7a, 0x2ead5c, 0xe8b73d];
const neonGroup = new THREE.Group();
for (let i = 0; i < 60; i++) {
  const p = plan[(rnd() * plan.length) | 0];
  const w = 6 + rnd() * 10;
  const h = 2 + rnd() * 3;
  const c = neonColors[(rnd() * neonColors.length) | 0];
  const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const side = rnd() > 0.5 ? 1 : -1;
  sign.position.set(p.x + side * (p.w / 2 + 0.3), p.h * (0.3 + rnd() * 0.5), p.z + (rnd() - 0.5) * p.d);
  sign.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  neonGroup.add(sign);
}
scene.add(neonGroup);

// ----------------------------- BIL -----------------------------------------
const car = new THREE.Group();
const paint = track(new THREE.MeshStandardMaterial({
  color: 0x1f4fa8, roughness: 0.22, metalness: 0.85, envMapIntensity: 1.6, // Reflections + PBR
}));
const glassCarMat = track(new THREE.MeshStandardMaterial({
  color: 0x111418, roughness: 0.05, metalness: 0.2, envMapIntensity: 1.4,
}));
const tireMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.9, metalness: 0.0 });
const rimMat = track(new THREE.MeshStandardMaterial({ color: 0xc8cccf, roughness: 0.25, metalness: 1.0, envMapIntensity: 1.5 }));
const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 5 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1414, emissiveIntensity: 4 });

const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 4.6), paint);
body.position.y = 0.85; body.castShadow = true; car.add(body);
const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 2.2), paint);
cabin.position.set(0, 1.35, -0.2); cabin.castShadow = true; car.add(cabin);
const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 2.0), glassCarMat);
windshield.position.set(0, 1.38, -0.2); car.add(windshield);
const hood = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 1.4), paint);
hood.position.set(0, 1.05, 1.5); hood.castShadow = true; car.add(hood);

const wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.5, 16);
wheelGeo.rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.52, 12);
rimGeo.rotateZ(Math.PI / 2);
const wheels: THREE.Group[] = [];
const wheelPos: [number, number, number][] = [[1.05, 0.5, 1.5], [-1.05, 0.5, 1.5], [1.05, 0.5, -1.5], [-1.05, 0.5, -1.5]];
for (const [x, y, z] of wheelPos) {
  const wg = new THREE.Group();
  const t = new THREE.Mesh(wheelGeo, tireMat); t.castShadow = true; wg.add(t);
  const r = new THREE.Mesh(rimGeo, rimMat); wg.add(r);
  wg.position.set(x, y, z);
  car.add(wg); wheels.push(wg);
}
const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.15), headMat);
hl1.position.set(0.65, 0.85, 2.32); car.add(hl1);
const hl2 = hl1.clone(); hl2.position.x = -0.65; car.add(hl2);
const tl1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.12), tailMat);
tl1.position.set(0.65, 0.9, -2.32); car.add(tl1);
const tl2 = tl1.clone(); tl2.position.x = -0.65; car.add(tl2);

scene.add(car);

// Bilfysik (arcade)
const phys = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, wheelSpin: 0 };
const CAR_R = 2.4;
function resetCar() { phys.x = 0; phys.z = 40; phys.heading = Math.PI; phys.speed = 0; phys.steer = 0; }

function collide() {
  for (const b of buildings) {
    const nx = Math.max(b.minX, Math.min(phys.x, b.maxX));
    const nz = Math.max(b.minZ, Math.min(phys.z, b.maxZ));
    const dx = phys.x - nx, dz = phys.z - nz;
    const dist2 = dx * dx + dz * dz;
    if (dist2 < CAR_R * CAR_R) {
      const dist = Math.sqrt(dist2) || 0.001;
      const push = (CAR_R - dist);
      phys.x += (dx / dist) * push;
      phys.z += (dz / dist) * push;
      phys.speed *= 0.3;
    }
  }
}

// ----------------------------- POST-PROCESSING -----------------------------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight), 0.85, 0.6, 0.72 // Bloom
);
composer.addPass(bloom);

// Volumetriskt ljus (god-rays) – radial oskärpa från solens skärmposition
const GodRaysShader = {
  uniforms: {
    tDiffuse: { value: null as any },
    lightScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
    exposure: { value: 0.22 },
    decay: { value: 0.95 },
    density: { value: 0.9 },
    weight: { value: 0.5 },
    threshold: { value: 0.55 },
    intensity: { value: 1.0 },
    samples: { value: 60 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform vec2 lightScreenPos;
    uniform float exposure, decay, density, weight, threshold, intensity;
    uniform int samples;
    const int MAX = 64;
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      vec2 coord = vUv;
      vec2 delta = (vUv - lightScreenPos) * (1.0 / float(MAX)) * density;
      float illum = 1.0;
      vec3 rays = vec3(0.0);
      for(int i=0;i<MAX;i++){
        if(i>=samples) break;
        coord -= delta;
        vec4 s = texture2D(tDiffuse, coord);
        float lum = dot(s.rgb, vec3(0.299,0.587,0.114));
        float m = smoothstep(threshold, threshold+0.25, lum);
        rays += s.rgb * m * illum * weight;
        illum *= decay;
      }
      rays *= exposure;
      gl_FragColor = vec4(base.rgb + rays * intensity, base.a);
    }`,
};
const godrays = new ShaderPass(GodRaysShader as any);
composer.addPass(godrays);

// Motion blur (efterbild, styrka ökar med fart)
const afterimage = new AfterimagePass(0.0);
composer.addPass(afterimage);

composer.addPass(new OutputPass());

// Solens skärmposition för god-rays
const sunNDC = new THREE.Vector3();
const camDir = new THREE.Vector3();
function updateGodrays() {
  camera.getWorldDirection(camDir);
  const toSun = SUN_POS.clone().sub(camera.position).normalize();
  const facing = camDir.dot(toSun);
  sunNDC.copy(SUN_POS).project(camera);
  godrays.uniforms.lightScreenPos.value.set(sunNDC.x * 0.5 + 0.5, sunNDC.y * 0.5 + 0.5);
  godrays.uniforms.intensity.value = facing > 0.02 ? Math.min(1, facing * 1.4) : 0;
}

// ----------------------------- INPUT ---------------------------------------
const keys: Record<string, boolean> = {};
window.addEventListener('keydown', (e) => { keys[e.code] = true; if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault(); });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

function bindTouch(id: string, code: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const set = (v: boolean) => (e: Event) => { e.preventDefault(); keys[code] = v; };
  el.addEventListener('touchstart', set(true), { passive: false });
  el.addEventListener('touchend', set(false), { passive: false });
  el.addEventListener('mousedown', set(true));
  el.addEventListener('mouseup', set(false));
  el.addEventListener('mouseleave', set(false));
}
bindTouch('btn-up', 'KeyW');
bindTouch('btn-down', 'KeyS');
bindTouch('btn-left', 'KeyA');
bindTouch('btn-right', 'KeyD');

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') resetCar();
  if (e.code === 'KeyC') state.camMode = (state.camMode + 1) % 3;
});

// ----------------------------- TEKNIK-PANEL --------------------------------
const state = {
  camMode: 0,
  bloom: true, godrays: true, motion: true, shadows: true,
  env: true, normal: true, sky: true,
};
function refreshToggles() {
  bloom.enabled = state.bloom;
  godrays.enabled = state.godrays;
  afterimage.enabled = state.motion;
  renderer.shadowMap.enabled = state.shadows;
  sun.castShadow = state.shadows;
  scene.environment = state.env ? envTex : null;
  skyDome.visible = state.sky;
  const sc2 = state.normal ? 1 : 0;
  for (const m of normalMats) m.normalScale.set(sc2, sc2);
  scene.traverse((o: any) => { if (o.material) o.material.needsUpdate = true; });
  renderer.shadowMap.needsUpdate = true;
}
document.querySelectorAll<HTMLInputElement>('input[data-fx]').forEach((cb) => {
  cb.addEventListener('change', () => {
    (state as any)[cb.dataset.fx!] = cb.checked;
    refreshToggles();
  });
});

// ----------------------------- LOOP ----------------------------------------
const clock = new THREE.Clock();
resetCar();

const camTarget = new THREE.Vector3();
function updateCamera(dt: number) {
  const back = 16, up = 7;
  const ang = phys.heading;
  let desired = new THREE.Vector3(
    phys.x - Math.sin(ang) * back,
    up,
    phys.z - Math.cos(ang) * back
  );
  if (state.camMode === 1) desired = new THREE.Vector3(phys.x + Math.sin(ang) * 10, 18, phys.z + Math.cos(ang) * 10);
  if (state.camMode === 2) desired = new THREE.Vector3(phys.x + 60, 80, phys.z + 60);
  camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
  camTarget.lerp(new THREE.Vector3(phys.x, 2, phys.z), 1 - Math.pow(0.0001, dt));
  camera.lookAt(camTarget);
  const targetFov = 62 + Math.min(28, Math.abs(phys.speed) * 0.06);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
}

function update(dt: number) {
  const accel = (keys['KeyW'] || keys['ArrowUp']) ? 1 : 0;
  const brake = (keys['KeyS'] || keys['ArrowDown']) ? 1 : 0;
  const left = (keys['KeyA'] || keys['ArrowLeft']) ? 1 : 0;
  const right = (keys['KeyD'] || keys['ArrowRight']) ? 1 : 0;
  const hand = keys['Space'] ? 1 : 0;

  const maxF = 95, maxR = -35, engine = 60, drag = 0.6;
  if (accel) phys.speed += engine * dt;
  else if (brake) phys.speed -= engine * dt;
  else phys.speed *= Math.max(0, 1 - drag * dt);

  if (hand) phys.speed *= Math.max(0, 1 - 3 * dt);
  phys.speed = Math.max(maxR, Math.min(maxF, phys.speed));

  const steerAmt = (left - right) * 1.8 * dt * Math.sign(phys.speed || 1) * Math.min(1, Math.abs(phys.speed) / 20);
  phys.heading += steerAmt;
  phys.steer += ((left - right) - phys.steer) * Math.min(1, dt * 8);

  phys.x += Math.sin(phys.heading) * phys.speed * dt;
  phys.z += Math.cos(phys.heading) * phys.speed * dt;
  const lim = HALF - 20;
  phys.x = Math.max(-lim, Math.min(lim, phys.x));
  phys.z = Math.max(-lim, Math.min(lim, phys.z));
  collide();

  car.position.set(phys.x, 0, phys.z);
  car.rotation.y = phys.heading;
  phys.wheelSpin += phys.speed * dt * 1.6;
  for (let i = 0; i < wheels.length; i++) {
    wheels[i].rotation.x = phys.wheelSpin;
    if (i >= 2) wheels[i].rotation.y = phys.steer;
  }
  (afterimage.uniforms as any).damp.value = state.motion ? Math.min(0.82, Math.abs(phys.speed) / 130) : 0;

  updateGodrays();
  updateCamera(dt);
}

function animate() {
  const dt = Math.min(0.05, clock.getDelta());
  update(dt);
  composer.render();

  const kmh = Math.round(Math.abs(phys.speed) * 3.0);
  const sp = document.getElementById('speed');
  if (sp) sp.textContent = kmh + ' km/h';
  const inst = document.getElementById('instcount');
  if (inst) inst.textContent = (stuccoMesh.count + glassMesh.count + palmCount * 2 + lampCount * 2).toLocaleString('sv-SE');

  requestAnimationFrame(animate);
}

refreshToggles();
animate();

// ----------------------------- RESIZE --------------------------------------
window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
});

(window as any).__gta = { scene, renderer, state, composer };
