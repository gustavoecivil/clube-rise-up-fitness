import { json } from "../../_shared/auth.js";
import { MISSIONS } from "../../_shared/missions.js";
export async function onRequestGet({ env }) {
  const db = env.DB;
  const t = await db.prepare(`SELECT
      (SELECT COUNT(*) FROM participants) AS participants,
      (SELECT COUNT(*) FROM photos) AS photos,
      (SELECT COUNT(*) FROM photos WHERE status='published') AS published,
      (SELECT COUNT(*) FROM photos WHERE status='hidden') AS hidden,
      (SELECT COUNT(*) FROM photos WHERE mission_id IS NULL) AS spontaneous,
      (SELECT COALESCE(SUM(size_bytes),0) + COALESCE(SUM(preview_bytes),0) FROM photos) AS bytes,
      (SELECT COUNT(DISTINCT participant_id) FROM photos) AS active`).first();
  const byMission = (await db.prepare(`SELECT mission_id, COUNT(*) AS photos, COUNT(DISTINCT participant_id) AS people FROM photos WHERE mission_id IS NOT NULL GROUP BY mission_id`).all()).results || [];
  const byHour = (await db.prepare(`SELECT substr(created_at,1,13) AS hour, COUNT(*) AS photos FROM photos GROUP BY hour ORDER BY hour`).all()).results || [];
  const missions = MISSIONS.map((m) => {
    const r = byMission.find((x) => x.mission_id === m.id);
    return { id: m.id, number: m.number, title: m.title, photos: r?.photos || 0, people: r?.people || 0 };
  });
  return json({ totals: t, missions, byHour });
}
