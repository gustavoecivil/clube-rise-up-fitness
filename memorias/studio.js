// Estúdio Natalino — interface. Composição em compose.js, rostos em faces.js.
import { FRAME, EFFECTS, render, loadFrame, computeView, toImage, toCanvas, faceAwareCenter, faceZones, faceCores, fallbackZones, hatFromFace, hatBounds } from "./compose.js";
import { detectFaces } from "./faces.js";

const $ = (id) => document.getElementById(id);
const MAX_SIDE = 2600;
const S = {
  frame: null, image: null, iw: 0, ih: 0, source: "",
  zoom: 1, center: null, userMoved: false,
  faces: null, detect: "idle", hats: [], hatsTouched: false, selected: -1,
  effect: "classica", busyCount: 0,
};
let ctx = null, wired = false;

function say(text, kind = "") { const el = $("studioMessage"); el.textContent = text || ""; el.className = "form-message" + (kind ? " " + kind : ""); }
function busy(on, text) {
  S.busyCount += on ? 1 : -1; if (S.busyCount < 0) S.busyCount = 0;
  $("studioBusy").hidden = S.busyCount === 0; if (text) $("studioBusyText").textContent = text;
}

export async function openStudio() {
  wire();
  if (!S.frame) S.frame = await loadFrame().catch(() => null);
  draw();
}

/* ---------- carregamento da foto ---------- */
async function decode(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); }
  catch {
    const url = URL.createObjectURL(blob);
    try {
      return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
  }
}
async function setImageFromBlob(blob, source) {
  busy(true, "Abrindo a foto…");
  try {
    let img = await decode(blob);
    let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (Math.max(w, h) > MAX_SIDE) { // reduz apenas a cópia de trabalho; o arquivo original não é alterado
      const k = MAX_SIDE / Math.max(w, h), c = document.createElement("canvas");
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      img.close?.(); img = c; w = c.width; h = c.height;
    }
    Object.assign(S, { image: img, iw: w, ih: h, source, zoom: 1, center: null, userMoved: false, faces: null, detect: "idle", hats: [], hatsTouched: false, selected: -1 });
    $("photoZoom").value = 100;
    $("studioEmpty").hidden = true; $("studioPanel").hidden = false;
    say("");
    draw();
    runDetection();
  } catch {
    say("Não conseguimos abrir esta foto neste navegador (formatos HEIC às vezes não abrem). Tente outra foto ou tire uma nova.", "error");
  } finally { busy(false); }
}
export async function openStudioWithUrl(url) {
  await openStudio();
  busy(true, "Buscando a foto do álbum…");
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) throw new Error();
    await setImageFromBlob(await res.blob(), url);
  } catch { say("Não foi possível carregar a foto do álbum. Verifique a conexão.", "error"); }
  finally { busy(false); }
}

async function runDetection() {
  if (!S.image || S.detect === "loading") return;
  const img = S.image;
  S.detect = "loading"; updateHatUI();
  const needsBusy = S.effect !== "classica";
  if (needsBusy) busy(true, "Reconhecendo rostos para posicionar os efeitos…");
  try {
    const faces = await detectFaces(img);
    if (img !== S.image) return;
    S.faces = faces; S.detect = "done";
    if (!S.userMoved) S.center = faceAwareCenter(S.iw, S.ih, faces);
    if (!S.hatsTouched) S.hats = faces.map((f) => ensureBase(hatFromFace(f)));
  } catch {
    if (img !== S.image) return;
    S.faces = []; S.detect = "failed";
  } finally {
    if (needsBusy) busy(false);
    updateHatUI(); draw();
  }
}

/* ---------- desenho ---------- */
function view() { return computeView(S.iw, S.ih, S.zoom, S.center); }
function zones(v) { return S.faces && S.faces.length ? faceZones(S.faces, v) : fallbackZones(); }
function draw(target = ctx, { selection = true, effect = S.effect } = {}) {
  if (!target) return;
  if (!S.image) {
    target.fillStyle = "#efe2c8"; target.fillRect(0, 0, FRAME.w, FRAME.h);
    if (S.frame) target.drawImage(S.frame, 0, 0, FRAME.w, FRAME.h);
    return;
  }
  const v = view();
  S.center = { x: v.cx, y: v.cy };
  render(target, { image: S.image, frame: S.frame, view: v, effect, hats: S.hats, zones: zones(v), selectedHat: selection && effect === "papai-noel" ? S.selected : -1 });
}

