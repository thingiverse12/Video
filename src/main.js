import * as THREE from 'three';

/* ============================================================
   SKOTERBACKEN — åk skoter ner för en oändlig backe
   ============================================================ */

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();

// Skymningshimmel: djupblå topp → isblå mitt → varm horisont
const skyCanvas = document.createElement('canvas');
skyCanvas.width = 2; skyCanvas.height = 512;
{
  const c = skyCanvas.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#12274a');
  g.addColorStop(0.36, '#2c4a78');
  g.addColorStop(0.60, '#7fa1c7');
  g.addColorStop(0.76, '#d9b28c');
  g.addColorStop(1.0, '#eccfae');
  c.fillStyle = g;
  c.fillRect(0, 0, 2, 512);
}
const skyTex = new THREE.CanvasTexture(skyCanvas);
skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex;
scene.fog = new THREE.Fog(0xa9b9cf, 55, 205);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 600);

scene.add(new THREE.HemisphereLight(0xdcecff, 0x5c6f8a, 0.95));
const sun = new THREE.DirectionalLight(0xffd9a8, 1.35);
sun.position.set(50, 70, 30);
scene.add(sun);

/* --- Måne, horisontglöd och stjärnor --- */

function radialTexture(inner, mid, outer) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, outer);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const moon = new THREE.Sprite(new THREE.SpriteMaterial({
  map: radialTexture('rgba(244,250,255,1)', 'rgba(214,233,250,0.85)', 'rgba(214,233,250,0)'),
  transparent: true, fog: false, depthWrite: false
}));
moon.scale.set(30, 30, 1);
scene.add(moon);
const horizonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: radialTexture('rgba(255,196,130,0.5)', 'rgba(255,170,110,0.22)', 'rgba(255,170,110,0)'),
  transparent: true, fog: false, depthWrite: false
}));
horizonGlow.scale.set(320, 110, 1);
scene.add(horizonGlow);

const STARS_N = 90;
const starPos = new Float32Array(STARS_N * 3);
for (let i = 0; i < STARS_N; i++) {
  starPos[i * 3] = (Math.random() - 0.5) * 320;
  starPos[i * 3 + 1] = 30 + Math.random() * 130;
  starPos[i * 3 + 2] = (Math.random() - 0.5) * 320;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
  color: 0xdfeaff, size: 0.9, transparent: true, opacity: 0.8, fog: false, depthWrite: false
}));
stars.frustumCulled = false;
scene.add(stars);

/* ---------------- Terräng ---------------- */

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const SLOPE = 0.42;
function terrainHeight(x, z) {
  let h = SLOPE * z;
  h += (vnoise(x * 0.02 + 7.3, z * 0.02) - 0.5) * 7.0;      // stora gungor
  h += (vnoise(x * 0.09 + 3.1, z * 0.09 + 9.7) - 0.5) * 2.4; // mogler / kullar att hoppa från
  h += (vnoise(x * 0.35 + 11.2, z * 0.35) - 0.5) * 0.5;      // fin skrovlighet
  const ax = Math.abs(x);
  if (ax > 52) h += (ax - 52) * (ax - 52) * 0.022;           // dalväggar på sidorna
  return h;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- Kodbitar (chunks) ---------------- */

const CHUNK_LEN = 64, CHUNK_W = 150, WSEG = 34, LSEG = 36;
const chunks = new Map(); // index -> { group, geo, mat, obstacles, gates }

// Instansierade meshar för träd och stenar
const canopyIM = new THREE.InstancedMesh(
  new THREE.ConeGeometry(1.15, 2.6, 7),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), 400);
const trunkIM = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.14, 0.2, 1.4, 6),
  new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }), 400);
const rockIM = new THREE.InstancedMesh(
  new THREE.IcosahedronGeometry(1, 0),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), 160);
for (const im of [canopyIM, trunkIM, rockIM]) {
  im.frustumCulled = false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(im);
}
canopyIM.count = 0; trunkIM.count = 0; rockIM.count = 0;

