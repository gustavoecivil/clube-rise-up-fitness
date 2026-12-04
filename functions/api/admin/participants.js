import { json } from "../../_shared/auth.js";
export async function onRequestGet({ env }) {
  const rows = (await env.DB.prepare(`SELECT u.id, u.name, u.whatsapp, u.created_at, u.consent_at,
      COUNT(p.id) AS photo_count,
      GROUP_CONCAT(DISTINCT p.mission_id) AS missions
    FROM participants u LEFT JOIN photos p ON p.participant_id=u.id
    GROUP BY u.id ORDER BY u.created_at DESC LIMIT 5000`).all()).results || [];
  return json({ participants: rows.map((r) => ({ ...r, missions: r.missions ? r.missions.split(",") : [] })) });
}
