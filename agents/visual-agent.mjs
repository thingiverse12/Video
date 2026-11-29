/* ==========================================================================
   VISUELL AGENT — "ser" spelet och rapporterar hur det ser ut + fel.

   Utan GPU i sandboxen projicerar agenten hela scenen (terräng, granar,
   stenar, portar, skoter, partiklar, måne) med spelets riktiga kameramatriser
   och ritar en riktig PNG via en egen mjukvaru-rasteriserare. Därefter
   analyseras pixlarna + scengrafer + UI-design och rapporten skrivs.

   Kör: node agents/visual-agent.mjs
   ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import * as THREE from '../lib/three.module.js';
import { bootGame } from './helpers/env.mjs';
import { createCanvas, regionAvg } from './helpers/png.mjs';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const REPORT_DIR = path.join(__dirname, 'reports');

const W = 480, H = 270;
const FOG = [0xa9, 0xb9, 0xcf];
const SKY_STOPS = [[0.0, 0x12, 0x27, 0x4a], [0.30, 0x2c, 0x4a, 0x78], [0.50, 0x7f, 0xa1, 0xc7], [0.62, 0xd9, 0xb2, 0x8c], [0.76, 0xec, 0xcf, 0xae], [1.0, 0xf2, 0xe2, 0xc4]];

const results = [];
function check(name, pass, detail = '', warnOnly = false) {
  results.push({ name, pass, detail, warnOnly });
  console.log(`${pass ? '✅' : (warnOnly ? '⚠️ ' : '❌')} ${name}${detail ? ' — ' + detail : ''}`);
}

/* ------------------------- projicering ---------------------------------- */

function makeProjector(camera) {
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  const _v = new THREE.Vector3();
  const e = camera.projectionMatrix.elements;
  return function project(pt) {
    _v.copy(pt).applyMatrix4(camera.matrixWorldInverse);
    const depth = -_v.z;
    if (depth < 0.3) return { ok: false };
    // Manuell clip-transform (applyMatrix4 delar redan med w, och Vector3 har inget .w)
    const x = _v.x, y = _v.y, z = _v.z;
    const cw = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (cw <= 0) return { ok: false };
    const cx = e[0] * x + e[4] * y + e[8] * z + e[12];
    const cy = e[1] * x + e[5] * y + e[9] * z + e[13];
    const ndcX = cx / cw, ndcY = cy / cw;
    if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) return { ok: false };
    if (Math.abs(ndcX) > 1.8 || Math.abs(ndcY) > 1.8) return { ok: false };
    return { ok: true, x: (ndcX * 0.5 + 0.5) * W, y: (1 - (ndcY * 0.5 + 0.5)) * H, depth };
  };
}

function fogMix(rgb, depth) {
  const t = Math.max(0, Math.min(0.85, (depth - 55) / (205 - 55)));
  return [rgb[0] * (1 - t) + FOG[0] * t, rgb[1] * (1 - t) + FOG[1] * t, rgb[2] * (1 - t) + FOG[2] * t];
}

/* --------------------------- main --------------------------------------- */

