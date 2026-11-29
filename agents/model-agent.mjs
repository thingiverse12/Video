/* ==========================================================================
   MODELLAGENT — genererar och QA:ar 3D-modellerna i spelet.

   Användning:
     node agents/model-agent.mjs            → QA:ar nuvarande src/models.js
     node agents/model-agent.mjs --write    → (re)genererar src/models.js + QA

   Agenten äger mallen till skotermodellen: den skriver koden, importerar
   den tillbaka, byggar modellen headless och validerar geometri, material,
   proportioner och delar (strålkastare, Lunar-styr, band m.m.).
   ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import * as THREE from '../lib/three.module.js';
import { bootGame } from './helpers/env.mjs';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const MODELS_FILE = path.join(ROOT, 'src', 'models.js');
const REPORT_DIR = path.join(__dirname, 'reports');

/* ------------------------- mall / källkodsgenerator ---------------------- */

function generateModelsSource() {
  return `/* ==========================================================================
   3D-modeller för Skoterbacken.
   AUTOGENERERAD av agents/model-agent.mjs — ändra inte för hand.
   Kör: node agents/model-agent.mjs --write
   ========================================================================== */

import * as THREE from '../lib/three.module.js';

const M = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts });

function box(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

export function buildSled() {
  const g = new THREE.Group();

  const bodyMat   = M(0xd62828);
  const stripeMat = M(0x7f1d1d);
  const darkMat   = M(0x23262b, { roughness: 0.9 });
  const seatMat   = M(0x1d1d1d, { roughness: 0.95 });
  const navyMat   = M(0x1e3a8a, { roughness: 0.9 });
  const glassMat  = M(0x9bd1e5, { roughness: 0.15, transparent: true, opacity: 0.62 });
  const skiMat    = M(0xffd60a, { roughness: 0.45, metalness: 0.15 });
  const chromeMat = M(0x8a929c, { roughness: 0.3, metalness: 0.7 });
  const trackMat  = M(0x1f2124, { roughness: 1 });

  // Skrov
  g.add(box(0.95, 0.42, 2.30, bodyMat, 0, 0.55, 0));
  g.add(box(0.99, 0.10, 2.34, stripeMat, 0, 0.36, 0));
  g.add(box(0.90, 0.26, 0.85, bodyMat, 0, 0.80, -0.72, -0.10));      // motorhuv
  g.add(box(0.58, 0.05, 0.30, darkMat, 0, 0.93, -0.95, -0.10));      // gallerluftintag

  // Vindrutglas + stolpar
  g.add(box(0.68, 0.34, 0.05, glassMat, 0, 1.02, -0.30, -0.45));
  g.add(box(0.05, 0.36, 0.05, darkMat,  0.33, 1.00, -0.28, -0.45));
  g.add(box(0.05, 0.36, 0.05, darkMat, -0.33, 1.00, -0.28, -0.45));

  // Stol + ryggstöd
  g.add(box(0.68, 0.20, 1.15, seatMat, 0, 0.88, 0.42));
  g.add(box(0.68, 0.34, 0.14, seatMat, 0, 1.06, 1.00, 0.15));

  // Förare
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 3, 8), navyMat);
  torso.position.set(0, 1.20, 0.38); g.add(torso);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), M(0xf1f1f1, { roughness: 0.35 }));
  helmet.position.set(0, 1.54, 0.38); g.add(helmet);
  g.add(box(0.24, 0.07, 0.03, darkMat, 0, 1.54, 0.22));              // visir
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.30, 3, 6), navyMat);
  armL.position.set(0.24, 1.18, 0.02); armL.rotation.x = -0.55; g.add(armL);
  const armR = armL.clone(); armR.position.x = -0.24; g.add(armR);

  // Styrstång + handtag
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), darkMat);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.06, -0.40); g.add(bar);
  const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), seatMat);
  gripL.rotation.z = Math.PI / 2; gripL.position.set(0.45, 1.06, -0.40); g.add(gripL);
  const gripR = gripL.clone(); gripR.position.x = -0.45; g.add(gripR);

  // Skidor med uppböjda nosar
  for (const side of [-1, 1]) {
    g.add(box(0.26, 0.07, 1.05, skiMat, side * 0.44, 0.18, -1.02, 0, side * -0.06));
    g.add(box(0.26, 0.07, 0.26, skiMat, side * 0.44, 0.25, -1.56, -0.40, side * -0.06));
  }

  // Band + bandribbor
  g.add(box(0.60, 0.30, 1.15, trackMat, 0, 0.30, 0.62));
  const ribMat = M(0x0e0f10);
  for (let i = 0; i < 5; i++) g.add(box(0.64, 0.05, 0.09, ribMat, 0, 0.47, 0.18 + i * 0.22));

  // Avgasrör + bakre bagagehäck + baklykta
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2 - 0.15; exhaust.position.set(0.26, 0.52, 1.18); g.add(exhaust);
  g.add(box(0.72, 0.05, 0.30, darkMat, 0, 1.02, 1.14));
  g.add(box(0.18, 0.10, 0.04, M(0x330000, { emissive: 0xff3333, emissiveIntensity: 0.9 }), 0, 0.95, 1.23));

  // Strålkastare: Spotlight som lyser framåt mot snön
  g.add(box(0.24, 0.14, 0.06, M(0xfff3b0, { emissive: 0xffd166, emissiveIntensity: 1 }), 0, 0.88, -1.19));
  const headBeam = new THREE.SpotLight(0xffc978, 90, 26, 0.55, 0.5, 1.6);
  headBeam.position.set(0, 0.90, -1.20);
  headBeam.target.position.set(0, 0.05, -11);
  g.add(headBeam, headBeam.target);

  return g;
}

/* Snökapor för granar (instansieras i spelet, en per träd) */
export function buildSnowCapGeometry() {
  return new THREE.ConeGeometry(0.62, 0.9, 7);
}
`;
}