/* ---------- gorros ---------- */
function updateHatUI() {
  const isHat = S.effect === "papai-noel";
  $("hatTools").hidden = !isHat;
  $("hatDragHint").hidden = !isHat;
  const hat = S.hats[S.selected];
  $("hatRemove").disabled = !hat; $("hatSize").disabled = !hat; $("hatRotate").disabled = !hat;
  if (hat) { $("hatSize").value = Math.round((hat.width / hat.base) * 100); $("hatRotate").value = Math.round((hat.angle * 180) / Math.PI); }
  const st = $("hatStatus");
  if (!isHat) return;
  if (S.detect === "loading") st.textContent = "Procurando rostos na foto…";
  else if (S.detect === "failed") st.textContent = "Não foi possível detectar rostos automaticamente. Toque em “+ Gorro” e arraste até a cabeça.";
  else if (S.faces && !S.faces.length && !S.hats.length) st.textContent = "Não encontramos rostos. Toque em “+ Gorro” e arraste até a cabeça de cada pessoa.";
  else st.textContent = `${S.hats.length} gorro(s). Toque em um gorro para ajustar posição, tamanho e rotação.`;
}
function ensureBase(h) { if (!h.base) h.base = h.width; return h; }

/* ---------- interação ---------- */
function canvasPoint(e) {
  const r = $("studioCanvas").getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * FRAME.w, y: ((e.clientY - r.top) / r.height) * FRAME.h };
}
function hitHat(p) {
  const v = view();
  for (let i = S.hats.length - 1; i >= 0; i--) {
    const b = hatBounds(S.hats[i]); const c = toCanvas(v, b.cx, b.cy);
    if (Math.hypot(p.x - c.x, p.y - c.y) <= b.r * v.scale) return i;
  }
  return -1;
}
let drag = null;
function onDown(e) {
  if (!S.image) return;
  const p = canvasPoint(e);
  $("studioCanvas").setPointerCapture?.(e.pointerId);
  if (S.effect === "papai-noel") {
    const i = hitHat(p);
    S.selected = i;
    if (i >= 0) { drag = { kind: "hat", start: p, hat: { ...S.hats[i] } }; updateHatUI(); draw(); return; }
    updateHatUI();
  }
  drag = { kind: "photo", start: p, center: { ...view() } };
  draw();
}
function onMove(e) {
  if (!drag) return;
  const p = canvasPoint(e), v = view();
  const dx = (p.x - drag.start.x) / v.scale, dy = (p.y - drag.start.y) / v.scale;
  if (drag.kind === "hat") {
    const h = S.hats[S.selected]; if (!h) return;
    h.x = drag.hat.x + dx; h.y = drag.hat.y + dy; S.hatsTouched = true;
  } else {
    S.center = { x: drag.center.cx - dx, y: drag.center.cy - dy }; S.userMoved = true;
  }
  draw();
}
function onUp() { drag = null; }

function wire() {
  if (wired) return; wired = true;
  ctx = $("studioCanvas").getContext("2d");
  const c = $("studioCanvas");
  c.addEventListener("pointerdown", onDown);
  c.addEventListener("pointermove", onMove);
  c.addEventListener("pointerup", onUp);
  c.addEventListener("pointercancel", onUp);
  for (const id of ["studioFile", "studioCamera"]) $(id).addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) setImageFromBlob(f, "device"); e.target.value = ""; });
  $("studioChange").addEventListener("click", () => { $("studioEmpty").hidden = false; });
  document.querySelectorAll('input[name="effect"]').forEach((r) => r.addEventListener("change", () => {
    S.effect = r.value; S.selected = -1;
    if (S.effect !== "classica" && S.detect === "idle") runDetection();
    else if (S.effect !== "classica" && S.detect === "loading") { busy(true, "Reconhecendo rostos para posicionar os efeitos…"); waitDetection().then(() => busy(false)); }
    updateHatUI(); draw(); say("");
  }));
  $("photoZoom").addEventListener("input", (e) => { S.zoom = Number(e.target.value) / 100; S.userMoved = true; draw(); });
  $("hatAdd").addEventListener("click", () => {
    if (!S.image) return;
    const v = view();
    const avg = S.hats.length ? S.hats.reduce((s, h) => s + h.width, 0) / S.hats.length : v.vw * 0.22;
    S.hats.push(ensureBase({ x: v.cx, y: v.cy - v.vh * 0.1, width: avg, angle: 0, flip: S.hats.length % 2 === 1 }));
    S.selected = S.hats.length - 1; S.hatsTouched = true; updateHatUI(); draw();
  });
  $("hatRemove").addEventListener("click", () => { if (S.selected < 0) return; S.hats.splice(S.selected, 1); S.selected = -1; S.hatsTouched = true; updateHatUI(); draw(); });
  $("hatSize").addEventListener("input", (e) => { const h = S.hats[S.selected]; if (!h) return; ensureBase(h); h.width = (h.base * Number(e.target.value)) / 100; S.hatsTouched = true; draw(); });
  $("hatRotate").addEventListener("input", (e) => { const h = S.hats[S.selected]; if (!h) return; h.angle = (Number(e.target.value) * Math.PI) / 180; S.hatsTouched = true; draw(); });
  $("downloadButton").addEventListener("click", () => exportImage("download"));
  $("shareButton").addEventListener("click", () => exportImage("share"));
  $("whatsButton").addEventListener("click", () => exportImage("whatsapp"));
  $("instaButton").addEventListener("click", () => exportImage("instagram"));
}
function waitDetection() { return new Promise((res) => { const t = setInterval(() => { if (S.detect !== "loading") { clearInterval(t); res(); } }, 200); }); }