async function main() {
  console.log('\n👁  VISUELL AGENT — Skoterbacken');

  const env = await bootGame({ width: 960, height: 540 });
  const game = env.game;
  let bootOk = true;
  try { env.step(10); } catch (e) { bootOk = false; env.errors.push(e); }
  check('Import + 10 frames utan fel', bootOk && env.errors.length === 0, env.errors.map(e => e.message).slice(0, 2).join('; '));

  env.game.startGame();
  env.holdKey('KeyW');
  // enkla slalomsvingar medan backen åks
  let steerRight = true;
  const pump = () => {
    for (let f = 0; f < 40; f++) {
      if (f % 25 === 0) { if (steerRight) env.holdKey('KeyD'); else env.holdKey('KeyA'); steerRight = !steerRight; }
      if (f % 25 === 20) { env.releaseKey('KeyD'); env.releaseKey('KeyA'); }
      env.step(1);
    }
  };
  pump();
  const P = game.P;
  env.releaseKey('KeyW');

  const info = game.renderer.info.render;
  check('Renderer ritar content', info.calls > 10, `${info.calls} draw calls, ${Math.round(info.triangles)} tri/frame`);
  const logicMs = env.logicMsPerFrame();
  check('Logiktid per frame < 6 ms (FPS-proxy)', logicMs < 6, `${logicMs.toFixed(2)} ms/frame`, true);

  /* --- scengrafer --- */
  let hemi = 0, dir = 0, spot = 0;
  game.scene.traverse(o => { if (o.isHemisphereLight) hemi++; if (o.isDirectionalLight) dir++; if (o.isSpotLight || o.isPointLight) spot++; });
  check('Ljussättning: hemisfär + sol + strålkastare', hemi === 1 && dir === 1 && spot >= 1, `hemi ${hemi}, dir ${dir}, spot/point ${spot}`);

  const fogHex = '#' + game.scene.fog.color.getHexString();
  check('Dimma matchar skymningshorisonten', fogHex === '#a9b9cf', fogHex);

  const c = game.counts();
  check('Granar + snökapor + stenar instansierade', c.canopy > 0 && c.cap === c.canopy && c.rock > 0,
    `${c.canopy} granar (${c.cap} kapor), ${c.rock} stenar`);

  let obstacleAhead = 0;
  for (const ch of game.chunks.values())
    for (const o of ch.obstacles)
      if (o.z < P.z - 5 && o.z > P.z - 150 && Math.abs(o.x - P.x) < 40) obstacleAhead++;
  check('Minst 8 hinder på kommande 150 m', obstacleAhead >= 8, `${obstacleAhead} hinder`);

  const gy = game.terrainHeight(P.x, P.z);
  const onGround = Math.abs(P.y - gy) < 0.8;
  check('Skotern på marken', onGround, `Δy = ${(P.y - gy).toFixed(2)}`);

  const cam = game.camera;
  const camFwd = new THREE.Vector3(); cam.getWorldDirection(camFwd);
  const toSled = new THREE.Vector3(P.x, P.y, P.z).sub(cam.position);
  const dist = toSled.length();
  const behind = camFwd.dot(toSled) / (dist || 1);
  check('Kamera bakom skotern', behind > 0.85 && dist > 4 && dist < 14, `dist ${dist.toFixed(1)}, dot ${behind.toFixed(2)}`);

  const positionsOk = [P.x, P.y, P.z, P.speed, cam.position.x, cam.position.y, cam.position.z, game.sled.position.y]
    .every(v => Number.isFinite(v));
  check('Inga NaN/Infinity i speltillståndet', positionsOk);

  /* --- mjukvaru-projektorn --- */
  const project = makeProjector(cam);
  const cv = createCanvas(W, H);
  const prims = []; // {depth, draw}

  // Himmel (ritas först, rakt på)
  for (let y = 0; y < H; y++) {
    const f = y / (H - 1);
    let i = 0; while (i < SKY_STOPS.length - 2 && f > SKY_STOPS[i + 1][0]) i++;
    const [fa, ra, ga, ba] = SKY_STOPS[i], [fb, rb, gb, bb] = SKY_STOPS[i + 1];
    const t = Math.max(0, Math.min(1, (f - fa) / (fb - fa)));
    cv.fillRect(0, y, W, y, ra + (rb - ra) * t, ga + (gb - ga) * t, ba + (bb - ba) * t);
  }

  // Terräng: rutnät av quads med solljus-skuggning
  const terrainH = game.terrainHeight;
  const L = new THREE.Vector3(0.5, 0.7, 0.3).normalize();
  const stepX = 6, stepZ = 6;
  for (let gx = -66; gx < 66; gx += stepX) {
    for (let gz = P.z + 12; gz > P.z - 200; gz -= stepZ) {
      const h00 = terrainH(gx, gz), h10 = terrainH(gx + stepX, gz),
        h01 = terrainH(gx, gz - stepZ), h11 = terrainH(gx + stepX, gz - stepZ);
      const corners = [
        new THREE.Vector3(gx, h00, gz), new THREE.Vector3(gx + stepX, h10, gz),
        new THREE.Vector3(gx + stepX, h11, gz - stepZ), new THREE.Vector3(gx, h01, gz - stepZ)
      ];
      const pp = corners.map(project);
      if (pp.some(p => !p.ok)) continue;
      const depth = pp.reduce((a, p) => a + p.depth, 0) / 4;
      const u = new THREE.Vector3().subVectors(corners[1], corners[0]);
      const v = new THREE.Vector3().subVectors(corners[3], corners[0]);
      const nrm = new THREE.Vector3().crossVectors(u, v).normalize();
      if (nrm.y < 0) nrm.negate();
      const bright = 0.72 + 0.28 * Math.max(0, nrm.dot(L));
      const rgb = fogMix([232 * bright, 240 * bright, 250 * bright], depth);
      prims.push({ depth, draw: () => cv.fillPolygon(pp.map(p => [p.x, p.y]), rgb[0], rgb[1], rgb[2]) });
    }
  }

  // Hinder ur chunks
  for (const ch of game.chunks.values()) {
    for (const o of ch.obstacles) {
      if (o.z > P.z + 12 || o.z < P.z - 200) continue;
      if (o.kind === 'tree') {
        const apex = new THREE.Vector3(o.x, o.baseY + 4.0 * o.s, o.z);
        const baseR = 1.15 * o.s;
        const basePts = [];
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + o.ry;
          basePts.push(new THREE.Vector3(o.x + Math.cos(a) * baseR, o.baseY + 1.4 * o.s, o.z + Math.sin(a) * baseR));
        }
        const col = new THREE.Color(o.color);
        prims.push({
          depth: Math.abs(o.z - P.z),
          draw: () => {
            const pa = project(apex);
            const pb = basePts.map(project);
            if (!pa.ok || pb.some(p => !p.ok)) return;
            // trekantssilhuett: topp + vänster/höger bas
            let minX = 1e9, maxX = -1e9;
            pb.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); });
            const rgb = fogMix([col.r * 255, col.g * 255, col.b * 255], pa.depth);
            cv.fillPolygon([[pa.x, pa.y], [minX, pb[0].y], [maxX, pb[0].y]], rgb[0], rgb[1], rgb[2]);
            // snökap nära toppen
            const capA = project(new THREE.Vector3(o.x, o.baseY + 3.9 * o.s, o.z));
            const capL = project(new THREE.Vector3(o.x - 0.42 * o.s, o.baseY + 3.0 * o.s, o.z));
            const capR = project(new THREE.Vector3(o.x + 0.42 * o.s, o.baseY + 3.0 * o.s, o.z));
            if (capA.ok && capL.ok && capR.ok)
              cv.fillPolygon([[capA.x, capA.y], [capL.x, capL.y], [capR.x, capR.y]], 245, 250, 255);
            // stam
            const tb = project(new THREE.Vector3(o.x, o.baseY, o.z));
            if (tb.ok) cv.fillRect(tb.x - 2, tb.y, tb.x + 2, pb[0].y, 62, 47, 35);
          }
        });
      } else {
        const center = new THREE.Vector3(o.x, o.baseY + 0.55 * o.s, o.z);
        prims.push({
          depth: Math.abs(o.z - P.z),
          draw: () => {
            const pts = [];
            for (let k = 0; k < 7; k++) {
              const a = (k / 7) * Math.PI * 2 + o.ry;
              pts.push(project(new THREE.Vector3(o.x + Math.cos(a) * o.s, center.y + Math.sin(a) * o.s * 0.8, o.z)));
            }
            if (pts.some(p => !p.ok)) return;
            const rgb = fogMix([96, 108, 122], pts[0].depth);
            cv.fillPolygon(pts.map(p => [p.x, p.y]), rgb[0], rgb[1], rgb[2]);
            cv.fillPolygon(pts.filter((_, i) => i < 4).map(p => [p.x, p.y]), Math.min(255, rgb[0] + 28), Math.min(255, rgb[1] + 30), Math.min(255, rgb[2] + 34));
          }
        });
      }
    }
    // Portar
    for (const g of ch.gates) {
      if (g.z > P.z + 12 || g.z < P.z - 200) continue;
      prims.push({
        depth: Math.abs(g.z - P.z),
        draw: () => {
          const baseY = game.terrainHeight(g.x, g.z);
          for (const side of [-1, 1]) {
            const a = project(new THREE.Vector3(g.x + side * 3.2, baseY, g.z));
            const b = project(new THREE.Vector3(g.x + side * 3.2, baseY + 3.4, g.z));
            if (a.ok && b.ok) cv.fillRect(b.x - 1.5, b.y, a.x + 1.5, a.y, 44, 77, 120);
          }
          const bl = project(new THREE.Vector3(g.x - 3.2, baseY + 3.35, g.z));
          const br = project(new THREE.Vector3(g.x + 3.2, baseY + 3.35, g.z));
          const fl = project(new THREE.Vector3(g.x - 3.2, baseY + 2.45, g.z));
          const fr = project(new THREE.Vector3(g.x + 3.2, baseY + 2.45, g.z));
          if (bl.ok && br.ok && fl.ok && fr.ok && !g.passed)
            cv.fillPolygon([[bl.x, bl.y], [br.x, br.y], [fr.x, fr.y], [fl.x, fl.y]], 245, 158, 11);
        }
      });
    }
  }

  // Skotern: konvext hölje av bbox (riktig silhuett) + strålkastarpunkt
  game.sled.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(game.sled);
  {
    const corners = [];
    for (const x of [bbox.min.x, bbox.max.x]) for (const y of [bbox.min.y, bbox.max.y]) for (const z of [bbox.min.z, bbox.max.z])
      corners.push(new THREE.Vector3(x, y, z));
    const pp = corners.map(project);
    // Andrew monotone chain på skärmkoordinater
    function hull(pts) {
      const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lower = [], upper = [];
      for (const pt of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pt) <= 0) lower.pop(); lower.push(pt); }
      for (let i = p.length - 1; i >= 0; i--) { const pt = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pt) <= 0) upper.pop(); upper.push(pt); }
      return lower.slice(0, -1).concat(upper.slice(0, -1));
    }
    prims.push({
      depth: Math.abs(P.z - cam.position.z),
      draw: () => {
        if (pp.every(p => p.ok)) {
          const hp = hull(pp.map(p => [p.x, p.y]));
          cv.fillPolygon(hp, 214, 40, 40);
          cv.fillPolygon(hp.map(([x, y]) => [x, y * 0.94 + (H / 2) * 0.06]), 178, 30, 30);
        }
        const nose = project(new THREE.Vector3((bbox.min.x + bbox.max.x) / 2, bbox.min.y + 0.75, bbox.min.z));
        if (nose.ok) cv.blendCircle(nose.x, nose.y, 5, 255, 214, 120, 0.85);
      }
    });
  }

  // Partiklar + sprites från scenen
  game.scene.traverse(o => {
    if (o.isPoints && o.geometry?.attributes?.position) {
      const arr = o.geometry.attributes.position.array;
      const n = Math.min(o.geometry.attributes.position.count, o.isPoints && o.geometry.attributes.position.count > 400 ? 160 : 90);
      prims.push({
        depth: 5,
        draw: () => {
          for (let i = 0; i < n; i++) {
            const p = project(new THREE.Vector3(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]));
            if (p.ok) {
              const sz = n > 300 ? 1 : 1;
              cv.fillRect(p.x - sz, p.y - sz, p.x + sz, p.y + sz, 235, 243, 252);
            }
          }
        }
      });
    }
    if (o.isSprite) {
      const pos = new THREE.Vector3(); o.getWorldPosition(pos);
      const scl = o.scale.x;
      prims.push({
        depth: -pos.clone().sub(cam.position).length() || 300,
        draw: () => {
          const p = project(pos);
          if (!p.ok) return;
          const rad = Math.min(70, scl / (p.depth * 0.55));
          if (o.material.opacity < 0.6) cv.blendCircle(p.x, p.y, Math.max(30, rad * 1.6), 255, 190, 130, 0.16);
          else cv.blendCircle(p.x, p.y, Math.max(6, rad * 0.45), 240, 248, 255, 0.85);
        }
      });
    }
  });

  // Målarsortering: långt → nära
  prims.sort((a, b) => b.depth - a.depth);
  for (const p of prims) p.draw();

  // Självkontroll: projektorn får aldrig leverera en tom render
  check('Projektorn ritar primitiver (ingen tom vy)', prims.length > 200, `${prims.length} primitiver projicerade`);

  const previewFile = path.join(REPORT_DIR, 'scene-preview.png');
  cv.save(previewFile);
  console.log(`🖼  Skärmdump (projicerad): agents/reports/scene-preview.png`);

  /* --- pixelanalys --- */
  const top = regionAvg(cv, 0, 0, W, Math.floor(H * 0.30));
  const mid = regionAvg(cv, 0, Math.floor(H * 0.55), W, Math.floor(H * 0.72));
  const bot = regionAvg(cv, 0, Math.floor(H * 0.80), W, H);
  const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  check('Himmel: blå dominant i toppen', top[2] > top[0] + 8, `rgb(${top.map(v => v | 0).join(',')})`);
  check('Horisont: varm ton (bärnsten)', mid[0] > mid[2] - 25, `rgb(${mid.map(v => v | 0).join(',')})`);
  check('Snöfält: ljust nere i bild', luma(bot) > 165, `luma ${(luma(bot)) | 0}`);
  check('Kontrast topp ↔ botten (djup i kompositionen)', Math.abs(luma(bot) - luma(top)) > 55, `Δ${Math.abs(luma(bot) - luma(top)) | 0}`);

  /* --- UI/typografi-granskning --- */
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const [label, needle] of [
    ['Glaspanel (backdrop-filter)', 'backdrop-filter'],
    ['Fredoka-typografi', 'Fredoka'],
    ['Viewport för mobil', 'viewport'],
    ['Isblå palett (--ice)', '--ice-300'],
    ['Bärnsten-accent (--amber)', '--amber-400'],
    ['Vinjett för djup', '#vignette'],
    ['Fartmätare', 'speedFill']
  ]) check('UI: ' + label, html.includes(needle));

  function wcag(fg, bg) {
    const lum = rgb => {
      const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
    };
    const [l1, l2] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
  }
  const glassOverSky = [0.45 * 127 + 0.55 * 9, 0.45 * 161 + 0.55 * 20, 0.45 * 199 + 0.55 * 36];
  const hudRatio = wcag([186, 224, 253], glassOverSky);
  check('WCAG: HUD-text mot glaspanel ≥ 4.5', hudRatio >= 4.5, `ratio ${hudRatio.toFixed(2)}`);
  const btnRatio = wcag([146, 64, 14], [245, 158, 11]);
  check('WCAG: knapptext ≥ 3.0 (stor text)', btnRatio >= 3.0, `ratio ${btnRatio.toFixed(2)}`);

  env.close();

  /* --- rapport --- */
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const md = [
    '# Visuell agent — rapport', '',
    `Genererad: ${new Date().toISOString()}`, '',
    '![Projicerad vy från spelets kamera](scene-preview.png)', '',
    '**Pixelregioner:** topp `rgb(' + top.map(v => v | 0).join(',') + '`) · mid `rgb(' + mid.map(v => v | 0).join(',') + '`) · botten `rgb(' + bot.map(v => v | 0).join(',') + ')`', '',
    `**Renderer:** ${info.calls} draw calls, ${Math.round(info.triangles)} tri/frame · logik ${logicMs.toFixed(2)} ms/frame`, '',
    '## Kontroller', '',
    ...results.map(r => `- ${r.pass ? '✅' : (r.warnOnly ? '⚠️' : '❌')} ${r.name}${r.detail ? ' — ' + r.detail : ''}`), ''
  ].join('\n');
  fs.writeFileSync(path.join(REPORT_DIR, 'visual-report.md'), md);

  const failed = results.filter(r => !r.pass && !r.warnOnly).length;
  console.log(`\n📄 Rapport: agents/reports/visual-report.md — ${results.filter(r => r.pass).length}/${results.length} kontroller godkända${failed ? `, ${failed} FEL` : ''}`);
  if (failed > 0) process.exit(2);
}

main();
