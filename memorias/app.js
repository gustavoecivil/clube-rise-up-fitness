// Festa Natalina 2026 — Studio Rise Up Fitness
// Site responsivo (sem instalação). Navegação por âncoras: #inicio, #cadastro, #missoes, #album, #estudio.
import { openStudio, openStudioWithUrl } from "./studio.js";

const $ = (id) => document.getElementById(id);
const VIEWS = ["inicio", "cadastro", "missoes", "album", "estudio"];
const NEEDS_LOGIN = new Set(["missoes", "album"]);

const state = { me: null, missions: [], missionsDone: new Set(), pendingView: null };

// Remove service worker / caches de uma versão anterior (PWA descontinuado), se houver.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
  if (window.caches) caches.keys().then((keys) => keys.filter((k) => k.startsWith("riseup")).forEach((k) => caches.delete(k))).catch(() => {});
}

export function toast(text, ms = 3200) {
  const t = $("toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
function msg(id, text, kind = "") { const el = $(id); el.textContent = text || ""; el.className = "form-message" + (kind ? " " + kind : ""); }

async function api(path, options = {}) {
  const res = await fetch("/api" + path, { credentials: "same-origin", ...options });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) { const e = new Error(data.error || "Não foi possível concluir. Verifique sua conexão e tente novamente."); e.status = res.status; e.data = data; throw e; }
  return data;
}

/* ---------------- Navegação ---------------- */
function currentView() { const h = location.hash.replace("#", ""); return VIEWS.includes(h) ? h : "inicio"; }
function show(view) {
  if (NEEDS_LOGIN.has(view) && !state.me) { state.pendingView = view; view = "cadastro"; history.replaceState(null, "", "#cadastro"); }
  for (const v of VIEWS) $("view-" + v).hidden = v !== view;
  document.querySelectorAll("[data-nav]").forEach((a) => { if (a.dataset.nav === view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  if (view === "missoes") renderMissions();
  if (view === "album") loadAlbum(false);
  if (view === "estudio") openStudio();
  if (view === "cadastro") setTimeout(() => $("regName").focus({ preventScroll: true }), 50);
}
window.addEventListener("hashchange", () => show(currentView()));
export function go(view) { if (location.hash === "#" + view) show(view); else location.hash = view; }

/* ---------------- Sessão ---------------- */
function setMe(data) {
  state.me = data?.participant || null;
  state.missionsDone = new Set(data?.missionsDone || []);
  $("topbarUser").hidden = !state.me;
  $("topbarName").textContent = state.me ? state.me.name.split(" ")[0] : "";
  $("heroStart").textContent = state.me ? "Ir para as missões" : "Participar agora";
}
async function refreshMe() { try { setMe(await api("/me")); } catch { /* offline: mantém estado */ } }

$("switchUser").addEventListener("click", async () => {
  if (!confirm("Sair e entrar com outro nome e WhatsApp neste celular?")) return;
  try { await api("/me", { method: "DELETE" }); } catch {}
  setMe(null); go("cadastro");
});

/* ---------------- Cadastro ---------------- */
export function formatPhone(value) {
  let d = String(value).replace(/\D/g, "");
  if (d.startsWith("55") && d.length > 11) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d.length ? "(" + d : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
$("regPhone").addEventListener("input", (e) => { e.target.value = formatPhone(e.target.value); });

function fieldError(field, text) {
  const el = $("err-" + field); if (el) el.textContent = text || "";
  const input = { name: $("regName"), whatsapp: $("regPhone") }[field];
  if (input) input.setAttribute("aria-invalid", text ? "true" : "false");
}
$("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  ["name", "whatsapp", "consent"].forEach((f) => fieldError(f, ""));
  const name = $("regName").value.trim(), whatsapp = $("regPhone").value.trim();
  let bad = false;
  if (name.length < 2) { fieldError("name", "Digite seu nome."); bad = true; }
  const digits = whatsapp.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) { fieldError("whatsapp", "Digite o WhatsApp com DDD, ex.: (31) 99999-9999."); bad = true; }
  if (!$("regConsent").checked) { fieldError("consent", "Marque a autorização para participar."); bad = true; }
  if (bad) return;
  const btn = $("registerButton"); btn.disabled = true; msg("registerMessage", "Entrando…");
  try {
    const r = await api("/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, whatsapp, consentAlbum: true }) });
    msg("registerMessage", r.returning ? "Que bom te ver de novo!" : "Tudo certo! Boa festa!", "success");
    await refreshMe();
    if (!state.me) setMe({ participant: r.participant });
    const next = state.pendingView || "missoes"; state.pendingView = null;
    go(next);
  } catch (err) {
    if (err.data?.field) fieldError(err.data.field, err.message);
    msg("registerMessage", err.message, "error");
  } finally { btn.disabled = false; }
});

/* ---------------- Missões ---------------- */
async function loadMissions() {
  if (state.missions.length) return state.missions;
  try { state.missions = (await api("/missions")).missions; } catch { state.missions = []; }
  return state.missions;
}
function missionLabel(id) {
  const m = state.missions.find((x) => x.id === id);
  return m ? `Missão ${m.number}` : "Espontânea";
}
async function renderMissions() {
  await loadMissions();
  const list = $("missionList"); list.replaceChildren();
  const all = [...state.missions, { id: null, title: "Foto espontânea", description: "Qualquer momento bonito da noite merece entrar no álbum.", guidance: "Sem regras: fotografe o que você quiser guardar desta festa." }];
  for (const m of all) {
    const card = document.createElement("article");
    card.className = "mission" + (m.id ? "" : " spontaneous");
    const num = document.createElement("p"); num.className = "number"; num.textContent = m.id ? `Missão ${m.number}` : "Livre";
    const h = document.createElement("h3"); h.textContent = m.title;
    const d = document.createElement("p"); d.className = "desc"; d.textContent = m.description;
    const g = document.createElement("p"); g.className = "guide"; g.textContent = m.guidance;
    const actions = document.createElement("div"); actions.className = "actions";
    actions.append(pickButton("📷 Tirar foto", true, m), pickButton("🖼️ Galeria", false, m));
    card.append(num, h, d, g, actions);
    if (m.id && state.missionsDone.has(m.id)) { const b = document.createElement("span"); b.className = "done"; b.textContent = "✓ Cumprida"; card.append(b); }
    list.append(card);
  }
  const done = state.missions.filter((m) => state.missionsDone.has(m.id)).length;
  const pill = $("missionProgress");
  pill.hidden = !state.missions.length;
  pill.textContent = done === state.missions.length && done > 0 ? `Todas as ${done} missões cumpridas! ✨` : `Você cumpriu ${done} de ${state.missions.length} missões`;
}
function pickButton(label, camera, mission) {
  const l = document.createElement("label");
  l.className = "button " + (camera ? "primary" : "ghost");
  const input = document.createElement("input");
  input.type = "file"; input.accept = "image/*"; input.hidden = true;
  if (camera) input.setAttribute("capture", "environment"); else input.multiple = true;
  input.addEventListener("change", () => { openUpload(mission, input.files); input.value = ""; });
  l.append(input, document.createTextNode(label));
  return l;
}

/* ---------------- Envio de fotografias ---------------- */
const MAX_BYTES = 30 * 1024 * 1024;
const upload = { mission: null, items: [], running: false, lastUploadedId: null };

function openUpload(mission, files) {
  if (upload.running) { toast("Aguarde terminar o envio atual."); return; }
  upload.mission = mission && mission.id ? mission : null;
  upload.items = upload.items.filter((i) => i.status !== "ok");
  $("uploadEyebrow").textContent = upload.mission ? `Missão ${mission.number}` : "Foto espontânea";
  $("uploadTitle").textContent = upload.mission ? mission.title : "Enviar para o álbum";
  $("uploadDone").hidden = true; $("uploadSend").hidden = false;
  msg("uploadMessage", "");
  addFiles(files);
  const dlg = $("uploadSheet");
  if (!dlg.open) dlg.showModal();
}
function addFiles(files) {
  for (const file of Array.from(files || [])) {
    if (!file.type.startsWith("image/") && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) { toast(`"${file.name}" não é uma fotografia.`); continue; }
    if (file.size > MAX_BYTES) { toast(`"${file.name}" passa de 30 MB e não pode ser enviada.`); continue; }
    if (upload.items.length >= 20) { toast("Envie até 20 fotos por vez."); break; }
    upload.items.push({ file, status: "wait", progress: 0, error: "" });
  }
  renderUploadList();
}
$("sheetCamera").addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });
$("sheetGallery").addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });

function renderUploadList() {
  const ul = $("uploadList"); ul.replaceChildren();
  upload.items.forEach((item, idx) => {
    const li = document.createElement("li");
    li.className = "upload-item" + (item.status === "ok" ? " ok" : item.status === "fail" ? " fail" : "");
    if (!item.thumb) item.thumb = URL.createObjectURL(item.file);
    const img = document.createElement("img"); img.alt = ""; img.src = item.thumb;
    img.onerror = () => { const ph = document.createElement("div"); ph.className = "thumb-ph"; img.replaceWith(ph); };
    const meta = document.createElement("div"); meta.className = "meta";
    const b = document.createElement("b");
    b.textContent = { wait: "Pronta para enviar", prep: "Preparando…", send: `Enviando… ${item.progress}%`, ok: "Enviada ✓", fail: item.error || "Falhou" }[item.status];
    const small = document.createElement("span"); small.textContent = `${(item.file.size / 1048576).toFixed(1)} MB`;
    const bar = document.createElement("div"); bar.className = "bar"; const fill = document.createElement("i");
    fill.style.width = (item.status === "ok" ? 100 : item.progress) + "%"; bar.append(fill);
    meta.append(b, small, bar);
    const btn = document.createElement("button"); btn.type = "button";
    if (item.status === "fail") { btn.textContent = "↻"; btn.title = "Tentar novamente"; btn.setAttribute("aria-label", "Tentar novamente"); btn.onclick = () => { item.status = "wait"; item.error = ""; startUpload(); }; }
    else if (item.status === "wait" && !upload.running) { btn.textContent = "×"; btn.setAttribute("aria-label", "Remover da lista"); btn.onclick = () => { upload.items.splice(idx, 1); renderUploadList(); }; }
    else btn.disabled = true;
    li.append(img, meta, btn); ul.append(li);
  });
  const pending = upload.items.filter((i) => i.status === "wait" || i.status === "fail").length;
  const send = $("uploadSend");
  send.disabled = upload.running || pending === 0;
  send.textContent = upload.running ? "Enviando…" : pending > 1 ? `Enviar ${pending} fotos` : "Enviar foto";
  const total = upload.items.length || 1;
  const sum = upload.items.reduce((s, i) => s + (i.status === "ok" ? 100 : i.progress), 0);
  $("uploadProgress").hidden = !upload.running && !upload.items.some((i) => i.status === "ok");
  $("uploadBar").style.width = Math.round(sum / total) + "%";
}

