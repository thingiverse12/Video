// ============================================================================
//  BLOSSET — 2D top-down berättelsespel
//  Du är Kael, den sista väktaren av Blosset (en urgammal helig eld).
//  Mörkret slänger sig in från kanterna och vill släcka elden. Samla eldstammare,
//  försvar elden, och utforska en värld som långtar efter ljus — till ett val som
//  avgör slutet.
// ============================================================================
import { beat, CONTROLS, STORY, SUBTITLE, TITLE } from './story';

// ----------------------------- Konstanter ----------------------------------
const W = 960, H = 600;           // interna resolution
const TILE = 32;
const MAP_W = 32;                 // tiles
const MAP_H = 22;
const WORLD_W = MAP_W * TILE;
const WORLD_H = MAP_H * TILE;

const PLAYER_R = 13;
const PLAYER_SPEED = 2.7;
const BLOSSET_R = 26;
const EMBER_R = 11;
const ENEMY_R = 14;
const ENEMY_SPEED = 1.05;
const NIGHT_SPEED = 1.55;

// ----------------------------- Hjälpjargong ------------------------------
function clamp(v: number, a: number, b: number) { return v < a ? a : v > b ? b : v; }
function dist(ax: number, ay: number, bx: number, by: number) {
  const dx = ax - bx, dy = ay - by;
  return Math.hypot(dx, dy);
}
function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }

// Lätt "noise" för terrängfärg (deterministisk med seed)
function hash(x: number, y: number, seed: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

// ----------------------------- Input -------------------------------------
const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
canvas.width = W;
canvas.height = H;

const keys: Record<string, boolean> = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

const justPressed: Record<string, boolean> = {};
window.addEventListener('keydown', (e) => {
  if (!justPressed[e.code]) justPressed[e.code] = true;
});

// Klicka för dialog/interaktion
let clickQueued = false;
canvas.addEventListener('click', () => {
  clickQueued = true;
});

// ----------------------------- Spelstate ----------------------------------
type Phase = 'title' | 'dialogue' | 'playing' | 'choice' | 'ending' | 'paused';

interface Ember {
  x: number; y: number; taken: boolean; id: string;
}
interface Enemy {
  x: number; y: number; vx: number; vy: number; hp: number; speed: number;
}
interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; col: string;
}

const state = {
  phase: 'title' as Phase,
  player: { x: WORLD_W / 2, y: WORLD_H / 2, r: PLAYER_R, facing: 1, bob: 0 },
  blosset: { x: WORLD_W / 2, y: WORLD_H / 2, r: BLOSSET_R, fuel: 100, max: 100, flick: 0 },
  embers: [] as Ember[],
  enemies: [] as Enemy[],
  particles: [] as Particle[],
  embersCollected: 0,
  totalEmbers: 3,
  night: 0,                 // antalet completed nights
  cycle: 'night' as 'day' | 'night',
  dayTimer: 0,
  nightTimer: 0,
  dayLen: 1400,             // ms per dag (vi use fps delta)
  nightLen: 1600,
  time: 0,
  cam: { x: 0, y: 0 },
  flash: 0,
  shake: 0,
  _spawnAcc: 0,
  _trig1: false,
  _trig2: false,
  _trig3: false,
  _mouse: { x: 0, y: 0 },
  dialogue: { lines: [] as { who: string; text: string }[], idx: 0, shown: 0, _acc: 0 },
  choiceMade: false,
  endingId: '' as string,
  message: '',
  messageT: 0,
};

// ----------------------------- Initialisering -----------------------------
function initEmbers() {
  state.embers = [
    { x: 9 * TILE, y: 5 * TILE, taken: false, id: 'ember1' },    // norr
    { x: 24 * TILE, y: 16 * TILE, taken: false, id: 'ember2' },  // berg/söder
    { x: 6 * TILE, y: 18 * TILE, taken: false, id: 'ember3' },    // söder
  ];
}

function resetGame() {
  state.player.x = WORLD_W / 2;
  state.player.y = WORLD_H / 2;
  state.player.facing = 1;
  state.blosset.fuel = 100;
  state.embersCollected = 0;
  state.night = 0;
  state.cycle = 'night';
  state.dayTimer = 0;
  state.nightTimer = 0;
  state.enemies = [];
  state.particles = [];
  state.flash = 0;
  state.shake = 0;
  state.choiceMade = false;
  state.endingId = '';
  initEmbers();
  state.time = 0;
}

