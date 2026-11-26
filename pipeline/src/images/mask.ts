/**
 * Pure pixel math on single-channel images (row-major Uint8Array, 0-255).
 * Used by the quality gate (D-10) on the background-removal mask and a grayscale copy.
 */

export interface Gray {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Component {
  area: number;
  box: Box;
}

/** Foreground components of a mask (alpha ≥ threshold), 4-connected, largest first. */
export function components(mask: Gray, threshold = 128): Component[] {
  const { width, height, data } = mask;
  const seen = new Uint8Array(width * height);
  const out: Component[] = [];
  const stack: number[] = [];
  for (let start = 0; start < data.length; start++) {
    if (seen[start] || data[start]! < threshold) continue;
    let area = 0;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      area++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const neighbors = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1];
      for (const n of neighbors) {
        if (n >= 0 && !seen[n] && data[n]! >= threshold) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    out.push({ area, box: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } });
  }
  return out.sort((a, b) => b.area - a.area);
}

/**
 * Sharpness: variance of the 4-neighbor Laplacian, over pixels inside `region` (or the whole
 * image). Blurry photos have few strong edges, so a low variance.
 */
export function laplacianVariance(gray: Gray, region?: Box): number {
  const { width, height, data } = gray;
  const x0 = Math.max(1, region?.x ?? 1);
  const y0 = Math.max(1, region?.y ?? 1);
  const x1 = Math.min(width - 2, region ? region.x + region.w - 1 : width - 2);
  const y1 = Math.min(height - 2, region ? region.y + region.h - 1 : height - 2);
  let n = 0;
  let sum = 0;
  let sumSq = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * width + x;
      const v = 4 * data[i]! - data[i - 1]! - data[i + 1]! - data[i - width]! - data[i + width]!;
      n++;
      sum += v;
      sumSq += v * v;
    }
  }
  if (n === 0) return 0;
  const mean = sum / n;
  return sumSq / n - mean * mean;
}
