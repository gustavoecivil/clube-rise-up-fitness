import { json, signToken, safeEqual, sessionCookie, clearCookie, adminFrom, ADMIN_COOKIE, ADMIN_TTL } from "../../_shared/auth.js";
const WINDOW_S = 15 * 60, MAX_ATTEMPTS = 8;

export async function onRequestGet({ request, env }) {
  return json({ admin: Boolean(await adminFrom(request, env)) });
}

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PIN || env.ADMIN_PIN.length < 6 || !env.SESSION_SECRET || !env.DB) return json({ error: "Acesso administrativo ainda não configurado." }, 503);
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("DELETE FROM login_attempts WHERE ts < ?").bind(now - WINDOW_S).run();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE key=? AND ts >= ?").bind(ip, now - WINDOW_S).first();
  if ((recent?.n || 0) >= MAX_ATTEMPTS) return json({ error: "Muitas tentativas. Aguarde 15 minutos e tente novamente." }, 429);
  let body; try { body = await request.json(); } catch { return json({ error: "Informe o código de acesso." }, 400); }
  const pin = String(body.pin || "");
  if (!(await safeEqual(pin, env.ADMIN_PIN))) {
    await env.DB.prepare("INSERT INTO login_attempts (key, ts) VALUES (?, ?)").bind(ip, now).run();
    return json({ error: "Código de acesso incorreto." }, 401);
  }
  await env.DB.prepare("DELETE FROM login_attempts WHERE key=?").bind(ip).run();
  const token = await signToken({ sub: "organizacao", role: "admin", exp: now + ADMIN_TTL }, env.SESSION_SECRET);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(request, ADMIN_COOKIE, token, ADMIN_TTL) });
}

export async function onRequestDelete({ request }) {
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie(request, ADMIN_COOKIE) });
}
