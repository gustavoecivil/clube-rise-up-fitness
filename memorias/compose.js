// Composição do Estúdio Natalino — somente camadas (Canvas 2D).
// A fotografia original é desenhada sem nenhum filtro. Neve, luzes e decoração são desenhadas
// com um recorte (clip) que EXCLUI as áreas dos rostos: é fisicamente impossível alterar esses pixels.
// Os gorros ficam acima da testa (sobre o cabelo), e o convidado pode ajustá-los.

export const FRAME = { w: 1080, h: 1350, win: { x: 67, y: 253, w: 946, h: 643 } };
export const EFFECTS = ["classica", "papai-noel", "neve", "luzes", "decoracao"];

/* ---------- utilidades ---------- */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const lerp = (a, b, t) => a + (b - a) * t;

export function loadImage(src) {
  return new Promise((resolve, reject) => { const i = new Image(); i.decoding = "async"; i.onload = () => resolve(i); i.onerror = reject; i.src = src; });
}
let framePromise = null;
export function loadFrame() {
  if (!framePromise) framePromise = loadImage("/memorias/assets/moldura-oficial.webp").catch(() => loadImage("/memorias/assets/moldura-oficial.png"));
  return framePromise;
}

/* ---------- enquadramento da foto na janela da moldura ---------- */
export function computeView(iw, ih, zoom = 1, center = null) {
  const { w: W, h: H } = FRAME.win;
  const scale = Math.max(W / iw, H / ih) * Math.max(1, zoom);
  const vw = W / scale, vh = H / scale;
  let cx = center ? center.x : iw / 2, cy = center ? center.y : ih / 2;
  cx = Math.min(Math.max(cx, vw / 2), iw - vw / 2);
  cy = Math.min(Math.max(cy, vh / 2), ih - vh / 2);
  return { scale, cx, cy, sx: cx - vw / 2, sy: cy - vh / 2, vw, vh };
}
export function toCanvas(view, x, y) {
  return { x: FRAME.win.x + (x - view.sx) * view.scale, y: FRAME.win.y + (y - view.sy) * view.scale };
}
export function toImage(view, x, y) {
  return { x: view.sx + (x - FRAME.win.x) / view.scale, y: view.sy + (y - FRAME.win.y) / view.scale };
}

