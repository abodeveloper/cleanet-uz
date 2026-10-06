/**
 * Yuz orqali kirishning SOF matematikasi — modelsiz test qilinadi.
 *
 * Model chaqiruvlari `face-engine.service.ts` da, bu yerda faqat: kesish
 * qutisi, tekislash o'zgartirishi, bosh holati va o'xshashlik.
 */

export type Point = [number, number];
/** `[x, y, w, h]` — rasm pikselida. */
export type Box = [number, number, number, number];

/**
 * YuNet 5 nuqtasi: o'ng ko'z, chap ko'z, burun, og'izning o'ng va chap
 * burchagi (odamning o'zi nuqtai nazaridan). Rasmda o'ng ko'z CHAPDA turadi.
 */
export type Landmarks = [Point, Point, Point, Point, Point];

/** SFace kutadigan 112×112 shablon (ArcFace bilan bir xil). */
export const SFACE_TEMPLATE: Landmarks = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

/**
 * Silent-Face `CropImage._get_new_box` ning aynan nusxasi. Model shu kesish
 * bilan o'rgatilgan — boshqacha kesilsa tiriklik bahosi siljiydi.
 * Natija: `[chap, tepa, o'ng, past]` (o'ng/past ham kiradi).
 */
export function antiSpoofCropBox(
  srcW: number,
  srcH: number,
  [x, y, boxW, boxH]: Box,
  requestedScale: number,
): [number, number, number, number] {
  const scale = Math.min((srcH - 1) / boxH, (srcW - 1) / boxW, requestedScale);
  const newW = boxW * scale;
  const newH = boxH * scale;
  const cx = boxW / 2 + x;
  const cy = boxH / 2 + y;
  let left = cx - newW / 2;
  let top = cy - newH / 2;
  let right = cx + newW / 2;
  let bottom = cy + newH / 2;
  if (left < 0) {
    right -= left;
    left = 0;
  }
  if (top < 0) {
    bottom -= top;
    top = 0;
  }
  if (right > srcW - 1) {
    left -= right - srcW + 1;
    right = srcW - 1;
  }
  if (bottom > srcH - 1) {
    top -= bottom - srcH + 1;
    bottom = srcH - 1;
  }
  return [
    Math.trunc(left),
    Math.trunc(top),
    Math.trunc(right),
    Math.trunc(bottom),
  ];
}

/** `src` → `dst` o'xshashlik o'zgartirishi (aylanish + masshtab + siljish). */
export interface Similarity {
  a: number;
  b: number;
  tx: number;
  ty: number;
}

/** Eng kichik kvadratlar bo'yicha o'xshashlik o'zgartirishi (Umeyama, aksiz). */
export function estimateSimilarity(
  src: readonly Point[],
  dst: readonly Point[],
): Similarity {
  const n = src.length;
  let sx = 0;
  let sy = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    sx += src[i][0];
    sy += src[i][1];
    dx += dst[i][0];
    dy += dst[i][1];
  }
  sx /= n;
  sy /= n;
  dx /= n;
  dy /= n;
  let num1 = 0;
  let num2 = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const x = src[i][0] - sx;
    const y = src[i][1] - sy;
    const u = dst[i][0] - dx;
    const v = dst[i][1] - dy;
    num1 += x * u + y * v;
    num2 += x * v - y * u;
    den += x * x + y * y;
  }
  const a = num1 / den;
  const b = num2 / den;
  return { a, b, tx: dx - (a * sx - b * sy), ty: dy - (b * sx + a * sy) };
}

export function applySimilarity(t: Similarity, [x, y]: Point): Point {
  return [t.a * x - t.b * y + t.tx, t.b * x + t.a * y + t.ty];
}

/**
 * Bosh holati 5 nuqtadan.
 * - `yaw` — burunning ko'zlar o'rtasidan siljishi, ko'zlar orasiga
 *   bo'lingan. 0 = to'g'ri; RASMDA o'ngga burilsa musbat.
 * - `pitch` — burun ko'z va og'iz orasida qayerda; ~0.55 = to'g'ri.
 */
export function headPose(pts: Landmarks): { yaw: number; pitch: number } {
  const [rightEye, leftEye, nose, rightMouth, leftMouth] = pts;
  const eyeMidX = (rightEye[0] + leftEye[0]) / 2;
  const eyeMidY = (rightEye[1] + leftEye[1]) / 2;
  const mouthMidY = (rightMouth[1] + leftMouth[1]) / 2;
  const eyeDist = Math.hypot(
    leftEye[0] - rightEye[0],
    leftEye[1] - rightEye[1],
  );
  return {
    yaw: eyeDist > 0 ? (nose[0] - eyeMidX) / eyeDist : 0,
    pitch: (nose[1] - eyeMidY) / (mouthMidY - eyeMidY || 1),
  };
}

export function l2normalize(v: ArrayLike<number>): number[] {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i] * v[i];
  const norm = Math.sqrt(sum) || 1;
  return Array.from(v, (x) => x / norm);
}

/** Ikkala vektor ham normallashtirilgan bo'lishi kerak. */
export function cosine(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) return -1;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function iou(a: Box, b: Box): number {
  const x1 = Math.max(a[0], b[0]);
  const y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]);
  const y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a[2] * a[3] + b[2] * b[3] - inter;
  return union > 0 ? inter / union : 0;
}
