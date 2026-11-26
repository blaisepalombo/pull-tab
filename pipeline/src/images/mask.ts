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

export interface EdgeContact {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Share (0-1) of each border strip, `band` px deep, that is foreground. A can cut off by the
 * frame covers a real stretch of the border; one that only comes close covers none of it.
 */
export function edgeContact(mask: Gray, band = 2, threshold = 128): EdgeContact {
  const { width, height, data } = mask;
  const on = (x: number, y: number) => data[y * width + x]! >= threshold;
  const share = (count: number, total: number) => (total === 0 ? 0 : count / total);
  let top = 0;
  let bottom = 0;
  let left = 0;
  let right = 0;
  for (let x = 0; x < width; x++) {
    let t = false;
    let b = false;
    for (let d = 0; d < band; d++) {
      t ||= on(x, d);
      b ||= on(x, height - 1 - d);
    }
    if (t) top++;
    if (b) bottom++;
  }
  for (let y = 0; y < height; y++) {
    let l = false;
    let r = false;
    for (let d = 0; d < band; d++) {
      l ||= on(d, y);
      r ||= on(width - 1 - d, y);
    }
    if (l) left++;
    if (r) right++;
  }
  return { top: share(top, width), bottom: share(bottom, width), left: share(left, height), right: share(right, height) };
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