/** Centro sugerido: mantém os rostos (e espaço para os gorros) dentro da janela. */
export function faceAwareCenter(iw, ih, faces) {
  if (!faces?.length) return { x: iw / 2, y: ih / 2 };
  const minX = Math.min(...faces.map((f) => f.x)), maxX = Math.max(...faces.map((f) => f.x + f.w));
  const minY = Math.min(...faces.map((f) => f.y - f.h * 0.9)), maxY = Math.max(...faces.map((f) => f.y + f.h));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/* ---------- áreas protegidas (rostos) em coordenadas da moldura ---------- */
export function faceZones(faces, view) {
  return faces.map((f) => {
    const a = toCanvas(view, f.x - f.w * 0.22, f.y - f.h * 0.45);
    const b = toCanvas(view, f.x + f.w * 1.22, f.y + f.h * 1.2);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  });
}
/** Núcleo do rosto (olhos, nariz e boca) — usado nos testes de preservação. */
export function faceCores(faces, view) {
  return faces.map((f) => {
    const a = toCanvas(view, f.x + f.w * 0.08, f.y + f.h * 0.18);
    const b = toCanvas(view, f.x + f.w * 0.92, f.y + f.h * 0.98);
    return { x: Math.round(a.x), y: Math.round(a.y), w: Math.round(b.x - a.x), h: Math.round(b.y - a.y) };
  });
}
/** Sem detecção disponível: protege o centro da imagem, onde normalmente estão as pessoas. */
export function fallbackZones() {
  const { x, y, w, h } = FRAME.win;
  return [{ x: x + w * 0.16, y: y + h * 0.1, w: w * 0.68, h: h * 0.9 }];
}
function clipOutside(ctx, zones) {
  const { x, y, w, h } = FRAME.win;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  for (const z of zones) { ctx.moveTo(z.x, z.y); ctx.lineTo(z.x, z.y + z.h); ctx.lineTo(z.x + z.w, z.y + z.h); ctx.lineTo(z.x + z.w, z.y); ctx.closePath(); }
  ctx.clip("evenodd");
}
const hits = (zones, cx, cy, r) => zones.some((z) => cx + r > z.x && cx - r < z.x + z.w && cy + r > z.y && cy - r < z.y + z.h);

/* ---------- render principal ---------- */
export function render(ctx, { image, frame, view, effect = "classica", hats = [], zones = [], selectedHat = -1, seed = 2026 }) {
  const { w: FW, h: FH, win } = FRAME;
  ctx.save();
  ctx.clearRect(0, 0, FW, FH);
  ctx.fillStyle = "#f6ecdc"; ctx.fillRect(0, 0, FW, FH);
  // 1) fotografia original, sem filtros
  ctx.save();
  ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip();
  ctx.imageSmoothingQuality = "high";
  if (image) ctx.drawImage(image, view.sx, view.sy, view.vw, view.vh, win.x, win.y, win.w, win.h);
  ctx.restore();
  // 2) efeitos em camadas, nunca sobre os rostos
  if (effect === "papai-noel") {
    ctx.save(); ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip();
    hats.forEach((hat, i) => drawHat(ctx, hat, view, i === selectedHat));
    ctx.restore();
  } else if (effect !== "classica") {
    ctx.save(); clipOutside(ctx, zones);
    const r = rng(seed + EFFECTS.indexOf(effect) * 977);
    if (effect === "neve") drawSnow(ctx, r, zones);
    if (effect === "luzes") drawLights(ctx, r, zones);
    if (effect === "decoracao") drawDecoration(ctx, r, zones);
    ctx.restore();
  }
  // 3) moldura oficial por cima de tudo
  if (frame) ctx.drawImage(frame, 0, 0, FW, FH);
  ctx.restore();
}

/* ================= GORRO DE PAPAI NOEL ================= */
// Sprite desenhado uma vez (alta resolução) e reaproveitado. Unidade: largura da aba = 1.
const HAT_S = 520, HAT_BOX = { x0: -0.62, x1: 0.84, y0: -1.08, y1: 0.22 };
let hatSprite = null;
export function hatSpriteCanvas() {
  if (hatSprite) return hatSprite;
  const c = document.createElement("canvas");
  c.width = Math.round((HAT_BOX.x1 - HAT_BOX.x0) * HAT_S); c.height = Math.round((HAT_BOX.y1 - HAT_BOX.y0) * HAT_S);
  const g = c.getContext("2d");
  g.translate(-HAT_BOX.x0 * HAT_S, -HAT_BOX.y0 * HAT_S); g.scale(HAT_S, HAT_S);
  const r = rng(77);
  // corpo de veludo vermelho
  const body = new Path2D();
  body.moveTo(-0.44, -0.04);
  body.bezierCurveTo(-0.3, -0.36, -0.1, -0.7, 0.08, -0.86);
  body.bezierCurveTo(0.24, -0.99, 0.5, -0.92, 0.62, -0.64);
  body.bezierCurveTo(0.56, -0.6, 0.48, -0.62, 0.41, -0.66);
  body.bezierCurveTo(0.3, -0.5, 0.33, -0.26, 0.44, -0.04);
  body.closePath();
  let gr = g.createLinearGradient(-0.45, 0, 0.47, 0);
  gr.addColorStop(0, "#6a0a10"); gr.addColorStop(0.28, "#b5161f"); gr.addColorStop(0.5, "#d8282f"); gr.addColorStop(0.78, "#a3121b"); gr.addColorStop(1, "#5c080d");
  g.fillStyle = gr; g.fill(body);
  g.save(); g.clip(body);
  gr = g.createRadialGradient(-0.05, -0.55, 0.02, -0.05, -0.55, 0.45);
  gr.addColorStop(0, "rgba(255,120,110,.35)"); gr.addColorStop(1, "rgba(255,120,110,0)");
  g.fillStyle = gr; g.fillRect(-0.6, -1.1, 1.4, 1.2);
  gr = g.createLinearGradient(0, -0.3, 0, 0);
  gr.addColorStop(0, "rgba(40,0,0,0)"); gr.addColorStop(1, "rgba(40,0,0,.35)");
  g.fillStyle = gr; g.fillRect(-0.6, -0.3, 1.4, 0.35);
  // dobras do tecido
  g.lineCap = "round";
  for (const [x0, y0, x1, y1, cx, cy, a] of [[-0.18, -0.08, 0.2, -0.82, -0.12, -0.5, 0.22], [0.12, -0.06, 0.42, -0.72, 0.18, -0.4, 0.18], [-0.32, -0.1, -0.05, -0.7, -0.3, -0.4, 0.14]]) {
    g.strokeStyle = `rgba(60,0,5,${a})`; g.lineWidth = 0.035;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
    g.strokeStyle = `rgba(255,140,130,${a * 0.6})`; g.lineWidth = 0.012;
    g.beginPath(); g.moveTo(x0 + 0.03, y0); g.quadraticCurveTo(cx + 0.03, cy, x1 + 0.02, y1 + 0.02); g.stroke();
  }
  // textura de veludo
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(0,0,0,.06)" : "rgba(255,200,200,.05)";
    g.fillRect(-0.5 + r() * 1.2, -1 + r() * 1.05, 0.006, 0.006);
  }
  g.restore();
  // pelúcia branca (pompom e aba)
  const fluff = (cx, cy, rx, ry, n, size) => {
    gr = g.createRadialGradient(cx - rx * 0.3, cy - ry * 0.35, 0, cx, cy, Math.max(rx, ry) * 1.1);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.7, "#f1ece4"); gr.addColorStop(1, "#cfc6b8");
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const px = cx + Math.cos(a) * rx * d * 1.02, py = cy + Math.sin(a) * ry * d * 1.02;
      const s = size * (0.6 + r() * 0.8);
      const shade = py > cy + ry * 0.3 ? 205 + r() * 25 : 232 + r() * 23;
      const fg = g.createRadialGradient(px, py, 0, px, py, s);
      fg.addColorStop(0, `rgba(${shade},${shade - 3},${shade - 8},.95)`); fg.addColorStop(1, `rgba(${shade},${shade - 3},${shade - 8},0)`);
      g.fillStyle = fg; g.beginPath(); g.arc(px, py, s, 0, Math.PI * 2); g.fill();
    }
  };
  fluff(0.63, -0.63, 0.115, 0.115, 160, 0.032);
  // aba: faixa arredondada
  const brim = new Path2D();
  brim.moveTo(-0.52, 0.0);
  brim.bezierCurveTo(-0.53, -0.17, -0.2, -0.17, 0, -0.15);
  brim.bezierCurveTo(0.2, -0.17, 0.53, -0.17, 0.52, 0.0);
  brim.bezierCurveTo(0.53, 0.15, 0.2, 0.15, 0, 0.13);
  brim.bezierCurveTo(-0.2, 0.15, -0.53, 0.15, -0.52, 0.0);
  gr = g.createLinearGradient(0, -0.16, 0, 0.15);
  gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.55, "#f3eee6"); gr.addColorStop(1, "#cbc2b3");
  g.fillStyle = gr; g.fill(brim);
  g.save(); g.clip(brim);
  for (let i = 0; i < 340; i++) {
    const px = -0.54 + r() * 1.08, py = -0.16 + r() * 0.3, s = 0.03 + r() * 0.035;
    const shade = py > 0.05 ? 214 + r() * 22 : 238 + r() * 17;
    const fg = g.createRadialGradient(px, py, 0, px, py, s);
    fg.addColorStop(0, `rgba(${shade},${shade - 2},${shade - 7},.9)`); fg.addColorStop(1, `rgba(${shade},${shade - 2},${shade - 7},0)`);
    g.fillStyle = fg; g.beginPath(); g.arc(px, py, s, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  // borda felpuda irregular
  for (let i = 0; i < 70; i++) {
    const t = r(), top = r() < 0.5;
    const px = lerp(-0.5, 0.5, t), py = (top ? -0.15 : 0.13) + (r() - 0.5) * 0.02, s = 0.026 + r() * 0.02;
    const shade = top ? 245 : 210;
    const fg = g.createRadialGradient(px, py, 0, px, py, s);
    fg.addColorStop(0, `rgba(${shade},${shade},${shade - 6},.9)`); fg.addColorStop(1, `rgba(${shade},${shade},${shade - 6},0)`);
    g.fillStyle = fg; g.beginPath(); g.arc(px, py, s, 0, Math.PI * 2); g.fill();
  }
  hatSprite = c;
  return c;
}

/** Gorro sugerido a partir do rosto detectado (coordenadas da imagem). */
export function hatFromFace(f) {
  const kp = f.keypoints || [];
  let angle = 0, ex = f.x + f.w / 2, ey = f.y + f.h * 0.38;
  if (kp.length >= 2) {
    let [a, b] = [kp[0], kp[1]];
    if (a.x > b.x) [a, b] = [b, a];
    angle = Math.atan2(b.y - a.y, b.x - a.x);
    ex = (a.x + b.x) / 2; ey = (a.y + b.y) / 2;
  }
  const up = { x: Math.sin(angle), y: -Math.cos(angle) };
  // aba apoiada na linha do cabelo (topo da caixa do rosto), sem cobrir olhos, nariz ou boca
  const width = f.w * 1.25;
  const lift = f.h * 0.4 + width * 0.13;
  return { x: ex + up.x * lift, y: ey + up.y * lift, width, angle, flip: false };
}

export function hatBounds(hat) {
  // círculo aproximado para seleção por toque
  return { cx: hat.x + Math.sin(hat.angle) * hat.width * 0.35, cy: hat.y - Math.cos(hat.angle) * hat.width * 0.35, r: hat.width * 0.6 };
}

export function drawHat(ctx, hat, view, selected = false) {
  const sprite = hatSpriteCanvas();
  const p = toCanvas(view, hat.x, hat.y);
  const s = (hat.width * view.scale) / HAT_S;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(hat.angle);
  ctx.scale(hat.flip ? -s : s, s);
  ctx.drawImage(sprite, HAT_BOX.x0 * HAT_S, HAT_BOX.y0 * HAT_S);
  ctx.restore();
  if (selected) {
    const b = hatBounds(hat); const c = toCanvas(view, b.cx, b.cy);
    ctx.save(); ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,250,242,.95)";
    ctx.beginPath(); ctx.arc(c.x, c.y, b.r * view.scale, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}

/* ================= NEVE ================= */
function flake(ctx, x, y, rad, alpha, blur) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, `rgba(255,255,255,${alpha})`);
  g.addColorStop(blur ? 0.35 : 0.6, `rgba(255,255,255,${alpha * (blur ? 0.55 : 0.85)})`);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
}
function crystal(ctx, x, y, rad, rot, alpha) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineCap = "round"; ctx.lineWidth = Math.max(1.2, rad * 0.09);
  ctx.shadowColor = "rgba(255,255,255,.8)"; ctx.shadowBlur = rad * 0.4;
  for (let k = 0; k < 6; k++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -rad);
    ctx.moveTo(0, -rad * 0.55); ctx.lineTo(-rad * 0.22, -rad * 0.75); ctx.moveTo(0, -rad * 0.55); ctx.lineTo(rad * 0.22, -rad * 0.75);
    ctx.stroke();
  }
  ctx.restore();
}
export function drawSnow(ctx, r, zones) {
  const { x, y, w, h } = FRAME.win;
  // brilho frio muito leve nas bordas superiores (atmosfera de inverno)
  const haze = ctx.createLinearGradient(0, y, 0, y + h * 0.35);
  haze.addColorStop(0, "rgba(235,242,255,.22)"); haze.addColorStop(1, "rgba(235,242,255,0)");
  ctx.fillStyle = haze; ctx.fillRect(x, y, w, h * 0.35);
  const place = (n, rMin, rMax, alpha, blur, edgeBias) => {
    let placed = 0, tries = 0;
    while (placed < n && tries++ < n * 12) {
      let px = r(), py = r();
      if (edgeBias) { px = r() < 0.5 ? px * 0.22 : 1 - px * 0.22; }
      const cx = x + px * w, cy = y + py * h, rad = lerp(rMin, rMax, r());
      if (hits(zones, cx, cy, rad)) continue;
      flake(ctx, cx, cy, rad, alpha * (0.7 + r() * 0.3), blur); placed++;
    }
  };
  place(170, 1.2, 2.6, 0.75, false, false);   // plano distante
  place(70, 3, 5.5, 0.85, false, false);      // plano intermediário
  place(16, 9, 20, 0.5, true, true);          // plano próximo, desfocado, nas laterais
  for (let i = 0, tries = 0; i < 7 && tries < 80; tries++) {
    const cx = x + (r() < 0.5 ? r() * 0.2 : 0.8 + r() * 0.2) * w, cy = y + r() * h, rad = lerp(12, 22, r());
    if (hits(zones, cx, cy, rad)) continue;
    crystal(ctx, cx, cy, rad, r() * Math.PI, 0.85); i++;
  }
  // neve acumulada suave na base
  const base = ctx.createLinearGradient(0, y + h - 46, 0, y + h);
  base.addColorStop(0, "rgba(255,255,255,0)"); base.addColorStop(1, "rgba(255,255,255,.55)");
  ctx.fillStyle = base; ctx.fillRect(x, y + h - 46, w, 46);
}