function startStory() {
  resetGame();
  const b = beat('start')!;
  state.dialogue.lines = b.lines.map((l) => ({ ...l }));
  state.dialogue.idx = 0;
  state.dialogue.shown = 0;
  state.dialogue._acc = 0;
  state.phase = 'dialogue';
}

// ----------------------------- Particle helpers ---------------------------
function spawnBurst(x: number, y: number, n: number, col: string, spd = 2) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * spd + 0.5;
    state.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0, max: 30 + Math.random() * 25, r: Math.random() * 2.5 + 1, col,
    });
  }
}

function msg(text: string) { state.message = text; state.messageT = 140; }

// ----------------------------- Berättelse-system --------------------------
function beginDialogue(id: string) {
  const b = beat(id);
  if (!b) return;
  state.dialogue.lines = b.lines.map((l) => ({ ...l }));
  state.dialogue.idx = 0;
  state.dialogue.shown = 0;
  state.dialogue._acc = 0;
  state.phase = 'dialogue';
}

function advanceDialogue() {
  state.dialogue.idx++;
  state.dialogue.shown = 0;
  if (state.dialogue.idx >= state.dialogue.lines.length) {
    // slut på beat
    if (state.phase === 'dialogue' && state.endingId) {
      state.phase = 'ending';
    } else {
      state.phase = 'playing';
    }
  }
}

// ----------------------------- Fiender / Mörkret ---------------------------
function spawnEnemy() {
  // spawn vid kanterna, riktad mot blosset
  const side = Math.floor(Math.random() * 4);
  let x, y;
  const m = 30;
  if (side === 0) { x = Math.random() * WORLD_W; y = m; }
  else if (side === 1) { x = WORLD_W - m; y = Math.random() * WORLD_H; }
  else if (side === 2) { x = Math.random() * WORLD_W; y = WORLD_H - m; }
  else { x = m; y = Math.random() * WORLD_H; }
  const speed = state.cycle === 'night' ? NIGHT_SPEED : ENEMY_SPEED;
  state.enemies.push({ x, y, vx: 0, vy: 0, hp: 1, speed });
}

function updateEnemies(dt: number) {
  const px = state.player.x, py = state.player.y;
  const bx = state.blosset.x, by = state.blosset.y;
  for (const e of state.enemies) {
    // rörelse: om inte nära blosset, gå mot det; annars mot spelaren ibland
    let tx = bx, ty = by;
    if (dist(e.x, e.y, bx, by) < 120 && Math.random() < 0.3) { tx = px; ty = py; }
    const dx = tx - e.x, dy = ty - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.vx = (dx / d) * e.speed;
    e.vy = (dy / d) * e.speed;
    e.x += e.vx;
    e.y += e.vy;

    // kollision med blosset
    if (dist(e.x, e.y, bx, by) < BLOSSET_R + ENEMY_R - 4) {
      state.blosset.fuel -= 8 * dt;
      state.flash = 0.5;
      state.shake = 8;
      // enemy försvinner (släcker lite)
      spawnBurst(e.x, e.y, 8, '#ff7a3a');
      e.hp = 0;
    }
    // kollision med spelaren -> smasha
    if (dist(e.x, e.y, px, py) < PLAYER_R + ENEMY_R - 3) {
      // knockback fiende
      const dx2 = e.x - px, dy2 = e.y - py;
      const dd = Math.hypot(dx2, dy2) || 1;
      e.x += (dx2 / dd) * 14;
      e.y += (dy2 / dd) * 14;
      state.player.facing = dx2 >= 0 ? 1 : -1;
    }
  }
  // gallra döda
  state.enemies = state.enemies.filter((e) => e.hp > 0);
}

// ----------------------------- Partikel-uppdatering ------------------------
function updateParticles(dt: number) {
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.94;
    p.vy *= 0.94;
  }
  state.particles = state.particles.filter((p) => p.life < p.max);
}

