// Entrega de imagens do R2 privado: apenas para convidados cadastrados (publicadas) ou organização (todas).
import { json, participantFrom, adminFrom } from "./auth.js";
import { safeFilename, EXT } from "./validate.js";

export async function servePhoto({ request, params, env }, variant) {
  if (!env.DB || !env.PHOTOS) return json({ error: "Álbum indisponível." }, 503);
  const admin = await adminFrom(request, env);
  const guest = admin ? null : await participantFrom(request, env);
  if (!admin && !guest) return new Response("Acesso restrito aos convidados.", { status: 401 });
  const row = await env.DB.prepare("SELECT object_key, preview_key, content_type, status, original_name, participant_id FROM photos WHERE id=?").bind(params.id).first();
  if (!row || (!admin && row.status !== "published" && row.participant_id !== guest.sub)) return new Response("Fotografia não encontrada.", { status: 404 });
  const usePreview = variant === "preview" && row.preview_key;
  const key = usePreview ? row.preview_key : row.object_key;
  const object = await env.PHOTOS.get(key);
  if (!object) return new Response("Arquivo não encontrado.", { status: 404 });
  const headers = new Headers();
  headers.set("Content-Type", usePreview ? "image/jpeg" : row.content_type);
  headers.set("Cache-Control", "private, max-age=86400");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  if (object.httpEtag) headers.set("ETag", object.httpEtag);
  if (variant === "download") {
    const name = safeFilename(String(row.original_name || "").replace(/\.[^.]+$/, ""), "festa-natalina-riseup") + "." + (EXT[row.content_type] || "jpg");
    headers.set("Content-Disposition", `attachment; filename="riseup-${name}"`);
  } else headers.set("Content-Disposition", "inline");
  return new Response(object.body, { headers });
}
