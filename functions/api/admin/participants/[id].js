// Exclusão definitiva de um participante a pedido (dados + todas as fotografias no R2).
import { json } from "../../../_shared/auth.js";
export async function onRequestDelete({ params, env }) {
  const p = await env.DB.prepare("SELECT id FROM participants WHERE id=?").bind(params.id).first();
  if (!p) return json({ error: "Participante não encontrado." }, 404);
  const rows = (await env.DB.prepare("SELECT object_key, preview_key FROM photos WHERE participant_id=?").bind(params.id).all()).results || [];
  const keys = rows.flatMap((r) => [r.object_key, r.preview_key]).filter(Boolean);
  for (let i = 0; i < keys.length; i += 900) await env.PHOTOS.delete(keys.slice(i, i + 900));
  await env.DB.batch([
    env.DB.prepare("DELETE FROM photos WHERE participant_id=?").bind(params.id),
    env.DB.prepare("DELETE FROM participants WHERE id=?").bind(params.id),
  ]);
  return json({ ok: true, removedPhotos: rows.length });
}