/* ---------- exportação e compartilhamento ---------- */
const SHARE_TEXT = "Faço parte dessa história! ✨ Festa Natalina 2026 do @studioriseup";
const EFFECT_NAMES = { classica: "classica", "papai-noel": "papai-noel", neve: "neve", luzes: "luzes", decoracao: "decoracao" };

export async function finalBlob() {
  if (S.effect !== "classica" && S.detect === "loading") await waitDetection();
  const c = document.createElement("canvas"); c.width = FRAME.w; c.height = FRAME.h;
  draw(c.getContext("2d"), { selection: false });
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.93));
}
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function exportImage(mode) {
  if (!S.image) { say("Escolha uma foto primeiro.", "error"); return; }
  busy(true, "Gerando sua imagem…");
  try {
    const blob = await finalBlob();
    const name = `riseup-festa-natalina-2026-${EFFECT_NAMES[S.effect]}.jpg`;
    const file = new File([blob], name, { type: "image/jpeg" });
    const canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    if (mode !== "download" && canShareFiles) {
      try { await navigator.share({ files: [file], text: SHARE_TEXT }); say(mode === "instagram" ? "Escolha o Instagram na lista para publicar." : "Pronto! Obrigado por compartilhar.", "success"); }
      catch (err) { if (err?.name !== "AbortError") { saveBlob(blob, name); say("Imagem baixada. Agora é só publicar a partir da galeria.", "success"); } }
      return;
    }
    saveBlob(blob, name);
    if (mode === "whatsapp") { say("Imagem baixada. Abrindo o WhatsApp — anexe a imagem salva.", "success"); window.open("https://wa.me/?text=" + encodeURIComponent(SHARE_TEXT), "_blank", "noopener"); }
    else if (mode === "instagram") say("Imagem baixada. Abra o Instagram e publique a partir da galeria. Marque @studioriseup!", "success");
    else say("Imagem baixada! No iPhone, toque em compartilhar ▸ “Salvar imagem” para guardar na galeria.", "success");
  } finally { busy(false); }
}

/* ---------- ganchos para os testes automatizados ---------- */
window.riseupStudio = {
  state: () => ({ effect: S.effect, faces: S.faces, detect: S.detect, hats: S.hats.map((h) => ({ ...h })), view: S.image ? view() : null }),
  waitDetection,
  finalBlob,
  /** Compara, pixel a pixel, o núcleo dos rostos entre a versão Clássica e cada efeito. */
  async facePixelsChanged() {
    if (S.detect === "loading") await waitDetection();
    const v = view(), cores = faceCores(S.faces || [], v);
    const grab = (effect) => { const c = document.createElement("canvas"); c.width = FRAME.w; c.height = FRAME.h; const g = c.getContext("2d", { willReadFrequently: true }); draw(g, { selection: false, effect }); return g; };
    const base = grab("classica"), out = {};
    for (const effect of EFFECTS) {
      const g = grab(effect); let changed = 0;
      for (const z of cores) {
        const x = Math.max(FRAME.win.x, z.x), y = Math.max(FRAME.win.y, z.y);
        const w = Math.min(FRAME.win.x + FRAME.win.w, z.x + z.w) - x, h = Math.min(FRAME.win.y + FRAME.win.h, z.y + z.h) - y;
        if (w <= 0 || h <= 0) continue;
        const a = base.getImageData(x, y, w, h).data, b = g.getImageData(x, y, w, h).data;
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) changed++;
      }
      out[effect] = changed;
    }
    return { faces: cores.length, changed: out };
  },
  imagePoint: (x, y) => toImage(view(), x, y),
};
