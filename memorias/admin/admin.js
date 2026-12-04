// Painel da organização — sessão por cookie HttpOnly; dados pessoais nunca ficam salvos no navegador.
const $ = (id) => document.getElementById(id);
let missions = [], participantFilter = "", people = [];

async function call(path, options = {}) {
  const r = await fetch("/api" + path, { credentials: "same-origin", ...options });
  let data = {}; try { data = await r.json(); } catch {}
  if (r.status === 401 && path !== "/admin/login") { showLogin("Sessão encerrada. Entre novamente."); throw new Error("401"); }
  if (!r.ok) throw new Error(data.error || "Não foi possível concluir.");
  return data;
}
const say = (id, t, k = "") => { const el = $(id); el.textContent = t; el.className = "form-message" + (k ? " " + k : ""); };
const fmt = (iso) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const mTitle = (id) => { const m = missions.find((x) => x.id === id); return m ? `Missão ${m.number}` : "Espontânea"; };
function el(tag, props = {}, ...kids) { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids.filter((k) => k != null)); return e; }

function showLogin(text = "") { $("login").hidden = false; $("panel").hidden = true; $("logout").hidden = true; say("loginMessage", text); }
async function showPanel() {
  $("login").hidden = true; $("panel").hidden = false; $("logout").hidden = false;
  missions = (await call("/missions")).missions;
  const sel = $("fMission"); sel.replaceChildren(el("option", { value: "all", textContent: "Todas as fotos" }), el("option", { value: "missions", textContent: "Somente missões" }), el("option", { value: "spontaneous", textContent: "Somente espontâneas" }));
  missions.forEach((m) => sel.append(el("option", { value: m.id, textContent: `Missão ${m.number} — ${m.title}` })));
  await Promise.all([loadStats(), loadPhotos(), loadPeople()]);
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault(); say("loginMessage", "Verificando…");
  try { await call("/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: $("pin").value }) }); $("pin").value = ""; await showPanel(); }
  catch (err) { say("loginMessage", err.message, "error"); }
});
$("logout").addEventListener("click", async () => { await fetch("/api/admin/login", { method: "DELETE" }); showLogin("Você saiu do painel."); });

async function loadStats() {
  const s = await call("/admin/stats"), t = s.totals;
  const mb = (t.bytes / 1048576).toFixed(0);
  $("stats").replaceChildren(...[["Participantes", t.participants], ["Enviaram fotos", t.active], ["Fotografias", t.photos], ["Publicadas", t.published], ["Ocultas", t.hidden], ["Espontâneas", t.spontaneous], ["Armazenamento", mb + " MB"]]
    .map(([k, v]) => el("div", { className: "stat" }, el("b", { textContent: v }), el("span", { textContent: k }))));
  $("missionTable").tBodies[0].replaceChildren(...s.missions.map((m) => el("tr", {}, el("td", { textContent: `Missão ${m.number} — ${m.title}` }), el("td", { textContent: m.photos }), el("td", { textContent: m.people }))));
}

async function loadPhotos() {
  say("photosMessage", "Carregando…");
  const q = new URLSearchParams({ filter: $("fMission").value || "all", status: $("fStatus").value });
  if (participantFilter) q.set("participant", participantFilter);
  const { photos } = await call("/admin/photos?" + q);
  $("clearParticipant").hidden = !participantFilter;
  say("photosMessage", `${photos.length} fotografia(s)`);
  $("photos").replaceChildren(...photos.map(card));
}
function card(p) {
  const box = el("div", { className: "img" });
  const img = el("img", { alt: "Foto de " + p.name, loading: "lazy", src: `/api/photos/${encodeURIComponent(p.id)}/preview` });
  img.onerror = () => { box.textContent = "Prévia indisponível (" + p.content_type + ")"; };
  box.append(img);
  const status = p.status === "published" ? "Publicada" : "Oculta";
  const info = el("div", { className: "info" }, el("b", { textContent: p.name }), el("p", { textContent: "WhatsApp: " + p.whatsapp }), el("p", { textContent: `${mTitle(p.mission_id)} · ${fmt(p.created_at)} · ${status}` }), el("p", { textContent: `${(p.size_bytes / 1048576).toFixed(1)} MB` }));
  const toggle = el("button", { type: "button", className: "button ghost", textContent: p.status === "published" ? "Ocultar" : "Publicar" });
  toggle.onclick = async () => { try { await call(`/admin/photos/${encodeURIComponent(p.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: p.status === "published" ? "hidden" : "published" }) }); await Promise.all([loadPhotos(), loadStats()]); } catch (e) { alert(e.message); } };
  const dl = el("a", { className: "button ghost", href: `/api/photos/${encodeURIComponent(p.id)}/download`, textContent: "Original" });
  const del = el("button", { type: "button", className: "button danger", textContent: "Excluir" });
  del.onclick = async () => { if (!confirm("Excluir definitivamente esta fotografia? Não será possível recuperar.")) return; try { await call(`/admin/photos/${encodeURIComponent(p.id)}`, { method: "DELETE" }); await Promise.all([loadPhotos(), loadStats(), loadPeople()]); } catch (e) { alert(e.message); } };
  return el("article", { className: "admin-photo" + (p.status === "hidden" ? " hidden-photo" : "") }, box, info, el("div", { className: "acts" }, toggle, dl, del));
}

async function loadPeople() { people = (await call("/admin/participants")).participants; renderPeople(); }
function renderPeople() {
  const q = $("search").value.trim().toLowerCase();
  const rows = people.filter((p) => !q || p.name.toLowerCase().includes(q) || p.whatsapp.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "§"));
  $("people").tBodies[0].replaceChildren(...rows.map((p) => {
    const view = el("button", { type: "button", className: "link-button", textContent: "Ver fotos" });
    view.onclick = () => { participantFilter = p.id; switchTab("photos"); loadPhotos(); };
    const del = el("button", { type: "button", className: "link-button", textContent: "Excluir dados" });
    del.style.color = "var(--red)";
    del.onclick = async () => {
      if (!confirm(`Excluir DEFINITIVAMENTE ${p.name}, o WhatsApp e todas as ${p.photo_count} foto(s)? Esta ação não pode ser desfeita.`)) return;
      try { await call(`/admin/participants/${encodeURIComponent(p.id)}`, { method: "DELETE" }); await Promise.all([loadPeople(), loadStats(), loadPhotos()]); } catch (e) { alert(e.message); }
    };
    const wa = el("a", { href: "https://wa.me/55" + p.whatsapp.replace(/\D/g, ""), target: "_blank", rel: "noopener", textContent: p.whatsapp });
    return el("tr", {}, el("td", { textContent: p.name }), el("td", {}, wa), el("td", { textContent: fmt(p.created_at) }), el("td", { textContent: p.photo_count }), el("td", { textContent: p.missions.map(mTitle).join(", ") || "—" }), el("td", {}, view, el("br"), del));
  }));
}
$("search").addEventListener("input", renderPeople);
$("fMission").addEventListener("change", loadPhotos);
$("fStatus").addEventListener("change", loadPhotos);
$("reload").addEventListener("click", () => Promise.all([loadPhotos(), loadStats()]));
$("clearParticipant").addEventListener("click", () => { participantFilter = ""; loadPhotos(); });
function switchTab(tab) {
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  $("tab-photos").hidden = tab !== "photos"; $("tab-people").hidden = tab !== "people";
}
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

(async () => {
  try { const { admin } = await call("/admin/login"); if (admin) await showPanel(); else showLogin(); } catch { showLogin(); }
})();
