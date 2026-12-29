// Proceduralla PBR-texturer + normalmaps (ingen externa/copyright-bilder).
// Allt genereras i webbläsaren via <canvas> och konverteras till Three.js-texturer.
import * as THREE from 'three';

function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function toTexture(
  canvas: HTMLCanvasElement,
  opts: { repeat?: [number, number]; srgb?: boolean; aniso?: number } = {}
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const [rx, ry] = opts.repeat ?? [1, 1];
  t.repeat.set(rx, ry);
  t.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = opts.aniso ?? 8;
  t.needsUpdate = true;
  return t;
}

// Konverterar en gråskale-höjdcanvas till en normalmap.
function heightToNormal(height: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
  const w = height.width;
  const h = height.height;
  const src = height.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = makeCanvas(w);
  const octx = out.getContext('2d')!;
  const img = octx.createImageData(w, h);
  const get = (x: number, y: number) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return src[(yy * w + xx) * 4] / 255; // R-kanal = höjd
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = get(x - 1, y);
      const r = get(x + 1, y);
      const u = get(x, y - 1);
      const d = get(x, y + 1);
      const dx = (l - r) * strength;
      const dy = (u - d) * strength;
      const nz = 1.0;
      const len = Math.hypot(dx, dy, nz) || 1;
      const i = (y * w + x) * 4;
      img.data[i] = ((dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz / len) * 255;
      img.data[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function addNoise(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, rnd: () => number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

export interface PBRSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap?: THREE.Texture;
}

// ---- Asfalt (väg) -------------------------------------------------------
export function makeAsphalt(size = 512, seed = 7): PBRSet {
  const rnd = rng(seed);
  const color = makeCanvas(size);
  const cctx = color.getContext('2d')!;
  const height = makeCanvas(size);
  const hctx = height.getContext('2d')!;

  cctx.fillStyle = '#23262b';
  cctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Grus/solfläckar
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 1 + rnd() * 3;
    const v = 30 + rnd() * 50;
    cctx.fillStyle = `rgba(${v},${v},${v + 4},${0.3 + rnd() * 0.4})`;
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();
    const hv = 128 + (rnd() - 0.5) * 60;
    hctx.fillStyle = `rgba(${hv},${hv},${hv},1)`;
    hctx.beginPath();
    hctx.arc(x, y, r, 0, Math.PI * 2);
    hctx.fill();
  }
  // Sprickor
  cctx.strokeStyle = 'rgba(10,10,12,0.6)';
  hctx.strokeStyle = 'rgba(40,40,40,1)';
  for (let i = 0; i < 14; i++) {
    cctx.lineWidth = 0.5 + rnd() * 1.5;
    hctx.lineWidth = 0.5 + rnd() * 1.5;
    cctx.beginPath();
    hctx.beginPath();
    let x = rnd() * size;
    let y = rnd() * size;
    cctx.moveTo(x, y);
    hctx.moveTo(x, y);
    const seg = 6 + (rnd() * 8) | 0;
    for (let s = 0; s < seg; s++) {
      x += (rnd() - 0.5) * 60;
      y += (rnd() - 0.5) * 60;
      cctx.lineTo(x, y);
      hctx.lineTo(x, y);
    }
    cctx.stroke();
    hctx.stroke();
  }
  addNoise(cctx, size, size, 18, rnd);
  addNoise(hctx, size, size, 22, rnd);

  // Våta fläckar = lägre roughness
  const rough = makeCanvas(size);
  const rrctx = rough.getContext('2d')!;
  rrctx.fillStyle = '#9a9a9a';
  rrctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 8 + rnd() * 40;
    const g = rrctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(60,60,60,0.9)');
    g.addColorStop(1, 'rgba(154,154,154,0)');
    rrctx.fillStyle = g;
    rrctx.beginPath();
    rrctx.arc(x, y, r, 0, Math.PI * 2);
    rrctx.fill();
  }

  return {
    map: toTexture(color, { repeat: [4, 4], srgb: true }),
    normalMap: toTexture(heightToNormal(height, 1.6), { repeat: [4, 4] }),
    roughnessMap: toTexture(rough, { repeat: [4, 4] }),
  };
}

// ---- Stucco / fasad (byggnader) ----------------------------------------
export function makeStucco(size = 256, seed = 11, base = '#cfc7b4'): PBRSet {
  const rnd = rng(seed);
  const color = makeCanvas(size);
  const cctx = color.getContext('2d')!;
  const height = makeCanvas(size);
  const hctx = height.getContext('2d')!;

  cctx.fillStyle = base;
  cctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Fönsterrutor (mönster)
  const cols = 5;
  const rows = 7;
  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + cw * 0.18;
      const y = r * rh + rh * 0.18;
      const w = cw * 0.64;
      const h = rh * 0.6;
      // glas
      const g = cctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#3a4a55');
      g.addColorStop(1, '#6f8593');
      cctx.fillStyle = g;
      cctx.fillRect(x, y, w, h);
      cctx.strokeStyle = 'rgba(20,20,24,0.7)';
      cctx.lineWidth = 2;
      cctx.strokeRect(x, y, w, h);
      // karmskugga i höjd
      hctx.fillStyle = '#5a5a5a';
      hctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    }
  }
  // Smuts längs botten
  const grime = cctx.createLinearGradient(0, size, 0, size * 0.7);
  grime.addColorStop(0, 'rgba(60,50,40,0.5)');
  grime.addColorStop(1, 'rgba(60,50,40,0)');
  cctx.fillStyle = grime;
  cctx.fillRect(0, size * 0.7, size, size * 0.3);

  addNoise(cctx, size, size, 14, rnd);
  addNoise(hctx, size, size, 26, rnd);

  return {
    map: toTexture(color, { repeat: [1, 2], srgb: true }),
    normalMap: toTexture(heightToNormal(height, 1.4), { repeat: [1, 2] }),
  };
}