/* ================= LUZES E BRILHOS ================= */
function glow(ctx, x, y, rad, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, `rgba(${color},${alpha})`); g.addColorStop(0.35, `rgba(${color},${alpha * 0.45})`); g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
}
function sparkle(ctx, x, y, rad, alpha) {
  ctx.save(); ctx.translate(x, y);
  glow(ctx, 0, 0, rad * 1.3, "255,214,140", alpha * 0.55);
  ctx.fillStyle = `rgba(255,246,220,${alpha})`;
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    ctx.lineTo(Math.cos(a + Math.PI / 4) * rad * 0.16, Math.sin(a + Math.PI / 4) * rad * 0.16);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function star5(ctx, x, y, rad, rot, fill) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
  for (let k = 0; k < 10; k++) { const rr = k % 2 ? rad * 0.42 : rad; const a = (k * Math.PI) / 5 - Math.PI / 2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.restore();
}
function goldGrad(ctx, x, y, rad) {
  const g = ctx.createLinearGradient(x - rad, y - rad, x + rad, y + rad);
  g.addColorStop(0, "#fff0b8"); g.addColorStop(0.45, "#d9a842"); g.addColorStop(1, "#8a5b17");
  return g;
}
export function drawLights(ctx, r, zones) {
  const { x, y, w, h } = FRAME.win;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  // iluminação natalina quente nos cantos
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) glow(ctx, cx, cy, 300, "255,190,100", 0.38);
  // bokeh dourado nas bordas
  for (let i = 0, t = 0; i < 34 && t < 400; t++) {
    const side = r();
    const cx = side < 0.5 ? x + (r() < 0.5 ? r() * 0.18 : 1 - r() * 0.18) * w : x + r() * w;
    const cy = side < 0.5 ? y + r() * h : y + (r() < 0.6 ? r() * 0.2 : 1 - r() * 0.15) * h;
    const rad = lerp(8, 34, r());
    if (hits(zones, cx, cy, rad)) continue;
    glow(ctx, cx, cy, rad, r() < 0.7 ? "255,206,120" : "255,236,190", lerp(0.22, 0.5, r())); i++;
  }
  ctx.restore();
  // varal de pisca-pisca no alto e nas laterais
  const bulbs = [];
  const colors = ["255,210,90", "255,244,214", "255,96,80", "120,220,140", "255,184,80", "255,244,214"];
  const wire = (pts) => {
    ctx.save(); ctx.strokeStyle = "rgba(20,40,24,.85)"; ctx.lineWidth = 2.2; ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); ctx.restore();
  };
  const swag = (x0, x1, y0, sag, n) => {
    const pts = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push({ x: lerp(x0, x1, t), y: y0 + Math.sin(Math.PI * t) * sag }); }
    wire(pts);
    for (let i = 1; i < n; i++) { const t = i / n; bulbs.push({ x: lerp(x0, x1, t), y: y0 + Math.sin(Math.PI * t) * sag + 9, a: Math.cos(Math.PI * t) * 0.35 }); }
  };
  swag(x - 10, x + w / 2, y + 6, 46, 11);
  swag(x + w / 2, x + w + 10, y + 6, 46, 11);
  const side = (sx, dir) => {
    const pts = [];
    for (let i = 0; i <= 50; i++) { const t = i / 50; pts.push({ x: sx + Math.sin(t * Math.PI * 3) * 8 * dir, y: lerp(y + 30, y + h, t) }); }
    wire(pts);
    for (let i = 1; i < 12; i++) { const t = i / 12; bulbs.push({ x: sx + Math.sin(t * Math.PI * 3) * 8 * dir + 9 * dir, y: lerp(y + 30, y + h, t), a: dir * -1.3 }); }
  };
  side(x + 14, 1); side(x + w - 14, -1);
  bulbs.forEach((b, i) => {
    if (hits(zones, b.x, b.y, 14)) return;
    const c = colors[i % colors.length];
    ctx.save(); ctx.globalCompositeOperation = "screen"; glow(ctx, b.x, b.y, 30, c, 0.75); ctx.restore();
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
    ctx.fillStyle = "#2a3a2a"; ctx.fillRect(-3.5, -13, 7, 6);
    const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, 10);
    g.addColorStop(0, "rgba(255,255,245,1)"); g.addColorStop(0.5, `rgba(${c},1)`); g.addColorStop(1, `rgba(${c},.85)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
  // brilhos e estrelinhas douradas
  for (let i = 0, t = 0; i < 22 && t < 400; t++) {
    const cx = x + r() * w, cy = y + r() * h, rad = lerp(7, 20, r());
    if (hits(zones, cx, cy, rad * 1.4)) continue;
    sparkle(ctx, cx, cy, rad, lerp(0.75, 1, r())); i++;
  }
  for (let i = 0, t = 0; i < 6 && t < 200; t++) {
    const cx = x + (r() < 0.5 ? r() * 0.16 : 0.84 + r() * 0.16) * w, cy = y + 70 + r() * (h - 110), rad = lerp(10, 17, r());
    if (hits(zones, cx, cy, rad)) continue;
    ctx.save(); ctx.shadowColor = "rgba(255,200,90,.9)"; ctx.shadowBlur = 14; star5(ctx, cx, cy, rad, r(), goldGrad(ctx, cx, cy, rad)); ctx.restore(); i++;
  }
}

/* ================= DECORAÇÃO NATALINA ================= */
function pineBranch(ctx, r, x0, y0, ang, len) {
  const greens = ["#173a22", "#21492b", "#2c5d36", "#3a7243", "#1b4126"];
  const ex = x0 + Math.cos(ang) * len, ey = y0 + Math.sin(ang) * len;
  const cx = (x0 + ex) / 2 + Math.cos(ang + Math.PI / 2) * len * 0.08, cy = (y0 + ey) / 2 + Math.sin(ang + Math.PI / 2) * len * 0.08;
  ctx.save(); ctx.lineCap = "round";
  ctx.strokeStyle = "#4a3320"; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
  for (let layer = 0; layer < 2; layer++) {
    for (let t = 0.04; t <= 1; t += 0.022) {
      const px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * ex;
      const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * ey;
      const nl = lerp(30, 14, t) * (0.85 + r() * 0.3) * (layer ? 0.85 : 1);
      for (const side of [-1, 1]) {
        const a = ang + side * lerp(0.75, 1.0, r()) + (layer ? 0.08 : -0.08);
        ctx.strokeStyle = greens[Math.floor(r() * greens.length) + (layer ? 0 : 0)] ;
        ctx.globalAlpha = layer ? 1 : 0.85; ctx.lineWidth = layer ? 2.1 : 2.6;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * nl, py + Math.sin(a) * nl); ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1; ctx.restore();
}
function ornament(ctx, x, y, rad, base, hang = 0) {
  if (hang > 0) { ctx.save(); ctx.strokeStyle = "rgba(201,164,90,.95)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - rad - hang); ctx.lineTo(x, y - rad - 6); ctx.stroke(); ctx.restore(); }
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  const g = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.05, x, y, rad);
  g.addColorStop(0, base[0]); g.addColorStop(0.55, base[1]); g.addColorStop(1, base[2]);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.ellipse(x - rad * 0.38, y - rad * 0.42, rad * 0.22, rad * 0.12, -0.7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,235,180,.45)"; ctx.lineWidth = rad * 0.08; ctx.beginPath(); ctx.ellipse(x, y, rad * 0.98, rad * 0.28, 0, 0.1, Math.PI - 0.1); ctx.stroke();
  const capW = rad * 0.46, capH = rad * 0.26;
  ctx.fillStyle = goldGrad(ctx, x, y - rad, capW); ctx.fillRect(x - capW / 2, y - rad - capH * 0.6, capW, capH);
  ctx.strokeStyle = "#c9a45a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - rad - capH * 0.75, capW * 0.22, Math.PI, 0); ctx.stroke();
  ctx.restore();
}
const RED = ["#ff8a7a", "#b3141e", "#4d0509"], GOLD = ["#fff2c0", "#d1a03c", "#6e4610"], GREEN = ["#8fd19b", "#1f6a36", "#0b2914"];
function bow(ctx, x, y, s, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  const gold = (x0, y0, x1, y1) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "#fff0b5"); g.addColorStop(0.5, "#d4a443"); g.addColorStop(1, "#7d5214"); return g; };
  // fitas
  for (const d of [-1, 1]) {
    ctx.fillStyle = gold(0, 0, d * 30, 60);
    ctx.beginPath(); ctx.moveTo(d * 3, 4); ctx.quadraticCurveTo(d * 18, 30, d * 14, 62); ctx.lineTo(d * 24, 56); ctx.lineTo(d * 30, 64); ctx.quadraticCurveTo(d * 30, 30, d * 9, 2); ctx.closePath(); ctx.fill();
  }
  // laçadas
  for (const d of [-1, 1]) {
    ctx.fillStyle = gold(0, -20, d * 46, 20);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(d * 18, -34, d * 52, -30, d * 46, -4);
    ctx.bezierCurveTo(d * 42, 14, d * 16, 12, 0, 0); ctx.fill();
    ctx.strokeStyle = "rgba(110,70,16,.45)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(d * 6, -2); ctx.bezierCurveTo(d * 18, -20, d * 36, -20, d * 38, -6); ctx.stroke();
  }
  ctx.fillStyle = gold(-8, -8, 8, 8); ctx.beginPath(); ctx.ellipse(0, 0, 9, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function berries(ctx, x, y, n, r) {
  for (let i = 0; i < n; i++) {
    const bx = x + (r() - 0.5) * 30, by = y + (r() - 0.5) * 24, br = lerp(6, 9, r());
    const g = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 1, bx, by, br);
    g.addColorStop(0, "#ff6a5c"); g.addColorStop(1, "#7a0910");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  }
}
export function drawDecoration(ctx, r, zones) {
  const { x, y, w, h } = FRAME.win;
  // ramos nos cantos
  const corners = [
    { cx: x, cy: y, angs: [0.15, 0.75, 1.35] },
    { cx: x + w, cy: y, angs: [Math.PI - 0.15, Math.PI - 0.75, Math.PI - 1.35] },
    { cx: x, cy: y + h, angs: [-0.2, -0.75] },
    { cx: x + w, cy: y + h, angs: [Math.PI + 0.2, Math.PI + 0.75] },
  ];
  for (const c of corners) c.angs.forEach((a) => pineBranch(ctx, r, c.cx, c.cy, a, lerp(150, 210, r())));
  // enfeites pendurados no alto
  const hangers = [
    { fx: 0.13, len: 70, rad: 30, col: RED }, { fx: 0.22, len: 120, rad: 24, col: GOLD },
    { fx: 0.78, len: 115, rad: 26, col: GOLD }, { fx: 0.87, len: 62, rad: 32, col: GREEN },
  ];
  for (const o of hangers) {
    const ox = x + o.fx * w; let len = o.len;
    while (len > 20 && hits(zones, ox, y + len + o.rad, o.rad)) len -= 12;
    if (hits(zones, ox, y + len + o.rad, o.rad)) continue;
    ornament(ctx, ox, y + len + o.rad, o.rad, o.col, len);
  }
  // bolas e frutinhas junto aos ramos
  ornament(ctx, x + 58, y + 72, 26, RED);
  ornament(ctx, x + w - 62, y + 78, 24, GOLD);
  ornament(ctx, x + 70, y + h - 64, 22, GOLD);
  ornament(ctx, x + 120, y + h - 34, 18, RED);
  ornament(ctx, x + w - 78, y + h - 60, 24, RED);
  berries(ctx, x + w - 128, y + h - 36, 5, r);
  berries(ctx, x + 132, y + 40, 4, r);
  // laços dourados
  bow(ctx, x + 42, y + 34, 1.0, -0.3);
  bow(ctx, x + w - 44, y + 36, 1.0, 0.3);
  bow(ctx, x + w - 40, y + h - 30, 0.8, -0.15);
  // estrelinhas
  for (let i = 0, t = 0; i < 8 && t < 200; t++) {
    const cx = x + (r() < 0.5 ? r() * 0.18 : 0.82 + r() * 0.18) * w, cy = y + 120 + r() * (h - 240), rad = lerp(8, 13, r());
    if (hits(zones, cx, cy, rad)) continue;
    ctx.save(); ctx.shadowColor = "rgba(255,200,90,.7)"; ctx.shadowBlur = 8; star5(ctx, cx, cy, rad, r(), goldGrad(ctx, cx, cy, rad)); ctx.restore(); i++;
  }
}