// Portmaterial (delade)
const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c4d78, roughness: 0.55, metalness: 0.25 });
const flagMat = new THREE.MeshStandardMaterial({ color: 0xf3f8ff, roughness: 0.7, side: THREE.DoubleSide });
const bannerBase = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65, side: THREE.DoubleSide });
const poleGeo = new THREE.CylinderGeometry(0.07, 0.07, 3.4, 8);
const flagGeo = new THREE.PlaneGeometry(0.5, 0.5);
const bannerGeo = new THREE.PlaneGeometry(6.4, 0.9);

function makeGate(x, z) {
  const baseY = terrainHeight(x, z);
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(side * 3.2, baseY + 1.7, 0);
    group.add(pole);
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(side * 3.2, baseY + 3.2, 0);
    group.add(flag);
  }
  const bannerMat = bannerBase.clone();
  const banner = new THREE.Mesh(bannerGeo, bannerMat);
  banner.position.set(0, baseY + 2.9, 0);
  group.add(banner);
  group.position.set(x, 0, z);
  scene.add(group);
  return { x, z, passed: false, group, bannerMat };
}

function makeChunk(i) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(CHUNK_W, CHUNK_LEN, WSEG, LSEG);
  geo.rotateX(-Math.PI / 2);
  const zCenter = -i * CHUNK_LEN - CHUNK_LEN / 2;
  const posAttr = geo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  for (let k = 0; k < posAttr.count; k++) {
    const wx = posAttr.getX(k), wz = posAttr.getZ(k) + zCenter;
    const h = terrainHeight(wx, wz);
    posAttr.setY(k, h);
    const t = 0.90 + hash2(Math.floor(wx * 1.3), Math.floor(wz * 1.3)) * 0.10;
    colors[k * 3] = t * 0.90;
    colors[k * 3 + 1] = t * 0.955;
    colors[k * 3 + 2] = Math.min(1, t * 1.03);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = zCenter;
  group.add(mesh);
  scene.add(group);

  const rng = mulberry32((i * 2654435761) ^ 0x12345678);
  const obstacles = [], gates = [];

  // Slalomport först (så träd kan undvikas runt den)
  if (i > 0 && rng() < 0.78) {
    const gx = (rng() * 2 - 1) * 28;
    const gz = -i * CHUNK_LEN - 8 - rng() * (CHUNK_LEN - 16);
    gates.push(makeGate(gx, gz));
  }

  const nTrees = 13 + Math.min(9, Math.floor(i / 6));      // svårare ju längre ner
  for (let t = 0; t < nTrees; t++) {
    const x = (rng() * 2 - 1) * 68;
    const z = -i * CHUNK_LEN - rng() * CHUNK_LEN;
    if (i === 0 && z > -12 && Math.abs(x) < 7) continue;   // fri startyta
    let nearGate = false;
    for (const g of gates) if (Math.abs(z - g.z) < 7 && Math.abs(x - g.x) < 5.5) nearGate = true;
    if (nearGate) continue;
    const s = 0.8 + rng() * 0.9;
    const c = new THREE.Color().setHSL(0.38 + (rng() - 0.5) * 0.05, 0.38, 0.10 + rng() * 0.09);
    obstacles.push({
      kind: 'tree', x, z, s, baseY: terrainHeight(x, z) - 0.25,
      r: 1.0 * s, h: 4.2 * s, ry: rng() * Math.PI * 2, color: c.getHex()
    });
  }
  const nRocks = 5 + Math.min(4, Math.floor(i / 8));
  for (let t = 0; t < nRocks; t++) {
    const x = (rng() * 2 - 1) * 60;
    const z = -i * CHUNK_LEN - rng() * CHUNK_LEN;
    if (i === 0 && z > -12 && Math.abs(x) < 7) continue;
    let nearGate = false;
    for (const g of gates) if (Math.abs(z - g.z) < 7 && Math.abs(x - g.x) < 5.5) nearGate = true;
    if (nearGate) continue;
    const s = 0.5 + rng() * 1.0;
    const c = new THREE.Color().setHSL(0.60, 0.10, 0.34 + rng() * 0.14);
    obstacles.push({
      kind: 'rock', x, z, s, baseY: terrainHeight(x, z) - 0.35 * s,
      r: 0.95 * s, h: 1.0 * s, rx: (rng() - 0.5) * 0.8, ry: rng() * Math.PI * 2, rz: (rng() - 0.5) * 0.8,
      color: c.getHex()
    });
  }

  return { group, geo, mat, obstacles, gates };
}

