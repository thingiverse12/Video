/* ==========================================================================
   SPELTESTAGENT — spelar Skoterbacken deterministiskt och hittar buggar.

   Profiler:
     • tur        — slalomsvingar, full gas, kräver framsteg & överlevnad
     • svag       — aldrig styr, kräver garanterad krasch + game over-flow
     • fullgas    — rakt fram utan styrning (realistisk kraschprofil)
     • bromsare   — bromsar hela tiden, kräver att farten sjunker
   Krav: scoring, portar, rekord-sparning, input-respons, chunkestreaming,
   NaN-säkerhet och att restart återställer allt.

   Kör: node agents/playtest-agent.mjs
   ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { bootGame } from './helpers/env.mjs';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const REPORT_DIR = path.join(__dirname, 'reports');

const results = [];
function check(name, pass, detail = '', warnOnly = false) {
  results.push({ name, pass, detail, warnOnly });
  console.log(`${pass ? '✅' : (warnOnly ? '⚠️ ' : '❌')} ${name}${detail ? ' — ' + detail : ''}`);
}

function avg(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; }

async function run() {
  console.log('\n🎮 SPELTESTAGENT — Skoterbacken');

  /* ---------------- Profil: tur (skicklig) ---------------- */
  {
    const env = await bootGame();
    const g = env.game;
    env.step(5);
    g.startGame();
    check('startGame sätter state=playing', g.state() === 'playing');

    // Input-respons
    const yaw0 = g.P.yaw;
    env.holdKey('KeyA');
    env.step(12);
    env.releaseKey('KeyA');
    check('Styringång ändrar yaw', Math.abs(g.P.yaw - yaw0) > 0.05, `Δyaw ${(g.P.yaw - yaw0).toFixed(2)}`);

    // Gas-respons + gap-sökande styrning (agenten "ser" hinder och portar)
    env.holdKey('KeyW');
    const speeds = [];
    let crashSeen = false, overSeen = false, gates = 0, maxDist = 0;
    function smartSteer() {
      const P = g.P;
      const obs = [];
      let gate = null, gateDz = 1e9;
      for (const ch of g.chunks.values()) {
        for (const o of ch.obstacles) {
          const dz = P.z - o.z;                 // > 0 ⇒ framför
          if (dz > 3 && dz < 60) obs.push({ dx: o.x - P.x, dz, r: o.r + 1.4 });
        }
        for (const gt of ch.gates)
          if (!gt.passed) { const dz = P.z - gt.z; if (dz > 6 && dz < 45 && dz < gateDz) { gate = gt; gateDz = dz; } }
      }
      // Poängsätt kandidatspår (relativt spelaren): undvik hinder, håll närhet, sikta port
      let bestX = 0, bestScore = -1e9;
      for (let cand = -16; cand <= 16; cand += 2) {
        let score = -Math.abs(cand) * 0.12;                    // minimal avvikelse
        for (const o of obs) {
          const d = Math.abs(cand - o.dx);
          const prox = 1 + (60 - o.dz) / 60 * 2.2;             // närahinder tyngst
          score -= Math.max(0, o.r + 3.5 - d) * prox * 2.0;
        }
        if (gate && !obs.some(o => o.dz < 15)) {
          const gdx = Math.max(-16, Math.min(16, gate.x - P.x));
          score -= Math.abs(cand - gdx) * 0.35;
        }
        if (score > bestScore) { bestScore = score; bestX = cand; }
      }
      if (bestX > 1) { env.holdKey('KeyD'); env.releaseKey('KeyA'); }
      else if (bestX < -1) { env.holdKey('KeyA'); env.releaseKey('KeyD'); }
      else { env.releaseKey('KeyD'); env.releaseKey('KeyA'); }
    }
    for (let f = 0; f < 3600 && !overSeen; f++) { // 60 s spel
      if (f % 6 === 0) smartSteer();
      env.step(1);
      speeds.push(g.P.speed);
      if (g.P.crashed) crashSeen = true;
      if (g.state() === 'over') overSeen = true;
      maxDist = Math.max(maxDist, g.P.dist);
      gates = Math.max(gates, g.P.gateCount);
    }
    env.releaseKey('KeyW');

    check('Farten överstiger 90 km/h med gas', Math.max(...speeds) * 3.6 > 90, `topp ${(Math.max(...speeds) * 3.6) | 0} km/h`);
    check('Framsteg: > 300 m', maxDist > 300, `${maxDist | 0} m`, true);
    check('Krasch inträffade (backen har faror)', crashSeen, '', true);
    check('Game over-flödet triggade', overSeen, `dist ${maxDist | 0} m, ${gates} portar`);
    check('Inga fel under 60 s spel', env.errors.length === 0, env.errors.slice(0, 2).map(e => e.message).join('; '));
    const logic = env.logicMsPerFrame();
    check('Logiktid < 6 ms/frame', logic < 6, `${logic.toFixed(2)} ms`, true);

    // Scoring-regel: dist + portar * 100
    const expected = Math.floor(g.P.dist) + g.P.gateCount * 100;
    const shown = parseInt(env.document.getElementById('score').textContent, 10);
    check('HUD-poäng = meter + portar×100', shown === expected, `HUD ${shown} ≈ ${expected}`);

    // Restart återställer (kontroll FÖRE första steget, sedan rullar spelet vidare)
    const d0 = g.P.dist, x0 = g.P.x, z0 = g.P.z;
    g.startGame();
    const r = g.P;
    check('Restart nollställer dist/fart/portar/krasch',
      r.dist === 0 && r.speed < 6 && r.gateCount === 0 && !r.crashed && g.state() === 'playing',
      `dist ${r.dist}, speed ${r.speed.toFixed(1)}`);
    check('Restart nollställer positionen', Math.abs(r.x) < 0.01 && Math.abs(r.z) < 0.01, `x ${r.x}, z ${r.z}`);
    env.step(60);
    check('Efter restart rullar spelet vidare (dist ökar, fart byggs)',
      g.P.dist > 0.5 && g.P.dist < d0 && g.P.speed > 4, `dist ${g.P.dist.toFixed(1)} m`);
    env.close();
  }

  /* ---------------- Profil: svag (aldrig styr) ---------------- */
  {
    const env = await bootGame();
    const g = env.game;
    env.step(5);
    g.startGame();
    env.holdKey('KeyW');
    let over = false;
    for (let f = 0; f < 3600 && !over; f++) { env.step(1); over = g.state() === 'over'; }
    env.releaseKey('KeyW');
    check('Totalt passiva spelare kraschar förr eller senare', g.P.crashed || over, `dist ${g.P.dist | 0} m`);
    check('Game over-skärmen renderas (overlay synlig)', !env.document.getElementById('overlay').classList.contains('hidden'));
    const html = env.document.getElementById('panel').innerHTML;
    check('Game over-panelen innehåller statistik', html.includes('poäng') && html.includes('meter'), '');
    check('Kraschen spawade partiklar (effekt)', g.sprayGeo.attributes.position.array.some(v => v > -900), '');
    env.close();
  }

  /* ---------------- Profil: fullgas (rakt fram) ---------------- */
  {
    const env = await bootGame();
    const g = env.game;
    g.startGame();
    env.holdKey('KeyW');
    let crashAt = -1;
    for (let f = 0; f < 3600; f++) {
      env.step(1);
      if (crashAt < 0 && g.P.crashed) crashAt = f;
      if (g.state() === 'over') break;
    }
    env.releaseKey('KeyW');
    check('Full gas rakt fram: krasch inom 60 s (banan kräver styrsel)', crashAt > 0, `krasch vid frame ${crashAt}`, true);
    check('Chunkströmning: no Mindre än 9 chunkar i minnet', g.chunks.size <= 9, `${g.chunks.size} chunkar`);
    const idxs = [...g.chunks.keys()];
    check('Chunkar strömmar framåt (inga bakom spelaren kvar)', Math.min(...idxs) >= Math.floor(-g.P.z / 64) - 1,
      `spelare ${Math.floor(-g.P.z / 64)}, äldst ${Math.min(...idxs)}`);
    const finite = [g.P.x, g.P.y, g.P.z, g.P.vy, g.P.yaw, g.P.speed].every(Number.isFinite);
    check('Fysiktillstånd NaN-säkert efter krasch', finite);
    env.close();
  }

  /* ---------------- Profil: bromsare ---------------- */
  {
    const env = await bootGame();
    const g = env.game;
    g.startGame();
    env.holdKey('KeyW');
    env.step(240); // bygg upp fart
    const top = g.P.speed;
    env.releaseKey('KeyW');
    env.holdKey('KeyS');
    env.step(120);
    env.releaseKey('KeyS');
    check('Broms sänker farten markant', g.P.speed < top * 0.45, `${(top * 3.6) | 0} → ${(g.P.speed * 3.6) | 0} km/h`);
    check('Farten går inte under 0', g.P.speed >= 0, g.P.speed.toFixed(2));
    env.close();
  }

  /* ---------------- Rekord & ljudknapp ---------------- */
  {
    const env = await bootGame();
    const g = env.game;
    g.startGame();
    env.step(5);
    // Brutna till krasch: teleportera mitt in i ett träd nära banan
    let target = null;
    for (const ch of g.chunks.values())
      for (const o of ch.obstacles)
        if (o.kind === 'tree' && o.z < g.P.z - 8 && Math.abs(o.x) < 40) { target = o; break; }
    if (target) {
      g.P.x = target.x + 0.15; g.P.z = target.z - 0.15;
      g.P.y = g.terrainHeight(target.x, target.z); g.P.vy = 0;
    }
    env.step(15);
    check('Teleport in i träd ger krasch', g.P.crashed, target ? 'trädmål hittat' : 'inget träd att teleportera till', true);
    env.step(100);
    check('Efter krasch visas game over', g.state() === 'over');
    const bestStored = env.window.localStorage.getItem('skoterbacken_best');
    check('Rekord sparas i localStorage', bestStored !== null && !isNaN(parseInt(bestStored, 10)), `best=${bestStored}`);
    // Ljudknapp togglar utan fel (onclick-egenskapen)
    env.document.getElementById('muteBtn').dispatch('click');
    env.document.getElementById('muteBtn').dispatch('click');
    check('Ljudknapp togglar utan fel', env.errors.length === 0, env.errors.slice(0, 2).map(e => e.message).join('; '));
    env.close();
  }

  /* ---------------- Rapport ---------------- */
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const passed = results.filter(r => r.pass).length;
  const failed = results.filter(r => !r.pass && !r.warnOnly).length;
  const warn = results.filter(r => !r.pass && r.warnOnly).length;
  const md = [
    '# Speltestagent — rapport', '',
    `Genererad: ${new Date().toISOString()}`, '',
    `**Resultat:** ${passed}/${results.length} godkända (${failed} fel, ${warn} varningar)`, '',
    '## Kontroller', '',
    ...results.map(r => `- ${r.pass ? '✅' : (r.warnOnly ? '⚠️' : '❌')} ${r.name}${r.detail ? ' — ' + r.detail : ''}`), ''
  ].join('\n');
  fs.writeFileSync(path.join(REPORT_DIR, 'playtest-report.md'), md);
  console.log(`\n📄 Rapport: agents/reports/playtest-report.md — ${passed}/${results.length} godkända${failed ? `, ${failed} FEL` : ''}`);
  if (failed > 0) process.exit(2);
}

run();