// Cria cópia leve (JPEG) apenas para visualização no álbum. O original segue intacto.
async function makePreview(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    const out = { blob, width: bmp.width, height: bmp.height };
    bmp.close?.();
    return out;
  } catch { return { blob: null, width: null, height: null }; }
}

function sendOne(item) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("photo", item.file, item.file.name || "foto.jpg");
    if (item.preview?.blob) form.append("preview", item.preview.blob, "previa.jpg");
    if (item.preview?.width) { form.append("width", item.preview.width); form.append("height", item.preview.height); }
    if (upload.mission) form.append("missionId", upload.mission.id);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/photos");
    xhr.timeout = 180000;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) { item.progress = Math.min(99, Math.round((e.loaded / e.total) * 100)); renderUploadList(); } };
    xhr.onload = () => {
      let data = {}; try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else { const e = new Error(data.error || "Falha no envio."); e.status = xhr.status; e.data = data; reject(e); }
    };
    xhr.onerror = () => { const e = new Error("Sem conexão. Toque em ↻ para tentar novamente."); e.network = true; reject(e); };
    xhr.ontimeout = () => { const e = new Error("A conexão está lenta. Toque em ↻ para tentar novamente."); e.network = true; reject(e); };
    xhr.send(form);
  });
}

async function startUpload() {
  if (upload.running) return;
  upload.running = true; msg("uploadMessage", "Enviando… mantenha esta tela aberta."); renderUploadList();
  let okCount = 0, failCount = 0;
  for (const item of upload.items) {
    if (item.status !== "wait" && item.status !== "fail") continue;
    item.status = "prep"; item.progress = 0; renderUploadList();
    if (!item.preview) item.preview = await makePreview(item.file);
    let attempt = 0;
    while (true) {
      item.status = "send"; renderUploadList();
      try {
        const r = await sendOne(item);
        item.status = "ok"; item.progress = 100; okCount++;
        upload.lastUploadedId = r.photo?.id || upload.lastUploadedId;
        if (upload.mission) state.missionsDone.add(upload.mission.id);
        break;
      } catch (err) {
        if (err.data?.relogin) { upload.running = false; $("uploadSheet").close(); setMe(null); state.pendingView = "missoes"; go("cadastro"); msg("registerMessage", err.message, "error"); return; }
        const retryable = err.network || err.status >= 500;
        if (retryable && attempt < 2) { attempt++; await new Promise((r) => setTimeout(r, 1500 * attempt)); continue; }
        item.status = "fail"; item.error = err.message; failCount++; break;
      }
    }
    renderUploadList();
  }
  upload.running = false; renderUploadList();
  if (failCount) msg("uploadMessage", `${okCount ? okCount + " enviada(s). " : ""}${failCount} não foi(ram) enviada(s). Toque em ↻ para tentar de novo.`, "error");
  else {
    msg("uploadMessage", okCount > 1 ? `${okCount} fotos enviadas! Obrigado por fazer parte dessa história.` : "Foto enviada! Obrigado por fazer parte dessa história.", "success");
    $("uploadSend").hidden = true; $("uploadDone").hidden = false;
  }
  albumDirty = true;
}
$("uploadSend").addEventListener("click", startUpload);
$("uploadSheet").addEventListener("cancel", (e) => { if (upload.running) e.preventDefault(); });
$("uploadSheet").addEventListener("close", () => { if (!upload.running) { upload.items = upload.items.filter((i) => i.status !== "ok"); renderMissions(); } });
$("doneStudio").addEventListener("click", () => { $("uploadSheet").close(); const id = upload.lastUploadedId; go("estudio"); if (id) openStudioWithUrl(`/api/photos/${encodeURIComponent(id)}/preview`); });
$("doneAlbum").addEventListener("click", () => { $("uploadSheet").close(); go("album"); });
$("doneMore").addEventListener("click", () => { $("uploadSheet").close(); go("missoes"); });

