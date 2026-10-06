import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { existsSync } from 'fs';
import { join } from 'path';
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import {
  SFACE_TEMPLATE,
  antiSpoofCropBox,
  estimateSimilarity,
  headPose,
  iou,
  l2normalize,
  type Box,
  type Landmarks,
} from './face-geometry';
import type { FrameAnalysis } from './face-rules';

const MODEL_DIR = join(process.cwd(), 'models', 'face');
const MODEL_FILES = {
  detector: 'yunet.onnx',
  recognizer: 'sface.onnx',
  antiSpoof27: 'fas_v2_s27.onnx',
  antiSpoof40: 'fas_v1se_s40.onnx',
} as const;

const DET_SIZE = 640;
const DET_MIN_SCORE = 0.8;
const DET_NMS_IOU = 0.3;
/** Katta kadr shu o'lchamgacha kichraytiriladi — tezlik uchun. */
const MAX_SIDE = 1280;
const ALIGN_SIZE = 112;
const FAS_SIZE = 80;

interface Img {
  rgb: Buffer;
  w: number;
  h: number;
}
interface Face {
  score: number;
  box: Box;
  pts: Landmarks;
}
type Sessions = Record<keyof typeof MODEL_FILES, ort.InferenceSession>;

/**
 * Yuz modellari: YuNet (topish + 5 nuqta), SFace (yuz izi) va ikki MiniFASNet
 * (rasm yoki ekran emasligi). Hammasi SERVERDA — mijoz kodini o'zgartirib
 * «tirik» javobini soxtalashtirib bo'lmasin.
 *
 * Preprocessing asl implementatsiyalar bilan solishtirib tekshirilgan
 * (OpenCV `FaceRecognizerSF` va Silent-Face `AntiSpoofPredict`): kanallar
 * tartibi va normallashtirish shu yerda, o'zgartirilsa natija siljiydi.
 */
@Injectable()
export class FaceEngineService {
  private readonly logger = new Logger(FaceEngineService.name);
  private sessions: Promise<Sessions> | null = null;

  /** Hamma model fayli joyidami. Yo'q bo'lsa yuz orqali kirish yoqilmaydi. */
  isReady(): boolean {
    return Object.values(MODEL_FILES).every((f) =>
      existsSync(join(MODEL_DIR, f)),
    );
  }

  private load(): Promise<Sessions> {
    if (!this.isReady()) {
      throw new ServiceUnavailableException(
        'Yuz modeli serverda o‘rnatilmagan. Administratorga murojaat qiling.',
      );
    }
    if (!this.sessions) {
      const opts: ort.InferenceSession.SessionOptions = {
        logSeverityLevel: 3,
      };
      const create = (f: string) =>
        ort.InferenceSession.create(join(MODEL_DIR, f), opts);
      this.sessions = Promise.all([
        create(MODEL_FILES.detector),
        create(MODEL_FILES.recognizer),
        create(MODEL_FILES.antiSpoof27),
        create(MODEL_FILES.antiSpoof40),
      ]).then(([detector, recognizer, antiSpoof27, antiSpoof40]) => ({
        detector,
        recognizer,
        antiSpoof27,
        antiSpoof40,
      }));
      this.sessions.catch((err) => {
        this.logger.error(`Yuz modellari yuklanmadi: ${String(err)}`);
        this.sessions = null;
      });
    }
    return this.sessions;
  }

  /** Bitta kadrni to'liq tahlil qiladi (eng ishonchli yuz bo'yicha). */
  async analyze(image: Buffer): Promise<FrameAnalysis> {
    const s = await this.load();
    const img = await this.decode(image);
    const faces = await this.detect(s, img);
    if (faces.length === 0) {
      return { faceCount: 0, faceSize: 0, liveness: 0, embedding: [], yaw: 0 };
    }
    const face = faces[0];
    const [liveness, embedding] = await Promise.all([
      this.liveness(s, img, face),
      this.embed(s, img, face),
    ]);
    return {
      faceCount: faces.length,
      faceSize: face.box[2],
      liveness,
      embedding,
      yaw: headPose(face.pts).yaw,
    };
  }

  private async decode(buf: Buffer): Promise<Img> {
    try {
      const { data, info } = await sharp(buf, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
        .removeAlpha()
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
      return { rgb: data, w: info.width, h: info.height };
    } catch {
      throw new BadRequestException('Rasmni o‘qib bo‘lmadi');
    }
  }

  private rawSharp(img: Img) {
    return sharp(img.rgb, {
      raw: { width: img.w, height: img.h, channels: 3 },
    });
  }

  // ── YuNet ────────────────────────────────────────────────────────────────
  private async detect(s: Sessions, img: Img): Promise<Face[]> {
    // Kattalashtirilmaydi — kichik rasm kattalashsa nuqtalar xiralashadi.
    const scale = Math.min(DET_SIZE / img.w, DET_SIZE / img.h, 1);
    const rw = Math.max(1, Math.round(img.w * scale));
    const rh = Math.max(1, Math.round(img.h * scale));
    const px =
      scale === 1
        ? img.rgb
        : await this.rawSharp(img)
            .resize(rw, rh, { fit: 'fill' })
            .raw()
            .toBuffer();

    const plane = DET_SIZE * DET_SIZE;
    const input = new Float32Array(3 * plane); // qolgan joy 0 bilan to'ladi
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) {
        const i = (y * rw + x) * 3;
        const o = y * DET_SIZE + x;
        input[o] = px[i + 2]; // BGR
        input[plane + o] = px[i + 1];
        input[2 * plane + o] = px[i];
      }
    }
    const out = await s.detector.run({
      input: new ort.Tensor('float32', input, [1, 3, DET_SIZE, DET_SIZE]),
    });