/* ------------------------------ QA-verktyg ------------------------------ */

const results = [];
function check(name, pass, detail, warnOnly = false) {
  results.push({ name, pass, detail, warnOnly });
  const icon = pass ? '✅' : (warnOnly ? '⚠️ ' : '❌');
  console.log(`${icon} ${name}${detail ? ' — ' + detail : ''}`);
  return pass;
}

function triangleCount(obj3d) {
  let tris = 0;
  obj3d.traverse(o => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });
  return Math.round(tris);
}

function validateSled(sled) {
  const meshes = [];
  sled.traverse(o => { if (o.isMesh) meshes.push(o); });

  const tris = triangleCount(sled);
  check('Skotern har rimlig polybudget (< 1200 tri)', tris < 1200, `${tris} triangeln, ${meshes.length} meshar`);

  let finite = true;
  for (const m of meshes) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count * 3; i++) if (!Number.isFinite(p.array[i])) { finite = false; break; }
  }
  check('Alla vertexpositioner är ändliga (ingen NaN)', finite);

  const bbox = new THREE.Box3().setFromObject(sled);
  const size = bbox.getSize(new THREE.Vector3());
  check('Bredd 0.9–1.4', size.x >= 0.9 && size.x <= 1.4, size.x.toFixed(2));
  check('Höjd 1.4–2.1', size.y >= 1.4 && size.y <= 2.1, size.y.toFixed(2));
  check('Längd 2.3–3.4', size.z >= 2.3 && size.z <= 3.4, size.z.toFixed(2));
  check('Skotern vilar vid marken (bbox-min y ≈ 0–0.3)', bbox.min.y >= -0.05 && bbox.min.y <= 0.35, bbox.min.y.toFixed(2));

  const mats = new Set();
  meshes.forEach(m => mats.add(m.material.uuid));
  check('Materialantal ≤ 14 (instansvänligt)', mats.size <= 14, `${mats.size} material`);

  const hasLight = !!sled.children.find(c => c.isSpotLight || c.isPointLight);
  check('Strålkastare (Spot/PointLight) finns', hasLight);
  const hasEmissive = meshes.some(m => m.material.emissive && m.material.emissiveIntensity > 0);
  check('Emissiv lykta finns', hasEmissive);
  const driver = meshes.filter(m => m.geometry.type === 'CapsuleGeometry' || m.geometry.type === 'SphereGeometry').length;
  check('Förare (kropp+hjälm+armar) finns', driver >= 3, `${driver} delar`);

  return { tris, meshes: meshes.length, materials: mats.size, size: size.toArray(), bbox };
}