/* ---------------- Álbum ---------------- */
const album = { filter: "all", cursor: null, loading: false, groups: new Map() };
let albumDirty = true;

document.querySelectorAll("#albumTabs [data-filter]").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll("#albumTabs [data-filter]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
  album.filter = b.dataset.filter;
  $("missionChips").hidden = album.filter !== "missions";
  if (album.filter === "missions") renderMissionChips();
  albumDirty = true; loadAlbum(false);
}));
function renderMissionChips() {
  const box = $("missionChips"); box.replaceChildren();
  for (const m of state.missions) {
    const b = document.createElement("button"); b.type = "button"; b.textContent = `Missão ${m.number}`; b.title = m.title;
    b.setAttribute("aria-pressed", "false");
    b.onclick = () => {
      const on = b.getAttribute("aria-pressed") !== "true";
      box.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", "false"));
      b.setAttribute("aria-pressed", String(on));
      album.filter = on ? "m:" + m.id : "missions"; albumDirty = true; loadAlbum(false);
    };
    box.append(b);
  }
}

const dayFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "America/Sao_Paulo" });
const hourFmt = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
function groupKey(iso) {
  const d = new Date(iso);
  const hour = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", timeZone: "America/Sao_Paulo" }).format(d);
  return `${dayFmt.format(d)} · ${hour}h`;
}

const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { const img = e.target; img.src = img.dataset.src; io.unobserve(img); }
}, { rootMargin: "400px" }) : null;
const moreObserver = "IntersectionObserver" in window ? new IntersectionObserver((e) => { if (e[0].isIntersecting && album.cursor && !album.loading) loadAlbum(true); }, { rootMargin: "600px" }) : null;
if (moreObserver) moreObserver.observe($("albumMore"));