// ----------------------------- Blosset-uppdatering -------------------------
function updateBlosset(dt: number) {
  // lågbränsle: mörker sprids
  state.blosset.flick += dt;
  // natural förbränning (slow)
  state.blosset.fuel -= 0.6 * dt;
  // eldstammare fyller
  if (state.blosset.fuel < state.blosset.max) {
    // samla near blosset? vi fyller när spelaren har ember i bagage
  }
  state.blosset.fuel = clamp(state.blosset.fuel, 0, state.blosset.max);

  // blosset brinner upp partikel
  if (Math.random() < 0.6) {
    state.particles.push({
      x: state.blosset.x + (Math.random() - 0.5) * 20,
      y: state.blosset.y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 0.6,
      vy: -Math.random() * 1.6 - 0.4,
      life: 0, max: 40, r: Math.random() * 2 + 1,
      col: Math.random() < 0.5 ? '#ffcf6a' : '#ff8a3a',
    });
  }
}

// ----------------------------- Dag/natt-cykel -----------------------------
function updateCycle(dt: number) {
  if (state.cycle === 'night') {
    state.nightTimer += dt;
    if (state.nightTimer > state.nightLen) {
      state.cycle = 'day';
      state.dayTimer = 0;
      state.night++;
      msg('Natt ' + state.night + ' är slut. Solenvågen återvänder — för en stund.');
    }
  } else {
    state.dayTimer += dt;
    if (state.dayTimer > state.dayLen) {
      state.cycle = 'night';
      state.nightTimer = 0;
      msg('Mörkret faller över dalen. Värva vakt — elden måste hållas vid liv.');
    }
  }
}

function updateSpawns(dt: number) {
  if (state.cycle !== 'night') return;
  // spawn-takt beroende på natt-antal
  const interval = Math.max(600, 1800 - state.night * 180);
  state._spawnAcc = state._spawnAcc + dt;
  const maxEnemies = 6 + state.night * 2;
  if (state._spawnAcc > interval && state.enemies.length < maxEnemies) {
    spawnEnemy();
    state._spawnAcc = 0;
  }
}

// ----------------------------- Dialogtypning -----------------------------
function updateDialogue(dt: number) {
  const line = state.dialogue.lines[state.dialogue.idx];
  if (!line) return;
  const target = line.text.length;
  if (state.dialogue.shown < target) {
    // typerhastighet: ~18 ms per tecken
    const rate = 18;
    state.dialogue._acc += dt;
    while (state.dialogue._acc >= rate && state.dialogue.shown < target) {
      state.dialogue.shown++;
      state.dialogue._acc -= rate;
    }
  }
  if ((justPressed['Space'] || justPressed['Enter'] || clickQueued) && state.dialogue.shown >= target) {
    clickQueued = false;
    justPressed['Space'] = false;
    justPressed['Enter'] = false;
    advanceDialogue();
  } else if ((justPressed['Space'] || justPressed['Enter'] || clickQueued) && state.dialogue.shown < target) {
    // snabb visa hela
    clickQueued = false;
    state.dialogue.shown = target;
  }
}

