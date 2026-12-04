// Exportação dos participantes (nome e WhatsApp) em CSV compatível com Excel (UTF-8 com BOM, separador ;).
import { csvCell } from "../../_shared/validate.js";
import { missionTitle } from "../../_shared/missions.js";
export async function onRequestGet({ env }) {
  const rows = (await env.DB.prepare(`SELECT u.name, u.whatsapp, u.whatsapp_normalized, u.created_at,
      COUNT(p.id) AS photos, GROUP_CONCAT(DISTINCT p.mission_id) AS missions
    FROM participants u LEFT JOIN photos p ON p.participant_id=u.id GROUP BY u.id ORDER BY u.name COLLATE NOCASE`).all()).results || [];
  const fmt = (iso) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const lines = [["Nome", "WhatsApp", "WhatsApp (link)", "Cadastro", "Fotografias", "Missões cumpridas"].map(csvCell).join(";")];
  for (const r of rows) {
    const missions = (r.missions ? r.missions.split(",") : []).map(missionTitle).join(" | ");
    lines.push([r.name, r.whatsapp, "https://wa.me/" + r.whatsapp_normalized, fmt(r.created_at), r.photos, missions].map(csvCell).join(";"));
  }
  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="participantes-festa-natalina-riseup-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