async function loadAlbum(append) {
  await loadMissions();
  if (!append && !albumDirty && $("albumGroups").childElementCount) return;
  if (album.loading) return;
  album.loading = true;
  if (!append) { album.cursor = null; album.groups.clear(); $("albumGroups").replaceChildren(); msg("albumMessage", "Carregando fotografias…"); }
  try {
    const q = new URLSearchParams({ filter: album.filter }); if (append && album.cursor) q.set("cursor", album.cursor);
    const data = await api("/photos?" + q);
    albumDirty = false;
    if (!append && !data.photos.length) {
      const empty = document.createElement("div"); empty.className = "empty";
      empty.innerHTML = "<p><strong>Ainda não há fotos aqui.</strong></p><p>Que tal enviar a primeira?</p>";
      const a = document.createElement("a"); a.className = "button primary"; a.href = "#missoes"; a.textContent = "Ir para as missões"; empty.append(a);
      $("albumGroups").append(empty); msg("albumMessage", "");
    } else msg("albumMessage", data.totals ? `${data.totals.all} foto(s) no álbum · ${data.totals.missions} de missões` : "");
    for (const p of data.photos) addTile(p);
    album.cursor = data.nextCursor; $("albumMore").hidden = !album.cursor;
  } catch (err) {
    if (err.status === 401) { setMe(null); state.pendingView = "album"; go("cadastro"); return; }
    msg("albumMessage", err.message, "error");
  } finally { album.loading = false; }
}
$("albumMore").addEventListener("click", () => loadAlbum(true));

function addTile(p) {
  const key = groupKey(p.createdAt);
  let grid = album.groups.get(key);
  if (!grid) {
    const sec = document.createElement("section"); sec.className = "album-group";
    const h = document.createElement("h4"); h.textContent = key;
    grid = document.createElement("div"); grid.className = "grid";
    sec.append(h, grid); $("albumGroups").append(sec); album.groups.set(key, grid);
  }
  const b = document.createElement("button"); b.type = "button"; b.className = "tile";
  b.setAttribute("aria-label", `Abrir fotografia de ${p.author}${p.missionId ? ", " + missionLabel(p.missionId) : ""}`);
  const displayable = p.hasPreview || !/hei[cf]/.test(p.type || "");
  if (displayable) {
    const img = document.createElement("img"); img.alt = ""; img.decoding = "async";
    img.dataset.src = `/api/photos/${encodeURIComponent(p.id)}/${p.hasPreview ? "preview" : "original"}`;
    img.onload = () => img.classList.add("loaded");
    if (io) io.observe(img); else img.src = img.dataset.src;
    b.append(img);
  } else { const ph = document.createElement("span"); ph.className = "ph"; ph.textContent = "Foto em HEIC — toque para baixar"; b.append(ph); }
  if (p.missionId) { const s = document.createElement("span"); s.className = "badge"; s.textContent = missionLabel(p.missionId); b.append(s); }
  b.addEventListener("click", () => openLightbox(p));
  grid.append(b);
}

let lightboxPhoto = null;
function openLightbox(p) {
  lightboxPhoto = p;
  const src = `/api/photos/${encodeURIComponent(p.id)}/${p.hasPreview ? "preview" : "original"}`;
  $("lightboxImg").src = src;
  $("lightboxImg").alt = `Fotografia enviada por ${p.author}`;
  const m = state.missions.find((x) => x.id === p.missionId);
  $("lightboxCaption").textContent = `${m ? `Missão ${m.number} — ${m.title}` : "Foto espontânea"} · por ${p.author} · ${hourFmt.format(new Date(p.createdAt))}`;
  $("lightboxDownload").href = `/api/photos/${encodeURIComponent(p.id)}/download`;
  $("lightboxDelete").hidden = !p.mine;
  $("lightbox").showModal();
}
$("lightbox").addEventListener("click", (e) => { if (e.target === $("lightbox")) $("lightbox").close(); });
$("lightboxStudio").addEventListener("click", () => {
  const p = lightboxPhoto; $("lightbox").close(); go("estudio");
  openStudioWithUrl(`/api/photos/${encodeURIComponent(p.id)}/${p.hasPreview ? "preview" : "original"}`);
});
$("lightboxDelete").addEventListener("click", async () => {
  if (!confirm("Excluir definitivamente esta foto do álbum?")) return;
  try { await api(`/photos/${encodeURIComponent(lightboxPhoto.id)}`, { method: "DELETE" }); $("lightbox").close(); toast("Foto excluída."); albumDirty = true; await refreshMe(); loadAlbum(false); }
  catch (err) { toast(err.message); }
});

/* ---------------- Início ---------------- */
(async function init() {
  await refreshMe();
  loadMissions();
  show(currentView());
})();