// ---- Betong (mark/infart) ----------------------------------------------
export function makeConcrete(size = 512, seed = 23): PBRSet {
  const rnd = rng(seed);
  const color = makeCanvas(size);
  const cctx = color.getContext('2d')!;
  const height = makeCanvas(size);
  const hctx = height.getContext('2d')!;
  cctx.fillStyle = '#bdb6a6';
  cctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);
  // Plattfogar
  cctx.strokeStyle = 'rgba(90,84,72,0.55)';
  hctx.strokeStyle = 'rgba(40,40,40,1)';
  cctx.lineWidth = 3;
  hctx.lineWidth = 3;
  const step = size / 4;
  for (let i = 0; i <= 4; i++) {
    cctx.beginPath();
    cctx.moveTo(i * step, 0);
    cctx.lineTo(i * step, size);
    cctx.moveTo(0, i * step);
    cctx.lineTo(size, i * step);
    hctx.beginPath();
    hctx.moveTo(i * step, 0);
    hctx.lineTo(i * step, size);
    hctx.moveTo(0, i * step);
    hctx.lineTo(size, i * step);
    cctx.stroke();
    hctx.stroke();
  }
  addNoise(cctx, size, size, 16, rnd);
  addNoise(hctx, size, size, 24, rnd);
  return {
    map: toTexture(color, { repeat: [6, 6], srgb: true }),
    normalMap: toTexture(heightToNormal(height, 1.2), { repeat: [6, 6] }),
  };
}