// ----------------------------- Spelaruppdatering --------------------------
function updatePlaying(dt: number) {
  const p = state.player;
  let dx = 0, dy = 0;
  if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) { dx -= 1; p.facing = -1; }
  if (keys['KeyD'] || keys['ArrowRight']) { dx += 1; p.facing = 1; }
  const len = Math.hypot(dx, dy);
  if (len > 0) { dx /= len; dy /= len; p.bob += dt * 10; }
  p.x += dx * PLAYER_SPEED;
  p.y += dy * PLAYER_SPEED;
  // hinder: kanterna + stenblock
  p.x = clamp(p.x, p.r, WORLD_W - p.r);
  p.y = clamp(p.y, p.r, WORLD_H - p.r);

  // inte gå in i blosset
  if (dist(p.x, p.y, state.blosset.x, state.blosset.y) < BLOSSET_R + p.r - 2) {
    const a = Math.atan2(p.y - state.blosset.y, p.x - state.blosset.x);
    p.x = state.blosset.x + Math.cos(a) * (BLOSSET_R + p.r - 2);
    p.y = state.blosset.y + Math.sin(a) * (BLOSSET_R + p.r - 2);
  }

  // samla eldstammare
  for (const e of state.embers) {
    if (e.taken) continue;
    if (dist(p.x, p.y, e.x, e.y) < PLAYER_R + EMBER_R) {
      e.taken = true;
      state.embersCollected++;
      spawnBurst(e.x, e.y, 24, '#ffd27a', 3);
      state.flash = 0.3;
      msg('Eldstamme insamlat. Blossets värme ökar.');

      // trigga berättelse för första skärvan
      if (e.id === 'ember1' && !state._trig1) { state._trig1 = true; beginDialogue('ember1'); return; }
      if (e.id === 'ember2' && !state._trig2) { state._trig2 = true; beginDialogue('ember2'); return; }
      if (e.id === 'ember3' && !state._trig3) { state._trig3 = true; beginDialogue('ember3'); return; }

      // blosset fylls
      state.blosset.fuel = clamp(state.blosset.fuel + 22, 0, state.blosset.max);
    }
  }

  // alla skärvor insamlade -> val
  if (state.embersCollected >= state.totalEmbers && !state.choiceMade) {
    state.choiceMade = true;
    state.phase = 'choice';
  }

  // fiender & blosset
  updateEnemies(dt);
  updateBlosset(dt);
  updateSpawns(dt);
  updateCycle(dt);
  updateParticles(dt);

  // blosset för lågt -> förlust
  if (state.blosset.fuel <= 0) {
    beginDialogue('ending_extinguish');
    state.endingId = 'ending_extinguish';
    return;
  }

  // kamera follow
  state.cam.x = lerp(state.cam.x, clamp(p.x - W / 2, 0, WORLD_W - W), 0.12);
  state.cam.y = lerp(state.cam.y, clamp(p.y - H / 2, 0, WORLD_H - H), 0.12);

  if (state.flash > 0) state.flash -= dt * 2;
  if (state.shake > 0) state.shake -= dt * 30;
  if (state.messageT > 0) state.messageT -= dt;
}

// ----------------------------- Val / avsluta ------------------------------
function makeChoice(extinguish: boolean) {
  state.endingId = extinguish ? 'ending_extinguish' : 'ending_fuel';
  beginDialogue(state.endingId);
}

// ----------------------------- Ritning ----------------------------------
function drawTerrain() {
  // bakgrund
  ctx.fillStyle = state.cycle === 'night' ? '#14172a' : '#243a2e';
  ctx.fillRect(0, 0, W, H);

  // terrängfärg per tile
  const ox = -state.cam.x, oy = -state.cam.y;
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const sx = tx * TILE + ox;
      const sy = ty * TILE + oy;
      if (sx < -TILE || sx > W || sy < -TILE || sy > H) continue;
      const n = hash(tx, ty, state.night);
      if (state.cycle === 'night') {
        ctx.fillStyle = `rgba(${30 + n * 18},${33 + n * 18},${58 + n * 24},1)`;
      } else {
        ctx.fillStyle = `rgba(${36 + n * 26},${58 + n * 28},${46 + n * 24},1)`;
      }
      ctx.fillRect(sx, sy, TILE, TILE);
    }
  }
  // randmaskning: mörkare vid kanterna (atmosfär)
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, state.cycle === 'night' ? 'rgba(2,3,12,0.85)' : 'rgba(2,10,6,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawBlosset() {
  const b = state.blosset;
  const sx = b.x - state.cam.x;
  const sy = b.y - state.cam.y;
  // glöd
  const lowFuel = b.fuel / b.max;
  const glowR = BLOSSET_R * (1.6 + 0.8 * lowFuel) + Math.sin(b.flick * 0.1) * 3;
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
  g.addColorStop(0, `rgba(255,180,80,${0.5 * lowFuel + 0.1})`);
  g.addColorStop(0.4, `rgba(255,120,40,${0.25 * lowFuel})`);
  g.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
  ctx.fill();

  // själva elden
  const f = Math.sin(b.flick * 0.2) * 2;
  ctx.fillStyle = '#ff7a2a';
  ctx.beginPath();
  ctx.arc(sx, sy, BLOSSET_R - 2 + f, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd070';
  ctx.beginPath();
  ctx.arc(sx, sy, BLOSSET_R - 8 + f, 0, Math.PI * 2);
  ctx.fill();

  // lite vit kärna
  ctx.fillStyle = 'rgba(255,245,210,0.8)';
  ctx.beginPath();
  ctx.arc(sx, sy, BLOSSET_R - 14, 0, Math.PI * 2);
  ctx.fill();
}

