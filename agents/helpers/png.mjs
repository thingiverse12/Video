/* PNG-hjälpare för agenternas skärmdumpar (mjukvaru-projektor). */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';

export function createCanvas(w, h) {
  return {
    png: new PNG({ width: w, height: h }),
    w, h,
    set(x, y, r, g, b) {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = (y * w + x) * 4;
      this.png.data[i] = Math.max(0, Math.min(255, r | 0));
      this.png.data[i + 1] = Math.max(0, Math.min(255, g | 0));
      this.png.data[i + 2] = Math.max(0, Math.min(255, b | 0));
      this.png.data[i + 3] = 255;
    },
    fillRect(x0, y0, x1, y1, r, g, b) {
      for (let y = Math.max(0, y0 | 0); y <= Math.min(h - 1, y1 | 0); y++)
        for (let x = Math.max(0, x0 | 0); x <= Math.min(w - 1, x1 | 0); x++)
          this.set(x, y, r, g, b);
    },
    fillPolygon(pts, r, g, b) {
      // even-odd scanline
      let minY = Infinity, maxY = -Infinity;
      for (const [, py] of pts) { minY = Math.min(minY, py); maxY = Math.max(maxY, py); }
      for (let y = Math.max(0, Math.ceil(minY)); y <= Math.min(h - 1, Math.floor(maxY)); y++) {
        const xs = [];
        for (let i = 0; i < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
          if ((ay <= y && by > y) || (by <= y && ay > y)) {
            xs.push(ax + (y - ay) / (by - ay) * (bx - ax));
          }
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          for (let x = Math.max(0, Math.ceil(xs[k])); x <= Math.min(w - 1, Math.floor(xs[k + 1])); x++)
            this.set(x, y, r, g, b);
        }
      }
    },
    fillCircle(cx, cy, rad, r, g, b) {
      const r2 = rad * rad;
      for (let y = Math.max(0, Math.ceil(cy - rad)); y <= Math.min(h - 1, Math.floor(cy + rad)); y++)
        for (let x = Math.max(0, Math.ceil(cx - rad)); x <= Math.min(w - 1, Math.floor(cx + rad)); x++) {
          const dx = x - cx, dy = y - cy;
          if (dx * dx + dy * dy <= r2) this.set(x, y, r, g, b);
        }
    },
    blendCircle(cx, cy, rad, r, g, b, a) {
      const r2 = rad * rad;
      for (let y = Math.max(0, Math.ceil(cy - rad)); y <= Math.min(h - 1, Math.floor(cy + rad)); y++)
        for (let x = Math.max(0, Math.ceil(cx - rad)); x <= Math.min(w - 1, Math.floor(cx + rad)); x++) {
          const dx = x - cx, dy = y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 <= r2) {
            const k = a * (1 - Math.sqrt(d2) / rad);
            const i = (y * w + x) * 4;
            this.png.data[i] = this.png.data[i] * (1 - k) + r * k;
            this.png.data[i + 1] = this.png.data[i + 1] * (1 - k) + g * k;
            this.png.data[i + 2] = this.png.data[i + 2] * (1 - k) + b * k;
          }
        }
    },
    blendRect(x0, y0, x1, y1, r, g, b, a) {
      for (let y = Math.max(0, y0 | 0); y <= Math.min(h - 1, y1 | 0); y++)
        for (let x = Math.max(0, x0 | 0); x <= Math.min(w - 1, x1 | 0); x++) {
          const i = (y * w + x) * 4;
          this.png.data[i] = this.png.data[i] * (1 - a) + r * a;
          this.png.data[i + 1] = this.png.data[i + 1] * (1 - a) + g * a;
          this.png.data[i + 2] = this.png.data[i + 2] * (1 - a) + b * a;
        }
    },
    get(x, y) {
      const i = (y * w + x) * 4;
      return [this.png.data[i], this.png.data[i + 1], this.png.data[i + 2]];
    },
    save(file) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, PNG.sync.write(this.png));
    }
  };
}

export function regionAvg(cv, x0, y0, x1, y1) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = Math.max(0, y0 | 0); y <= Math.min(cv.h - 1, y1 | 0); y++)
    for (let x = Math.max(0, x0 | 0); x <= Math.min(cv.w - 1, x1 | 0); x++) {
      const i = (y * cv.w + x) * 4;
      r += cv.png.data[i]; g += cv.png.data[i + 1]; b += cv.png.data[i + 2]; n++;
    }
  return n ? [r / n, g / n, b / n] : [0, 0, 0];
}