// ---- Stadsgrund (vägnät + kvarter) -------------------------------------
export interface GroundOpts {
  size: number;
  half: number;
  blockSize: number;
  roadWidth: number;
  seed?: number;
}
export function makeGroundTexture(opts: GroundOpts): { map: THREE.Texture; normalMap: THREE.Texture } {
  const { size, half, blockSize, roadWidth } = opts;
  const rnd = rng(opts.seed ?? 99);
  const color = makeCanvas(size);
  const cctx = color.getContext('2d')!;
  const height = makeCanvas(size);
  const hctx = height.getContext('2d')!;
  const scale = size / (2 * half);

  const w2c = (v: number) => (v + half) * scale;

  // Bas: solblekt sand/gräs-ton
  const base = cctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, '#9fae8e');
  base.addColorStop(0.5, '#b9b39c');
  base.addColorStop(1, '#a7b09a');
  cctx.fillStyle = base;
  cctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#7d7d7d';
  hctx.fillRect(0, 0, size, size);

  const nBlocks = Math.round(half / blockSize);
  const rw = roadWidth * scale;
  const lines: number[] = [];
  for (let i = -nBlocks; i <= nBlocks; i++) lines.push(i * blockSize);

  // Asfaltvägar
  cctx.fillStyle = '#2a2d33';
  hctx.fillStyle = '#404040';
  const drawRoad = (center: number) => {
    const c = w2c(center);
    cctx.fillRect(c - rw / 2, 0, rw, size);
    cctx.fillRect(0, c - rw / 2, size, rw);
    hctx.fillRect(c - rw / 2, 0, rw, size);
    hctx.fillRect(0, c - rw / 2, size, rw);
  };
  lines.forEach(drawRoad);

  // Trottoarkanter (vita)
  cctx.strokeStyle = 'rgba(235,232,222,0.85)';
  cctx.lineWidth = Math.max(2, rw * 0.06);
  lines.forEach((center) => {
    const c = w2c(center);
    cctx.strokeRect(c - rw / 2, 0, rw, size);
    cctx.strokeRect(0, c - rw / 2, size, rw);
  });

  // Mittlinjer (gula streck)
  cctx.strokeStyle = 'rgba(232,183,61,0.9)';
  cctx.lineWidth = Math.max(2, rw * 0.05);
  cctx.setLineDash([rw * 0.5, rw * 0.5]);
  lines.forEach((center) => {
    const c = w2c(center);
    cctx.beginPath();
    cctx.moveTo(c, 0);
    cctx.lineTo(c, size);
    cctx.moveTo(0, c);
    cctx.lineTo(size, c);
    cctx.stroke();
  });
  cctx.setLineDash([]);

  // Korsningar: vita foglinjer
  cctx.strokeStyle = 'rgba(220,220,210,0.5)';
  cctx.lineWidth = Math.max(1, rw * 0.03);
  lines.forEach((cx) => {
    lines.forEach((cz) => {
      const x = w2c(cx);
      const z = w2c(cz);
      cctx.strokeRect(x - rw / 2, z - rw / 2, rw, rw);
    });
  });

  // Solfläck-brus över allt
  addNoise(cctx, size, size, 12, rnd);
  addNoise(hctx, size, size, 18, rnd);

  const nmap = heightToNormal(height, 0.8);
  return {
    map: toTexture(color, { repeat: [1, 1], srgb: true, aniso: 8 }),
    normalMap: toTexture(nmap, { repeat: [1, 1], aniso: 8 }),
  };
}

// ---- Palmblad / bark (träd) --------------------------------------------
export function makeBark(size = 128, seed = 5): PBRSet {
  const rnd = rng(seed);
  const color = makeCanvas(size);
  const cctx = color.getContext('2d')!;
  cctx.fillStyle = '#6b4f33';
  cctx.fillRect(0, 0, size, size);
  cctx.strokeStyle = 'rgba(40,28,16,0.6)';
  cctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const x = rnd() * size;
    cctx.beginPath();
    cctx.moveTo(x, 0);
    cctx.lineTo(x + (rnd() - 0.5) * 20, size);
    cctx.stroke();
  }
  const height = makeCanvas(size);
  const hctx = height.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);
  hctx.strokeStyle = 'rgba(40,40,40,1)';
  hctx.lineWidth = 3;
  for (let i = 0; i < 24; i++) {
    const x = rnd() * size;
    hctx.beginPath();
    hctx.moveTo(x, 0);
    hctx.lineTo(x + (rnd() - 0.5) * 20, size);
    hctx.stroke();
  }
  addNoise(cctx, size, size, 16, rnd);
  addNoise(hctx, size, size, 24, rnd);
  return {
    map: toTexture(color, { repeat: [1, 1], srgb: true }),
    normalMap: toTexture(heightToNormal(height, 1.5), { repeat: [1, 1] }),
  };
}
