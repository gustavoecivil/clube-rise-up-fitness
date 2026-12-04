// Dados do próprio convidado (nunca expõe o WhatsApp completo) e saída da sessão.
import { json, participantFrom, clearCookie, PARTICIPANT_COOKIE } from "../_shared/auth.js";

export async function onRequestGet({ request, env }) {
  const p = await participantFrom(request, env);
  if (!p || !env.DB) return json({ participant: null }, 200);
  const row = await env.DB.prepare("SELECT name FROM participants WHERE id=?").bind(p.sub).first();
  if (!row) return json({ participant: null }, 200, { "Set-Cookie": clearCookie(request, PARTICIPANT_COOKIE) });
  const photos = await env.DB.prepare("SELECT id, mission_id, status, created_at FROM photos WHERE participant_id=? ORDER BY created_at DESC").bind(p.sub).all();
  const list = photos.results || [];
  const missionsDone = [...new Set(list.filter((x) => x.mission_id).map((x) => x.mission_id))];
  return json({ participant: { name: row.name }, photos: list, missionsDone });
}

export async function onRequestDelete({ request }) {
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie(request, PARTICIPANT_COOKIE) });
}
