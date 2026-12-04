// Cadastro: apenas nome e WhatsApp (com DDD) + consentimento explícito.
// Se o WhatsApp já existir, a pessoa é reconhecida (ex.: trocou de celular) e o nome é atualizado.
import { json, signToken, sessionCookie, PARTICIPANT_COOKIE, PARTICIPANT_TTL } from "../_shared/auth.js";
import { normalizeWhatsapp, normalizeName } from "../_shared/validate.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.SESSION_SECRET) return json({ error: "O cadastro está sendo preparado. Tente novamente em alguns minutos." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Dados inválidos." }, 400); }
  const name = normalizeName(body.name);
  if (!name) return json({ error: "Informe seu nome (entre 2 e 80 letras).", field: "name" }, 400);
  const phone = normalizeWhatsapp(body.whatsapp);
  if (!phone) return json({ error: "Informe um WhatsApp válido com DDD. Exemplo: (31) 99999-9999.", field: "whatsapp" }, 400);
  if (body.consentAlbum !== true) return json({ error: "Para participar, marque a autorização de uso das fotografias.", field: "consent" }, 400);

  const now = new Date().toISOString();
  const existing = await env.DB.prepare("SELECT id FROM participants WHERE whatsapp_normalized=?").bind(phone.digits).first();
  let id;
  if (existing) {
    id = existing.id;
    await env.DB.prepare("UPDATE participants SET name=?, whatsapp=?, consent_album=1, consent_at=?, updated_at=? WHERE id=?")
      .bind(name, phone.display, now, now, id).run();
  } else {
    id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO participants (id,name,whatsapp,whatsapp_normalized,consent_album,consent_at,created_at,updated_at) VALUES (?,?,?,?,1,?,?,?)")
      .bind(id, name, phone.display, phone.digits, now, now, now).run();
  }
  const token = await signToken({ sub: id, role: "participant", exp: Math.floor(Date.now() / 1000) + PARTICIPANT_TTL }, env.SESSION_SECRET);
  return json({ participant: { name } , returning: Boolean(existing) }, existing ? 200 : 201,
    { "Set-Cookie": sessionCookie(request, PARTICIPANT_COOKIE, token, PARTICIPANT_TTL) });
}
