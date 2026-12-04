// Convidado pode excluir definitivamente uma fotografia que ele mesmo enviou.
import { json, participantFrom } from "../../_shared/auth.js";
export async function onRequestDelete({ request, params, env }) {
  const me = await participantFrom(request, env);
  if (!me || !env.DB || !env.PHOTOS) return json({ error: "Acesso não autorizado." }, 401);
  const row = await env.DB.prepare("SELECT object_key, preview_key FROM photos WHERE id=? AND participant_id=?").bind(params.id, me.sub).first();
  if (!row) return json({ error: "Fotografia não encontrada." }, 404);
  await env.PHOTOS.delete([row.object_key, row.preview_key].filter(Boolean));
  await env.DB.prepare("DELETE FROM photos WHERE id=?").bind(params.id).run();
  return json({ ok: true });
}