function drawEmbers() {
  for (const e of state.embers) {
    if (e.taken) continue;
    const sx = e.x - state.cam.x, sy = e.y - state.cam.y;
    const pulse = 1 + Math.sin(state.time * 0.005 + e.x) * 0.12;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, EMBER_R * 2.4);
    g.addColorStop(0, 'rgba(255,210,120,0.9)');
    g.addColorStop(0.4, 'rgba(255,150,60,0.4)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, EMBER_R * 2.4 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe2a0';
    ctx.beginPath();
    ctx.arc(sx, sy, EMBER_R * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEnemies() {
  for (const e of state.enemies) {
    const sx = e.x - state.cam.x, sy = e.y - state.cam.y;
    // Mörkret: mörk blobb med röd kärn
    ctx.fillStyle = 'rgba(20,8,30,0.92)';
    ctx.beginPath();
    ctx.arc(sx, sy, ENEMY_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,40,90,0.85)';
    ctx.beginPath();
    ctx.arc(sx, sy, ENEMY_R * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,180,150,0.9)';
    ctx.beginPath();
    ctx.arc(sx, sy, ENEMY_R * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer() {
  const p = state.player;
  const sx = p.x - state.cam.x, sy = p.y - state.cam.y;
  const bob = Math.sin(p.bob) * 1.5;
  // glöd runtspelaren
  const g = ctx.createRadialGradient(sx, sy + bob, 0, sx, sy + bob, PLAYER_R * 2);
  g.addColorStop(0, 'rgba(255,200,120,0.25)');
  g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy + bob, PLAYER_R * 2, 0, Math.PI * 2);
  ctx.fill();
  // kropp
  ctx.fillStyle = '#e8d9b8';
  ctx.beginPath();
  ctx.arc(sx, sy + bob, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4a2a';
  ctx.beginPath();
  ctx.arc(sx, sy + bob, PLAYER_R * 0.5, 0, Math.PI * 2);
  ctx.fill();
  // riktningspistol
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx + p.facing * (PLAYER_R - 2), sy + bob);
  ctx.lineTo(sx + p.facing * (PLAYER_R + 8), sy + bob);
  ctx.stroke();
}

function drawParticles() {
  for (const p of state.particles) {
    const a = 1 - p.life / p.max;
    const sx = p.x - state.cam.x, sy = p.y - state.cam.y;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.col;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHUD() {
  // bränslemätare (blosset)
  const bx = 20, by = 20, bw = 220, bh = 18;
  ctx.fillStyle = 'rgba(10,12,20,0.7)';
  ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(bx, by, bw, bh);
  const ratio = state.blosset.fuel / state.blosset.max;
  const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  grad.addColorStop(0, ratio < 0.3 ? '#ff5a2a' : '#ff8a3a');
  grad.addColorStop(1, '#ffd070');
  ctx.fillStyle = grad;
  ctx.fillRect(bx, by, bw * ratio, bh);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('Blosset — bränsle', bx, by - 6);

  // eldstammare insamlade
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('Eldstammare: ' + state.embersCollected + ' / ' + state.totalEmbers, bx, by + bh + 22);

  // dag/natt & natt nummer
  ctx.fillStyle = state.cycle === 'night' ? '#b98cff' : '#ffe2a0';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(state.cycle === 'night' ? 'NATT ' + state.night : 'DAG ' + (state.night + 1), bx + bw + 20, by + 12);

  // message toast
  if (state.messageT > 0) {
    const a = clamp(state.messageT / 60, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,12,20,0.8)';
    ctx.fillRect(W / 2 - 220, H - 70, 440, 40);
    ctx.fillStyle = '#ffe2a0';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, W / 2, H - 44);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  // paus-tips
  if (state.phase === 'playing') {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '10px sans-serif';
    ctx.fillText('P = paus', W - 64, H - 12);
  }
}

function drawDialogue() {
  const line = state.dialogue.lines[state.dialogue.idx];
  if (!line) return;
  const shown = line.text.slice(0, state.dialogue.shown);

  // panel
  const py = H - 150;
  ctx.fillStyle = 'rgba(8,10,18,0.92)';
  ctx.fillRect(0, py, W, 150);
  ctx.fillStyle = 'rgba(255,180,90,0.5)';
  ctx.fillRect(0, py, W, 2);

  // talare
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(line.who, 24, py + 32);

  // text
  ctx.fillStyle = '#f4f4ed';
  ctx.font = '16px sans-serif';
  wrapText(shown, 24, py + 64, W - 48, 22);

  // fortsätt-indikator
  if (state.dialogue.shown >= line.text.length) {
    const blink = Math.sin(state.time * 0.008) > 0;
    ctx.fillStyle = blink ? '#ffe2a0' : 'rgba(255,226,160,0.4)';
    ctx.font = '11px sans-serif';
    ctx.fillText('▶ Fortsätt [Space / klicka]', W - 190, py + 132);
  }
}

function wrapText(text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, yy);
}

function drawChoice() {
  ctx.fillStyle = 'rgba(4,6,12,0.8)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Valet är ditt', W / 2, 130);
  ctx.fillStyle = '#f4f4ed';
  ctx.font = '15px sans-serif';
  wrapCenter('Du har samlat alla tre eldstammare. Blosset brinner starkt — men Mörkret är inte borta.', W / 2, 175, W - 120, 22);

  const b1 = { x: W / 2 - 230, y: 300, w: 200, h: 110 };
  const b2 = { x: W / 2 + 30, y: 300, w: 200, h: 110 };
  ctx.fillStyle = 'rgba(40,30,20,0.95)';
  ctx.fillRect(b1.x, b1.y, b1.w, b1.h);
  ctx.fillRect(b2.x, b2.y, b2.w, b2.h);
  ctx.strokeStyle = '#ff8a3a';
  ctx.lineWidth = 2;
  ctx.strokeRect(b1.x, b1.y, b1.w, b1.h);
  ctx.strokeStyle = '#ffd070';
  ctx.strokeRect(b2.x, b2.y, b2.w, b2.h);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a3a';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('SLÄCK BLOSSET', b1.x + b1.w / 2, b1.y + 38);
  ctx.fillStyle = '#cbb88a';
  ctx.font = '12px sans-serif';
  wrapCenter('Mörkret lägger sig — inga fler vågor. Världen blir tyst.', b1.x + b1.w / 2, b1.y + 64, b1.w - 24, 18);

  ctx.fillStyle = '#ffd070';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('BRÄN MED HJÄRTAT', b2.x + b2.w / 2, b2.y + 38);
  ctx.fillStyle = '#cbb88a';
  ctx.font = '12px sans-serif';
  wrapCenter('Elden blir en sol. Mörkret dras tillbaka — för en generation.', b2.x + b2.w / 2, b2.y + 64, b2.w - 24, 18);

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '11px sans-serif';
  ctx.fillText('Välj A/1 för att släck · D/2 för att bränna · klicka', W / 2, 470);
  ctx.textAlign = 'left';
}

function wrapCenter(text: string, cx: number, y: number, maxW: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, yy);
      line = w;
      yy += lh;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, cx, yy);
}

function drawTitle() {
  ctx.fillStyle = '#0a0c14';
  ctx.fillRect(0, 0, W, H);
  // glöd bak
  const g = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, 380);
  g.addColorStop(0, 'rgba(255,140,50,0.25)');
  g.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText(TITLE, W / 2, 220);
  ctx.fillStyle = '#cbb88a';
  ctx.font = '20px sans-serif';
  ctx.fillText(SUBTITLE, W / 2, 260);

  ctx.fillStyle = '#f4f4ed';
  ctx.font = '14px sans-serif';
  let yy = 330;
  for (const c of CONTROLS) { ctx.fillText(c, W / 2, yy); yy += 24; }

  const blink = Math.sin(state.time * 0.006) > 0;
  ctx.fillStyle = blink ? '#ffe2a0' : 'rgba(255,226,160,0.4)';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('▶ tryck SPACE / klicka för att börja', W / 2, H - 90);
  ctx.textAlign = 'left';
}

function drawPaused() {
  ctx.fillStyle = 'rgba(4,6,12,0.7)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUS', W / 2, H / 2);
  ctx.fillStyle = '#cbb88a';
  ctx.font = '14px sans-serif';
  ctx.fillText('P för att fortsätta', W / 2, H / 2 + 40);
  ctx.textAlign = 'left';
}

function drawEnding() {
  ctx.fillStyle = state.endingId === 'ending_fuel' ? 'rgba(20,12,4,0.96)' : 'rgba(6,4,12,0.96)';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, 320);
  if (state.endingId === 'ending_fuel') {
    g.addColorStop(0, 'rgba(255,200,90,0.35)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
  } else {
    g.addColorStop(0, 'rgba(120,60,160,0.25)');
    g.addColorStop(1, 'rgba(40,20,80,0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const isFuel = state.endingId === 'ending_fuel';
  ctx.textAlign = 'center';
  ctx.fillStyle = isFuel ? '#ffd27a' : '#b98cff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(isFuel ? 'BLOSSET BLEV EN SOL' : 'BLOSSET SLOCKNADE', W / 2, 200);

  const b = beat(state.endingId)!;
  const last = b.lines[b.lines.length - 1];
  ctx.fillStyle = '#f4f4ed';
  ctx.font = '18px sans-serif';
  wrapCenter(last.text, W / 2, 270, W - 120, 28);

  const blink = Math.sin(state.time * 0.006) > 0;
  ctx.fillStyle = blink ? '#ffe2a0' : 'rgba(255,226,160,0.4)';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('R för att spela igen', W / 2, H - 70);
  ctx.textAlign = 'left';
}

// ----------------------------- Huvudloop ----------------------------------
let last = performance.now();
function loop(now: number) {
  const dt = Math.min(40, now - last);
  last = now;
  state.time = now;

  // bryt input
  const anyAction = justPressed['Space'] || justPressed['Enter'] || clickQueued;

  if (state.phase === 'title') {
    if (anyAction) { clickQueued = false; justPressed['Space'] = false; justPressed['Enter'] = false; startStory(); }
  } else if (state.phase === 'paused') {
    if (justPressed['KeyP']) state.phase = 'playing';
  } else if (state.phase === 'dialogue') {
    updateDialogue(dt);
    updateParticles(dt);
  } else if (state.phase === 'playing') {
    if (justPressed['KeyP']) { state.phase = 'paused'; }
    else updatePlaying(dt);
  } else if (state.phase === 'choice') {
    updateParticles(dt);
    if (justPressed['KeyA'] || justPressed['Digit1']) makeChoice(true);
    if (justPressed['KeyD'] || justPressed['Digit2']) makeChoice(false);
    if (clickQueued) {
      clickQueued = false;
      const mx = (state._mouse?.x ?? 0), my = (state._mouse?.y ?? 0);
      if (mx > W / 2 - 230 && mx < W / 2 - 30 && my > 300 && my < 410) makeChoice(true);
      else if (mx > W / 2 + 30 && mx < W / 2 + 230 && my > 300 && my < 410) makeChoice(false);
    }
  } else if (state.phase === 'ending') {
    updateParticles(dt);
    if (justPressed['KeyR']) { state.phase = 'title'; resetGame(); }
  }

  // raster
  ctx.save();
  if (state.phase === 'playing' || state.phase === 'dialogue' || state.phase === 'choice') {
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawTerrain();
    drawBlosset();
    drawEmbers();
    drawParticles();
    drawEnemies();
    drawPlayer();
    drawHUD();
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255,160,70,${state.flash * 0.4})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.restore();

  if (state.phase === 'dialogue') drawDialogue();
  if (state.phase === 'choice') drawChoice();
  if (state.phase === 'title') drawTitle();
  if (state.phase === 'paused') drawPaused();
  if (state.phase === 'ending') drawEnding();

  // reset justPressed & click
  justPressed['Space'] = false;
  justPressed['Enter'] = false;
  justPressed['KeyP'] = false;
  justPressed['KeyA'] = false;
  justPressed['KeyD'] = false;
  justPressed['Digit1'] = false;
  justPressed['Digit2'] = false;
  justPressed['KeyR'] = false;
  if (!clickQueued) clickQueued = false;

  requestAnimationFrame(loop);
}

// mus för choice
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  state._mouse = {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
});

// start
requestAnimationFrame(loop);

// felsökning
(window as any).__blosset = { state, STORY };