let instancesDirty = true;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

function rebuildInstances() {
  let tc = 0, tt = 0, tr = 0;
  for (const ch of chunks.values()) {
    for (const o of ch.obstacles) {
      if (o.kind === 'tree') {
        _q.setFromEuler(_e.set(0, o.ry, 0));
        _p.set(o.x, o.baseY + 0.7 * o.s, o.z); _s.set(o.s, o.s, o.s);
        trunkIM.setMatrixAt(tt, _m.compose(_p, _q, _s)); tt++;
        _p.set(o.x, o.baseY + 2.7 * o.s, o.z);
        canopyIM.setMatrixAt(tc, _m.compose(_p, _q, _s));
        canopyIM.setColorAt(tc, _c.setHex(o.color)); tc++;
      } else {
        _q.setFromEuler(_e.set(o.rx, o.ry, o.rz));
        _p.set(o.x, o.baseY + 0.55 * o.s, o.z);
        _s.set(o.s, o.s * 0.85, o.s);
        rockIM.setMatrixAt(tr, _m.compose(_p, _q, _s));
        rockIM.setColorAt(tr, _c.setHex(o.color)); tr++;
      }
    }
  }
  canopyIM.count = tc; trunkIM.count = tt; rockIM.count = tr;
  canopyIM.instanceMatrix.needsUpdate = true;
  trunkIM.instanceMatrix.needsUpdate = true;
  rockIM.instanceMatrix.needsUpdate = true;
  if (canopyIM.instanceColor) canopyIM.instanceColor.needsUpdate = true;
  if (rockIM.instanceColor) rockIM.instanceColor.needsUpdate = true;
  instancesDirty = false;
}

function updateChunks(centerIndex) {
  const need = [];
  for (let d = -1; d <= 5; d++) need.push(centerIndex + d);
  for (const [idx, ch] of chunks) {
    if (!need.includes(idx)) {
      scene.remove(ch.group);
      ch.geo.dispose(); ch.mat.dispose();
      for (const g of ch.gates) scene.remove(g.group);
      chunks.delete(idx);
      instancesDirty = true;
    }
  }
  for (const idx of need) {
    if (!chunks.has(idx)) { chunks.set(idx, makeChunk(idx)); instancesDirty = true; }
  }
}

/* ---------------- Skotern ---------------- */

function buildSled() {
  const g = new THREE.Group();
  const mat = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 2.3), mat(0xd62828));
  body.position.y = 0.55; g.add(body);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.8), mat(0xd62828));
  hood.position.set(0, 0.78, -0.75); hood.rotation.x = -0.12; g.add(hood);
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.34, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x9bd1e5, roughness: 0.2, transparent: true, opacity: 0.7 }));
  windshield.position.set(0, 1.0, -0.32); windshield.rotation.x = -0.45; g.add(windshield);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 1.3), mat(0x1d1d1d, 0.95));
  seat.position.set(0, 0.85, 0.35); g.add(seat);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.35, 4, 8), mat(0x1e3a8a, 0.9));
  torso.position.set(0, 1.18, 0.35); g.add(torso);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mat(0xf1f1f1, 0.4));
  helmet.position.set(0, 1.52, 0.35); g.add(helmet);
  for (const side of [-1, 1]) {
    const ski = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.15), mat(0xffd60a, 0.5));
    ski.position.set(side * 0.42, 0.18, -1.05); ski.rotation.y = side * -0.06;
    g.add(ski);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), mat(0x14213d, 0.9));
    leg.position.set(side * 0.24, 0.62, -0.45); g.add(leg);
  }
  const track = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 1.15), mat(0x222222, 0.95));
  track.position.set(0, 0.28, 0.62); g.add(track);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.06), mat(0x333333, 0.6));
  bar.position.set(0, 1.05, -0.42); g.add(bar);
  const light = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.12, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd166, emissiveIntensity: 1 }));
  light.position.set(0, 0.86, -1.16); g.add(light);
  const headLight = new THREE.PointLight(0xffc978, 30, 22, 1.8);
  headLight.position.set(0, 0.9, -1.2);
  g.add(headLight);
  headLight.target.position.set(0, 0.2, -12);
  g.add(headLight.target);
  return g;
}
const sled = buildSled();
scene.add(sled);

