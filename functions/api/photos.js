// Álbum colaborativo: listagem (somente convidados cadastrados) e envio de fotografias.
// Cada requisição envia UMA fotografia (permite barra de progresso real e nova tentativa por foto).
import { json, participantFrom } from "../_shared/auth.js";
import { MISSION_IDS } from "../_shared/missions.js";
import { sniffImageType, EXT, LIMITS, firstName } from "../_shared/validate.js";

const PAGE = 48;

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Álbum em preparação." }, 503);
  const me = await participantFrom(request, env);
  if (!me) return json({ error: "Entre com seu nome e WhatsApp para ver o álbum." }, 401);
  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") || "all";
  const cursor = url.searchParams.get("cursor") || "";
  const where = ["p.status='published'"];
  const binds = [];
  if (filter === "missions") where.push("p.mission_id IS NOT NULL");
  else if (filter === "spontaneous") where.push("p.mission_id IS NULL");
  else if (filter === "mine") { where.push("p.participant_id=?"); binds.push(me.sub); }
  else if (filter.startsWith("m:") && MISSION_IDS.has(filter.slice(2))) { where.push("p.mission_id=?"); binds.push(filter.slice(2)); }
  if (cursor.includes("|")) {
    const [c, id] = cursor.split("|");
    where.push("(p.created_at < ? OR (p.created_at = ? AND p.id < ?))");
    binds.push(c, c, id);
  }
  const sql = `SELECT p.id, p.mission_id, p.created_at, p.width, p.height, p.preview_key IS NOT NULL AS has_preview,
      p.content_type, p.participant_id = ? AS mine, u.name
    FROM photos p JOIN participants u ON u.id = p.participant_id
    WHERE ${where.join(" AND ")} ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE + 1}`;
  const rows = (await env.DB.prepare(sql).bind(me.sub, ...binds).all()).results || [];
  const page = rows.slice(0, PAGE);
  const last = page[page.length - 1];
  const counts = await env.DB.prepare(`SELECT COUNT(*) AS total, SUM(mission_id IS NOT NULL) AS missions FROM photos WHERE status='published'`).first();
  return json({
    photos: page.map((r) => ({
      id: r.id, missionId: r.mission_id, createdAt: r.created_at, width: r.width, height: r.height,
      hasPreview: Boolean(r.has_preview), type: r.content_type, mine: Boolean(r.mine), author: firstName(r.name),
    })),
    nextCursor: rows.length > PAGE && last ? `${last.created_at}|${last.id}` : null,
    totals: { all: counts?.total || 0, missions: counts?.missions || 0 },
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.PHOTOS || !env.SESSION_SECRET) return json({ error: "O envio de fotografias está sendo preparado. Tente novamente em instantes." }, 503);
  const me = await participantFrom(request, env);
  if (!me) return json({ error: "Sua identificação expirou. Informe nome e WhatsApp novamente.", relogin: true }, 401);
  const participant = await env.DB.prepare("SELECT id FROM participants WHERE id=?").bind(me.sub).first();
  if (!participant) return json({ error: "Cadastro não encontrado. Informe nome e WhatsApp novamente.", relogin: true }, 401);

  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > LIMITS.MAX_ORIGINAL_BYTES + LIMITS.MAX_PREVIEW_BYTES + 64 * 1024)
    return json({ error: "Esta fotografia é grande demais (limite de 30 MB)." }, 413);

  let form;
  try { form = await request.formData(); } catch { return json({ error: "Não conseguimos ler a fotografia. Tente novamente." }, 400); }
  const photo = form.get("photo");
  if (!photo || typeof photo !== "object" || !("size" in photo)) return json({ error: "Escolha uma fotografia." }, 400);
  if (photo.size <= 0) return json({ error: "Arquivo vazio." }, 400);
  if (photo.size > LIMITS.MAX_ORIGINAL_BYTES) return json({ error: "Esta fotografia é grande demais (limite de 30 MB)." }, 413);
  const type = sniffImageType(new Uint8Array(await photo.slice(0, 32).arrayBuffer()));
  if (!type) return json({ error: "Formato não aceito. Envie uma fotografia (JPG, PNG, HEIC ou WebP)." }, 415);

  let preview = form.get("preview");
  if (preview && typeof preview === "object" && "size" in preview && preview.size > 0) {
    const ptype = sniffImageType(new Uint8Array(await preview.slice(0, 32).arrayBuffer()));
    if (ptype !== "image/jpeg" || preview.size > LIMITS.MAX_PREVIEW_BYTES) preview = null;
  } else preview = null;

  const missionRaw = String(form.get("missionId") || "");
  const missionId = MISSION_IDS.has(missionRaw) ? missionRaw : null;
  const dim = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n < 30000 ? n : null; };
  const width = dim(form.get("width")), height = dim(form.get("height"));

  const mine = await env.DB.prepare("SELECT COUNT(*) AS n FROM photos WHERE participant_id=?").bind(me.sub).first();
  if ((mine?.n || 0) >= LIMITS.MAX_PER_PARTICIPANT) return json({ error: `Você já enviou ${LIMITS.MAX_PER_PARTICIPANT} fotografias, o limite por convidado. Obrigado por participar tanto!` }, 429);
  const all = await env.DB.prepare("SELECT COUNT(*) AS n FROM photos").first();
  if ((all?.n || 0) >= LIMITS.MAX_TOTAL_PHOTOS) return json({ error: "O álbum atingiu o limite de fotografias. Procure a organização." }, 429);

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const objectKey = `originais/${me.sub}/${id}.${EXT[type]}`;
  const previewKey = preview ? `previas/${me.sub}/${id}.jpg` : null;
  const originalName = String(photo.name || "foto").slice(0, 120);

  await env.PHOTOS.put(objectKey, photo.stream(), {
    httpMetadata: { contentType: type },
    customMetadata: { participantId: me.sub, photoId: id },
  });
  try {
    if (preview) await env.PHOTOS.put(previewKey, preview.stream(), { httpMetadata: { contentType: "image/jpeg" } });
    await env.DB.prepare(`INSERT INTO photos (id,participant_id,mission_id,object_key,content_type,size_bytes,original_name,preview_key,preview_bytes,width,height,status,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,'published',?)`)
      .bind(id, me.sub, missionId, objectKey, type, photo.size, originalName, previewKey, preview ? preview.size : null, width, height, createdAt).run();
  } catch (err) {
    await env.PHOTOS.delete([objectKey, previewKey].filter(Boolean));
    throw err;
  }
  return json({ ok: true, photo: { id, missionId, createdAt } }, 201);
}
