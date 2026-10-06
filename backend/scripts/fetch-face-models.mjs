// Yuz orqali kirish uchun SFace modelini yuklab oladi (38 MB — repoga
// qo'yilmaydi). Boshqa modellar kichik va `models/face/` da turadi.
// Fayl allaqachon bo'lsa va xeshi mos bo'lsa hech narsa qilinmaydi.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODELS = [
  {
    file: 'sface.onnx',
    url: 'https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx',
    sha256: '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79',
  },
];

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

for (const m of MODELS) {
  const target = join(root, 'models', 'face', m.file);
  if (existsSync(target) && sha(readFileSync(target)) === m.sha256) {
    console.log(`✓ ${m.file} mavjud`);
    continue;
  }
  console.log(`↓ ${m.file} yuklanmoqda…`);
  const res = await fetch(m.url);
  if (!res.ok) throw new Error(`${m.file}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha(buf);
  if (got !== m.sha256) {
    throw new Error(`${m.file}: xesh mos emas (${got}) — fayl almashtirilgan bo'lishi mumkin`);
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, buf);
  console.log(`✓ ${m.file} saqlandi`);
}