// Mjuk skugga under skotern
const shadow = new THREE.Mesh(
  new THREE.CircleGeometry(1.4, 20),
  new THREE.MeshBasicMaterial({ color: 0x1a2a3a, transparent: true, opacity: 0.4 }));
shadow.rotation.x = -Math.PI / 2;
scene.add(shadow);

/* ---------------- Partiklar ---------------- */

const SPRAY_N = 320;
const sprayPos = new Float32Array(SPRAY_N * 3).fill(0);
const sprayVel = new Float32Array(SPRAY_N * 3);
const sprayLife = new Float32Array(SPRAY_N);
for (let i = 0; i < SPRAY_N; i++) sprayPos[i * 3 + 1] = -999;
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const spray = new THREE.Points(sprayGeo,
  new THREE.PointsMaterial({ color: 0xeef5ff, size: 0.17, transparent: true, opacity: 0.85, depthWrite: false }));
spray.frustumCulled = false;
scene.add(spray);
let sprayIdx = 0;
function spawnSpray(x, y, z, vx, vy, vz, life) {
  sprayIdx = (sprayIdx + 1) % SPRAY_N;
  sprayPos[sprayIdx * 3] = x; sprayPos[sprayIdx * 3 + 1] = y; sprayPos[sprayIdx * 3 + 2] = z;
  sprayVel[sprayIdx * 3] = vx; sprayVel[sprayIdx * 3 + 1] = vy; sprayVel[sprayIdx * 3 + 2] = vz;
  sprayLife[sprayIdx] = life;
}

const SNOW_N = 500;
const snowPos = new Float32Array(SNOW_N * 3);
for (let i = 0; i < SNOW_N; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 90;
  snowPos[i * 3 + 1] = (Math.random() - 0.5) * 60;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo,
  new THREE.PointsMaterial({ color: 0xeaf4ff, size: 0.25, transparent: true, opacity: 0.8, depthWrite: false }));
snow.frustumCulled = false;
scene.add(snow);
function wrapAround(v, s) { return ((v % s) + s) % s - s / 2; }

/* ---------------- Ljud ---------------- */

let AC = null, eng = null, muted = false;
function ensureAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const master = AC.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(AC.destination);
    const o1 = AC.createOscillator(); o1.type = 'sawtooth';
    const o2 = AC.createOscillator(); o2.type = 'square';
    const og = AC.createGain(); og.gain.value = 0;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 2;
    o1.connect(og); o2.connect(og); og.connect(lp); lp.connect(master);
    o1.frequency.value = 60; o2.frequency.value = 30;
    o1.start(); o2.start();
    const nbuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = nbuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = AC.createBufferSource(); noise.buffer = nbuf; noise.loop = true;
    const nlp = AC.createBiquadFilter(); nlp.type = 'lowpass'; nlp.frequency.value = 800;
    const ng = AC.createGain(); ng.gain.value = 0;
    noise.connect(nlp); nlp.connect(ng); ng.connect(master); noise.start();
    eng = { master, o1, o2, og, lp, ng };
  } catch (e) { AC = null; }
}
function audioTick() {
  if (!AC || !eng) return;
  const t = AC.currentTime;
  const on = state === 'playing' && !P.crashed;
  const f = 58 + P.speed * 3.1 + P.throttle * 18;
  eng.o1.frequency.setTargetAtTime(f, t, 0.08);
  eng.o2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
  eng.lp.frequency.setTargetAtTime(300 + P.speed * 28, t, 0.1);
  eng.og.gain.setTargetAtTime(on ? Math.min(0.13, 0.045 + P.speed * 0.0016 + P.throttle * 0.02) : 0, t, 0.1);
  eng.ng.gain.setTargetAtTime(on && P.grounded ? Math.min(0.06, P.speed * 0.0012) : 0, t, 0.15);
}
function chime() {
  if (!AC || !eng) return;
  const t = AC.currentTime;
  const o = AC.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(880, t);
  o.frequency.exponentialRampToValueAtTime(1560, t + 0.1);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.14, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  o.connect(g); g.connect(eng.master);
  o.start(t); o.stop(t + 0.2);
}
function crashSound() {
  if (!AC || !eng) return;
  const buf = AC.createBuffer(1, AC.sampleRate * 0.4, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.6);
  const src = AC.createBufferSource(); src.buffer = buf;
  const g = AC.createGain(); g.gain.value = 0.5;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
  src.connect(lp); lp.connect(g); g.connect(eng.master);
  src.start();
}

