# Yuz orqali kirish modellari

| Fayl | Manba | Litsenziya |
|---|---|---|
| `yunet.onnx` | OpenCV Zoo — `face_detection_yunet_2023mar.onnx` | MIT |
| `sface.onnx` | OpenCV Zoo — `face_recognition_sface_2021dec.onnx` (repoda yo'q, `npm run face:models`) | Apache 2.0 |
| `fas_v2_s27.onnx` | Minivision Silent-Face-Anti-Spoofing — `2.7_80x80_MiniFASNetV2.pth` dan ONNX'ga o'girilgan | Apache 2.0 |
| `fas_v1se_s40.onnx` | Minivision Silent-Face-Anti-Spoofing — `4_0_0_80x80_MiniFASNetV1SE.pth` dan ONNX'ga o'girilgan | Apache 2.0 |

- https://github.com/opencv/opencv_zoo
- https://github.com/minivision-ai/Silent-Face-Anti-Spoofing

MiniFASNet o'girishida chiqishga `softmax(dim=1)` qo'shilgan, boshqa o'zgarish yo'q.
Kirish: BGR, 0–255 (bo'linmagan), 80×80, kesish Silent-Face `CropImage` bilan bir xil.

InsightFace modellari ATAYLAB ishlatilmagan — ularning og'irliklari faqat
notijorat foydalanish uchun.
