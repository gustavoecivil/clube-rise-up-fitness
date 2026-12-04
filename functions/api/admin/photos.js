import { json } from "../../_shared/auth.js";
import { MISSION_IDS } from "../../_shared/missions.js";
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") || "all";
  const status = url.searchParams.get("status") || "";
  const where = [], binds = [];
  if (filter === "spontaneous") where.push("p.mission_id IS NULL");
  else if (filter === "missions") where.push("p.mission_id IS NOT NULL");
  else if (MISSION_IDS.has(filter)) { where.push("p.mission_id=?"); binds.push(filter); }
  if (status === "published" || status === "hidden") { where.push("p.status=?"); binds.push(status); }
  const participant = url.searchParams.get("participant");
  if (participant) { where.push("p.participant_id=?"); binds.push(participant); }
  const sql = `SELECT p.id, p.status, p.mission_id, p.content_type, p.size_bytes, p.created_at, p.original_name, p.participant_id, u.name, u.whatsapp
    FROM photos p JOIN participants u ON u.id=p.participant_id ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY p.created_at DESC LIMIT 1000`;
  const rows = (await env.DB.prepare(sql).bind(...binds).all()).results || [];
  return json({ photos: rows });
}