/* ---------------- Inmatning ---------------- */

const keys = { left: false, right: false, gas: false, brake: false };
let touchSteer = 0, touchActive = false;
addEventListener('keydown', (e) => {
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': keys.left = true; e.preventDefault(); break;
    case 'ArrowRight': case 'KeyD': keys.right = true; e.preventDefault(); break;
    case 'ArrowUp': case 'KeyW': keys.gas = true; e.preventDefault(); break;
    case 'ArrowDown': case 'KeyS': keys.brake = true; e.preventDefault(); break;
    case 'Space': if (state === 'menu') startGame(); e.preventDefault(); break;
    case 'Enter': if (state === 'menu' || state === 'over') startGame(); break;
  }
});
addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': keys.left = false; break;
    case 'ArrowRight': case 'KeyD': keys.right = false; break;
    case 'ArrowUp': case 'KeyW': keys.gas = false; break;
    case 'ArrowDown': case 'KeyS': keys.brake = false; break;
  }
});
function updateTouch(e) {
  e.preventDefault();
  let l = false, r = false;
  for (const t of e.touches) {
    if (t.clientX < window.innerWidth / 2) l = true; else r = true;
  }
  touchSteer = (r ? 1 : 0) - (l ? 1 : 0);
  touchActive = l || r;
}
canvas.addEventListener('touchstart', updateTouch, { passive: false });
canvas.addEventListener('touchmove', updateTouch, { passive: false });
canvas.addEventListener('touchend', updateTouch, { passive: false });
canvas.addEventListener('touchcancel', updateTouch, { passive: false });

/* ---------------- Speltillstånd ---------------- */

const P = {
  x: 0, z: 0, y: 0, vy: 0, yaw: 0, speed: 4, steer: 0, lean: 0,
  grounded: true, lastGY: 0, dist: 0, gateCount: 0,
  crashed: false, crashT: 0, squash: 0, throttle: 0, brake: 0, sprayTimer: 0
};
let state = 'menu';
let best = 0;
try { best = parseInt(localStorage.getItem('skoterbacken_best') || '0', 10) || 0; } catch (e) {}

const overlay = document.getElementById('overlay');
const panel = document.getElementById('panel');
const toastEl = document.getElementById('toast');
const elSpeed = document.getElementById('speed');
const elDist = document.getElementById('dist');
const elScore = document.getElementById('score');
const elSpeedFill = document.getElementById('speedFill');
const muteBtn = document.getElementById('muteBtn');

let toastTimer = null;
function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1100);
}

function showMenu() {
  overlay.classList.remove('hidden');
  const bestLine = best > 0 ? `<p class="sub" style="margin-top:10px;opacity:.7">Din bästa poäng: <b>${best}</b> ❄</p>` : '';
  panel.innerHTML = `
    <h1><span class="flake">❄</span> SKOTERBACKEN <span class="flake">❄</span></h1>
    <p class="sub">Skymningen faller över backen. Gas i, hoppa från kullarna,
    ta slalomportarna för extra poäng — och stick före träden!</p>
    <button id="startBtn">Starta åket ▶</button>
    ${bestLine}
    <div class="keys">
      <span><b>A/D</b> eller <b>←/→</b> — styra</span>
      <span><b>W</b> — gas</span>
      <span><b>S</b> — broms</span>
    </div>
    <p class="touch-hint">På pekskärm: håll inne vänster eller höger halva av skärmen för att svänga. Gasen går automatiskt.</p>`;
  document.getElementById('startBtn').onclick = startGame;
}

