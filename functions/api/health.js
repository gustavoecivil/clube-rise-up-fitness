import { json, backendReady } from "../_shared/auth.js";
export async function onRequestGet({ env }) {
  let database = false;
  if (env.DB) { try { await env.DB.prepare("SELECT COUNT(*) AS n FROM photos").first(); database = true; } catch {} }
  const ready = backendReady(env) && database;
  // Não revela detalhes de configuração ao público; apenas se está pronto.
  return json({ ready }, ready ? 200 : 503);
}