    const faces: Face[] = [];
    for (const stride of [8, 16, 32]) {
      const cols = DET_SIZE / stride;
      const rows = DET_SIZE / stride;
      const cls = out[`cls_${stride}`].data as Float32Array;
      const obj = out[`obj_${stride}`].data as Float32Array;
      const bbox = out[`bbox_${stride}`].data as Float32Array;
      const kps = out[`kps_${stride}`].data as Float32Array;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const score = Math.sqrt(clamp01(cls[i]) * clamp01(obj[i]));
          if (score < DET_MIN_SCORE) continue;
          const cx = (c + bbox[i * 4]) * stride;
          const cy = (r + bbox[i * 4 + 1]) * stride;
          const w = Math.exp(bbox[i * 4 + 2]) * stride;
          const h = Math.exp(bbox[i * 4 + 3]) * stride;
          const pts = [] as unknown as Landmarks;
          for (let n = 0; n < 5; n++) {
            pts.push([
              ((kps[i * 10 + 2 * n] + c) * stride) / scale,
              ((kps[i * 10 + 2 * n + 1] + r) * stride) / scale,
            ]);
          }
          faces.push({
            score,
            box: [
              (cx - w / 2) / scale,
              (cy - h / 2) / scale,
              w / scale,
              h / scale,
            ],
            pts,
          });
        }
      }
    }
    faces.sort((a, b) => b.score - a.score);
    const kept: Face[] = [];
    for (const f of faces) {
      if (kept.every((k) => iou(k.box, f.box) < DET_NMS_IOU)) kept.push(f);
    }
    return kept;
  }

  // ── MiniFASNet ──────────────────────────────────────────────────────────
  private async antiSpoofInput(img: Img, box: Box, scale: number) {
    const [l, t, r, b] = antiSpoofCropBox(img.w, img.h, box, scale);
    const px = await this.rawSharp(img)
      .extract({ left: l, top: t, width: r - l + 1, height: b - t + 1 })
      .resize(FAS_SIZE, FAS_SIZE, { fit: 'fill' })
      .raw()
      .toBuffer();
    const plane = FAS_SIZE * FAS_SIZE;
    const a = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) {
      a[i] = px[i * 3 + 2]; // BGR, 0–255 — Silent-Face shunday o'rgatilgan
      a[plane + i] = px[i * 3 + 1];
      a[2 * plane + i] = px[i * 3];
    }
    return new ort.Tensor('float32', a, [1, 3, FAS_SIZE, FAS_SIZE]);
  }

  /** Ikki model o'rtachasi, 1-sinf («tirik») ehtimoli. */
  private async liveness(s: Sessions, img: Img, face: Face): Promise<number> {
    const [i27, i40] = await Promise.all([
      this.antiSpoofInput(img, face.box, 2.7),
      this.antiSpoofInput(img, face.box, 4.0),
    ]);
    const [p27, p40] = await Promise.all([
      s.antiSpoof27.run({ input: i27 }),
      s.antiSpoof40.run({ input: i40 }),
    ]);
    const live27 = (p27.prob.data as Float32Array)[1];
    const live40 = (p40.prob.data as Float32Array)[1];
    return (live27 + live40) / 2;
  }

  // ── SFace ───────────────────────────────────────────────────────────────
  private async embed(s: Sessions, img: Img, face: Face): Promise<number[]> {
    const { a, b, tx, ty } = estimateSimilarity(face.pts, SFACE_TEMPLATE);
    const det = a * a + b * b;
    const plane = ALIGN_SIZE * ALIGN_SIZE;
    const out = new Float32Array(3 * plane);
    const at = (x: number, y: number, ch: number) =>
      x < 0 || y < 0 || x >= img.w || y >= img.h
        ? 0
        : img.rgb[(y * img.w + x) * 3 + ch];
    for (let v = 0; v < ALIGN_SIZE; v++) {
      for (let u = 0; u < ALIGN_SIZE; u++) {
        // Chiqish pikselidan manbaga teskari o'zgartirish + bilinear.
        const X = u - tx;
        const Y = v - ty;
        const x = (a * X + b * Y) / det;
        const y = (-b * X + a * Y) / det;
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const fx = x - x0;
        const fy = y - y0;
        for (let ch = 0; ch < 3; ch++) {
          out[ch * plane + v * ALIGN_SIZE + u] = // RGB, 0–255
            at(x0, y0, ch) * (1 - fx) * (1 - fy) +
            at(x0 + 1, y0, ch) * fx * (1 - fy) +
            at(x0, y0 + 1, ch) * (1 - fx) * fy +
            at(x0 + 1, y0 + 1, ch) * fx * fy;
        }
      }
    }
    const res = await s.recognizer.run({
      data: new ort.Tensor('float32', out, [1, 3, ALIGN_SIZE, ALIGN_SIZE]),
    });
    return l2normalize(res.fc1.data as Float32Array);
  }
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