function showOver() {
  overlay.classList.remove('hidden');
  const score = Math.floor(P.dist) + P.gateCount * 100;
  const isRecord = score > best;
  if (isRecord) { best = score; try { localStorage.setItem('skoterbacken_best', String(best)); } catch (e) {} }
  panel.innerHTML = `
    <h1 class="crash">KRAASCH!</h1>
    ${isRecord ? '<div class="badge">🏆 Nytt rekord</div>' : ''}
    <p class="sub">Du åkte <b>${Math.floor(P.dist)} m</b> och tog <b>${P.gateCount}</b> slalomportar i skymningen.</p>
    <div class="stats-row">
      <div class="c-score"><b>${score}</b><small>poäng</small></div>
      <div class="c-dist"><b>${Math.floor(P.dist)}</b><small>meter</small></div>
      <div class="c-best"><b>${best}</b><small>bästa</small></div>
    </div>
    <button id="againBtn">Kör igen ▶</button>`;
  document.getElementById('againBtn').onclick = startGame;
}

function resetGame() {
  for (const [idx, ch] of chunks) {
    scene.remove(ch.group);
    ch.geo.dispose(); ch.mat.dispose();
    for (const g of ch.gates) scene.remove(g.group);
  }
  chunks.clear();
  instancesDirty = true;
  P.x = 0; P.z = 0; P.vy = 0; P.yaw = 0; P.speed = 4;
  P.y = terrainHeight(0, 0); P.lastGY = P.y;
  P.dist = 0; P.gateCount = 0; P.crashed = false; P.crashT = 0;
  P.steer = 0; P.lean = 0; P.squash = 0; P.throttle = 0; P.brake = 0;
  sled.rotation.set(0, 0, 0);
  sled.scale.set(1, 1, 1);
  updateChunks(0);
  rebuildInstances();
}

function startGame() {
  ensureAudio();
  resetGame();
  state = 'playing';
  overlay.classList.add('hidden');
}

muteBtn.onclick = () => {
  muted = !muted;
  muteBtn.textContent = muted ? '🔇' : '🔊';
  if (eng) eng.master.gain.setTargetAtTime(muted ? 0 : 0.9, AC.currentTime, 0.05);
};

/* ---------------- Fysik & uppdatering ---------------- */

function doCrash() {
  P.crashed = true;
  P.crashT = 0;
  crashSound();
  for (let i = 0; i < 70; i++) {
    spawnSpray(
      P.x + (Math.random() - 0.5) * 1.6, P.y + 0.4 + Math.random() * 0.8, P.z + (Math.random() - 0.5) * 1.6,
      (Math.random() - 0.5) * 9, 2 + Math.random() * 7, (Math.random() - 0.5) * 9,
      0.5 + Math.random() * 0.4);
  }
}