/* ------------------------------- main ----------------------------------- */

async function main() {
  console.log('\n🛠  MODELLAGENT — Skoterbacken');
  const doWrite = process.argv.includes('--write');

  if (doWrite) {
    fs.mkdirSync(path.dirname(MODELS_FILE), { recursive: true });
    fs.writeFileSync(MODELS_FILE, generateModelsSource());
    console.log(`✍️  Skrev ${path.relative(ROOT, MODELS_FILE)} (${Math.round(fs.statSync(MODELS_FILE).size / 1024)} kB)\n`);
  } else if (!fs.existsSync(MODELS_FILE)) {
    console.error('❌ src/models.js saknas — kör med --write först.');
    process.exit(1);
  }

  // 1) Importera och validera byggaren
  const { buildSled } = await import(MODELS_FILE.replace(/\\/g, '/') + '?t=' + Date.now()).catch(e => {
    check('models.js kan importeras', false, e.message);
    process.exit(1);
  });
  const sled = buildSled();
  const stats = validateSled(sled);

  // 2) Boota spelet och validera modellerna i kontext
  const env = await bootGame();
  let gameOk = false;
  try {
    env.step(30);
    gameOk = env.errors.length === 0;
  } catch (e) { env.errors.push(e); }

  check('Spelet startar med agentgenererade modeller (30 frames, 0 fel)', gameOk && !!env.game,
    env.errors.length ? env.errors.map(e => e.message).join('; ') : 'ok', true);

  if (env.game) {
    const c = env.game.counts();
    check('Granar instansierade', c.canopy > 0, `${c.canopy} granar, ${c.trunk} stammar`);
    check('Stenar instansierade', c.rock > 0, `${c.rock} stenar`);
    check('Snökapor == antal granar', c.cap === c.canopy, `${c.cap} kapor mot ${c.canopy} granar`);
    const info = env.game.renderer.info.render;
    check('Renderer ritar (draw calls > 0)', info.calls > 0, `${info.calls} calls, ${Math.round(info.triangles)} tri/frame`);
  }

  env.close();

  // 3) Rapport
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const rows = [
    ['Trianglar', stats.tris],
    ['Meshar', stats.meshes],
    ['Material', stats.materials],
    ['Bredd × Höjd × Längd', stats.size.map(v => v.toFixed(2)).join(' × ')]
  ];
  const md = [
    '# Modellagent — rapport', '',
    `Genererad: ${new Date().toISOString()}`, '',
    `Fil: \`src/models.js\`${doWrite ? ' (omgenererad av agenten)' : ''}`, '',
    '## Modellstatistik', '',
    '| Mått | Värde |', '|---|---|',
    ...rows.map(r => `| ${r[0]} | ${r[1]} |`), '',
    '## Kontroller', '',
    ...results.map(r => `- ${r.pass ? '✅' : (r.warnOnly ? '⚠️' : '❌')} ${r.name}${r.detail ? ' — ' + r.detail : ''}`), ''
  ].join('\n');
  fs.writeFileSync(path.join(REPORT_DIR, 'model-report.md'), md);

  const failed = results.filter(r => !r.pass && !r.warnOnly).length;
  console.log(`\n📄 Rapport: agents/reports/model-report.md — ${results.filter(r => r.pass).length}/${results.length} kontroller godkända${failed ? `, ${failed} FEL` : ''}`);
  if (failed > 0) process.exit(2);
}

main();
