// Detecção de rostos 100% no navegador (MediaPipe Face Detector, servido pelo próprio site).
// Nenhuma imagem é enviada a serviços externos. Usada apenas para posicionar gorros e proteger rostos.
let detectorPromise = null;

async function getDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const vision = await import("./vendor/mediapipe/vision_bundle.mjs");
      const files = await vision.FilesetResolver.forVisionTasks("/memorias/vendor/mediapipe");
      return vision.FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/memorias/vendor/mediapipe/blaze_face_short_range.tflite", delegate: "CPU" },
        runningMode: "IMAGE",
        minDetectionConfidence: 0.45,
      });
    })();
    detectorPromise.catch(() => { detectorPromise = null; });
  }
  return detectorPromise;
}

function iou(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a.w * a.h + b.w * b.h - inter);
}

/** Retorna rostos em coordenadas da imagem: {x,y,w,h,score,keypoints:[{x,y}]} */
export async function detectFaces(image, { timeoutMs = 25000 } = {}) {
  const detector = await Promise.race([
    getDetector(),
    new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs)),
  ]);
  const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
  // Imagem inteira + recortes sobrepostos: melhora a detecção de rostos pequenos em fotos de grupo.
  const tiles = [{ x: 0, y: 0, w: iw, h: ih }];
  for (const [cols, rows] of [[2, 2], [3, 2]]) {
    const tw = iw / cols * 1.3, th = ih / rows * 1.3;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const x = Math.max(0, Math.min(iw - tw, (iw / cols) * c - (tw - iw / cols) / 2));
      const y = Math.max(0, Math.min(ih - th, (ih / rows) * r - (th - ih / rows) / 2));
      tiles.push({ x, y, w: Math.min(tw, iw), h: Math.min(th, ih) });
    }
  }
  const canvas = document.createElement("canvas");
  const all = [];
  for (const t of tiles) {
    const scale = Math.min(1, 1024 / Math.max(t.w, t.h));
    canvas.width = Math.round(t.w * scale); canvas.height = Math.round(t.h * scale);
    const g = canvas.getContext("2d");
    g.drawImage(image, t.x, t.y, t.w, t.h, 0, 0, canvas.width, canvas.height);
    let res;
    try { res = detector.detect(canvas); } catch { continue; }
    for (const d of res.detections || []) {
      const b = d.boundingBox;
      all.push({
        x: t.x + b.originX / scale, y: t.y + b.originY / scale, w: b.width / scale, h: b.height / scale,
        score: d.categories?.[0]?.score ?? 0.5,
        keypoints: (d.keypoints || []).map((k) => ({ x: t.x + k.x * t.w, y: t.y + k.y * t.h })),
      });
    }
  }
  all.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const f of all) if (!kept.some((k) => iou(k, f) > 0.25 || (Math.abs(k.x + k.w / 2 - f.x - f.w / 2) < k.w / 2 && Math.abs(k.y + k.h / 2 - f.y - f.h / 2) < k.h / 2))) kept.push(f);
  return kept.filter((f) => f.w > 12 && f.h > 12).sort((a, b) => a.x - b.x);
}

export function preloadDetector() { return getDetector().catch(() => null); }
