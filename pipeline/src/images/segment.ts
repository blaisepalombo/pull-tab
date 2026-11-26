/**
 * Background removal with IS-Net (DIS, `isnet-general-use.onnx`, Apache-2.0) on onnxruntime-node
 * (MIT). Pre- and post-processing follow rembg's DIS session: 1024 × 1024 RGB scaled to 0-1 by its
 * max, minus the ImageNet mean, std 1; the output is min-max normalized to a 0-255 mask.
 */
import * as ort from 'onnxruntime-node';
import type { Gray } from './mask';

export const MODEL_NAME = 'IS-Net general use (isnet-general-use.onnx, Apache-2.0)';
export const MODEL_SIZE = 1024;
const MEAN = [0.485, 0.456, 0.406] as const;

/** RGB bytes (MODEL_SIZE² × 3, interleaved) → the model's NCHW float input. */
export function toInput(rgb: Uint8Array, size = MODEL_SIZE): Float32Array {
  let max = 1e-6;
  for (const v of rgb) if (v > max) max = v;
  const plane = size * size;
  const out = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) out[c * plane + i] = rgb[i * 3 + c]! / max - MEAN[c]!;
  }
  return out;
}

/** The model's first output plane → a 0-255 mask, min-max normalized. */
export function toMask(pred: Float32Array, size = MODEL_SIZE): Gray {
  const plane = size * size;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < plane; i++) {
    const v = pred[i]!;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const range = max - min || 1;
  const data = new Uint8Array(plane);
  for (let i = 0; i < plane; i++) data[i] = Math.round(((pred[i]! - min) / range) * 255);
  return { width: size, height: size, data };
}

export async function createSegmenter(modelPath: string): Promise<(rgb: Uint8Array) => Promise<Gray>> {
  const session = await ort.InferenceSession.create(modelPath);
  const inputName = session.inputNames[0]!;
  const outputName = session.outputNames[0]!;
  return async (rgb) => {
    const input = new ort.Tensor('float32', toInput(rgb), [1, 3, MODEL_SIZE, MODEL_SIZE]);
    const result = await session.run({ [inputName]: input });
    return toMask(result[outputName]!.data as Float32Array);
  };
}