function update(dt, t) {
  if (state === 'playing') {
    // ---- styrning ----
    let steerIn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (touchActive && steerIn === 0) steerIn = touchSteer;
    P.steer += (steerIn - P.steer) * Math.min(1, dt * 7);

    P.throttle = keys.gas ? 1 : (touchActive ? 0.85 : 0);
    P.brake = keys.brake ? 1 : 0;

    const speedF = P.speed / 44;
    const turn = 1.5 * (0.4 + 0.6 * (1 - Math.min(1, speedF) * 0.7));
    P.yaw -= P.steer * turn * dt * (P.grounded ? 1 : 0.45);
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);

    // ---- fart ----
    const drag = P.speed * 0.16;
    if (!P.crashed) {
      P.speed += (3.0 + P.throttle * 9 - drag - P.brake * 26) * dt;
    } else {
      P.speed *= Math.exp(-2.2 * dt);
    }
    if (P.speed < 0) P.speed = 0;
    if (P.speed > 44) P.speed = 44;

    P.x += fx * P.speed * dt;
    P.z += fz * P.speed * dt;
    P.x = Math.max(-62, Math.min(62, P.x));
    P.dist += P.speed * dt;

    // ---- vertikalt: följ marken, lyft vid kullar ----
    const gy = terrainHeight(P.x, P.z);
    P.vy -= 22 * dt;
    P.y += P.vy * dt;
    if (P.y <= gy) {
      if (!P.grounded && P.vy < -7) P.squash = 1;
      P.y = gy;
      P.vy = Math.max(-30, Math.min(30, (gy - P.lastGY) / dt));
      P.grounded = true;
    } else {
      P.grounded = (P.y - gy) < 0.25;
    }
    P.lastGY = gy;

    // ---- kollisioner & portar ----
    if (!P.crashed) {
      for (const ch of chunks.values()) {
        for (const o of ch.obstacles) {
          const dz = o.z - P.z;
          if (dz > 4 || dz < -4) continue;
          const dx = o.x - P.x;
          const rr = o.r + 0.85;
          if (dx * dx + dz * dz < rr * rr && P.y < o.baseY + o.h - 0.35) { doCrash(); break; }
        }
        for (const g of ch.gates) {
          if (!g.passed && Math.abs(g.z - P.z) < 1.5) {
            g.passed = true;
            if (Math.abs(g.x - P.x) < 3.3) {
              P.gateCount++;
              g.bannerMat.color.setHex(0x2ecc71);
              chime();
              toast('PORT +100! 🎉');
            } else {
              g.bannerMat.color.setHex(0x7f8c8d);
              toast('Missad port…');
            }
          }
        }
        if (P.crashed) break;
      }
    }

    // ---- krash ----
    if (P.crashed) {
      P.crashT += dt;
      sled.rotation.x -= 5 * dt;
      sled.rotation.z += 3 * dt;
      if (P.crashT > 1.4 && state === 'playing') {
        state = 'over';
        showOver();
      }
    }

    // ---- snösim från bandet ----
    if (P.grounded && P.speed > 6 && !P.crashed) {
      P.sprayTimer += dt * P.speed * 3.2;
      while (P.sprayTimer > 1) {
        P.sprayTimer -= 1;
        spawnSpray(
          P.x - fx * 1.1 + (Math.random() - 0.5) * 0.5,
          P.y + 0.15,
          P.z - fz * 1.1 + (Math.random() - 0.5) * 0.5,
          -fx * (2 + P.speed * 0.32) + (Math.random() - 0.5) * 2,
          1.2 + Math.random() * 1.8,
          -fz * (2 + P.speed * 0.32) + (Math.random() - 0.5) * 2,
          0.45 + Math.random() * 0.3);
      }
    }

    // ---- skoterns visuella läge ----
    sled.position.set(P.x, P.y, P.z);
    const ah = terrainHeight(P.x + fx * 1.6, P.z + fz * 1.6);
    const bh = terrainHeight(P.x - fx * 1.6, P.z - fz * 1.6);
    let targetPitch;
    if (P.grounded) targetPitch = Math.atan2(ah - bh, 3.2);
    else targetPitch = Math.max(-0.4, Math.min(0.4, P.vy * 0.045));
    if (!P.crashed) {
      sled.rotation.y = P.yaw;
      sled.rotation.x += (targetPitch - sled.rotation.x) * Math.min(1, dt * 8);
      sled.rotation.z += (-P.steer * 0.3 - sled.rotation.z) * Math.min(1, dt * 8);
    }
    P.squash *= Math.exp(-6 * dt);
    sled.scale.set(1 + 0.15 * P.squash, 1 - 0.25 * P.squash, 1 + 0.1 * P.squash);

    // ---- skugga ----
    const gy2 = terrainHeight(P.x, P.z);
    shadow.position.set(P.x, gy2 + 0.06, P.z);
    const air = P.y - gy2;
    shadow.material.opacity = Math.max(0.07, Math.min(0.34, 0.34 - air * 0.04));
    const shScale = 1 + air * 0.06;
    shadow.scale.set(shScale, shScale, shScale);

    // ---- kamera ----
    const camTarget = new THREE.Vector3(P.x - fx * 8.6, P.y + 4.6, P.z - fz * 8.6);
    camera.position.lerp(camTarget, 1 - Math.exp(-6 * dt));
    const camGY = terrainHeight(camera.position.x, camera.position.z);
    if (camera.position.y < camGY + 2.0) camera.position.y = camGY + 2.0;
    camera.lookAt(P.x + fx * 9, P.y + 1.6, P.z + fz * 9);
    const fovT = 66 + P.speed * 0.4;
    camera.fov += (fovT - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();

    // ---- HUD ----
    elSpeed.textContent = Math.round(P.speed * 3.6);
    elDist.textContent = Math.floor(P.dist);
    elScore.textContent = Math.floor(P.dist) + P.gateCount * 100;
    elSpeedFill.style.width = Math.min(100, (P.speed / 44) * 100) + '%';

  } else if (state === 'menu') {
    // Idle-kamera som kretsar kring skotern
    const a = t * 0.35;
    camera.position.set(P.x + Math.sin(a) * 9, P.y + 4.2, P.z + Math.cos(a) * 9);
    camera.lookAt(P.x, P.y + 1.0, P.z);
    sled.position.set(P.x, P.y + Math.sin(t * 2) * 0.03, P.z);
    shadow.position.set(P.x, terrainHeight(P.x, P.z) + 0.06, P.z);
    shadow.material.opacity = 0.34;
  }

  // ---- snösim-partiklar ----
  for (let i = 0; i < SPRAY_N; i++) {
    if (sprayLife[i] > 0) {
      sprayLife[i] -= dt;
      sprayVel[i * 3 + 1] -= 7 * dt;
      sprayPos[i * 3] += sprayVel[i * 3] * dt;
      sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt;
      sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
      if (sprayLife[i] <= 0) sprayPos[i * 3 + 1] = -999;
    }
  }
  sprayGeo.attributes.position.needsUpdate = true;

  // ---- fallande snö ----
  for (let i = 0; i < SNOW_N; i++) {
    snowPos[i * 3 + 1] -= (1.8 + (i % 4) * 0.6) * dt;
    snowPos[i * 3] += Math.sin(t * 0.8 + i) * 0.4 * dt;
    snowPos[i * 3] = camera.position.x + wrapAround(snowPos[i * 3] - camera.position.x, 90);
    snowPos[i * 3 + 1] = camera.position.y + wrapAround(snowPos[i * 3 + 1] - camera.position.y, 60);
    snowPos[i * 3 + 2] = camera.position.z + wrapAround(snowPos[i * 3 + 2] - camera.position.z, 90);
  }
  snowGeo.attributes.position.needsUpdate = true;

  // ---- chunkar & instanser ----
  const centerIndex = Math.floor(-P.z / CHUNK_LEN);
  updateChunks(centerIndex);
  if (instancesDirty) rebuildInstances();

  // ---- himmelselement: måne, horisontglöd, stjärnor ----
  moon.position.set(camera.position.x - 95, camera.position.y + 65, camera.position.z - 170);
  horizonGlow.position.set(camera.position.x + 45, camera.position.y + 4, camera.position.z - 195);
  for (let i = 0; i < STARS_N; i++) {
    starPos[i * 3] = camera.position.x + wrapAround(starPos[i * 3] - camera.position.x, 320);
    starPos[i * 3 + 1] = camera.position.y + 30 + wrapAround(starPos[i * 3 + 1] - camera.position.y - 30, 160);
    starPos[i * 3 + 2] = camera.position.z + wrapAround(starPos[i * 3 + 2] - camera.position.z, 320);
  }
  starGeo.attributes.position.needsUpdate = true;

  audioTick();
}

/* ---------------- Huvudloop ---------------- */

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  update(dt, t);
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------------- Start ---------------- */

resetGame();
showMenu();
loop();
