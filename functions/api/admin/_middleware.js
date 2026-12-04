// Todas as rotas /api/admin/* exigem sessão administrativa, exceto o login.
import { json, adminFrom } from "../../_shared/auth.js";
export async function onRequest(ctx) {
  const path = new URL(ctx.request.url).pathname;
  if (path === "/api/admin/login") return ctx.next();
  if (!ctx.env.DB) return json({ error: "Banco de dados indisponível." }, 503);
  if (!(await adminFrom(ctx.request, ctx.env))) return json({ error: "Acesso não autorizado." }, 401);
  return ctx.next();
}
