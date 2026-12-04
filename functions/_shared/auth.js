// Sessões assinadas (HMAC-SHA256) em cookies HttpOnly. Nenhum segredo fica no código-fonte:
// SESSION_SECRET e ADMIN_PIN são configurados como secrets no Cloudflare Pages.
const encoder = new TextEncoder();
export const PARTICIPANT_COOKIE = "riseup_convidado";
export const ADMIN_COOKIE = "riseup_admin";
export const PARTICIPANT_TTL = 60 * 60 * 24 * 45; // 45 dias: cobre a festa e o pós-festa
export const ADMIN_TTL = 60 * 60 * 8;

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}
async function hmacKey(secret, usages) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, usages);
}
export async function signToken(payload, secret) {
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET ausente ou curto");
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await hmacKey(secret, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
  return body + "." + toBase64Url(sig);
}
export async function verifyToken(token, secret) {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  try {
    const key = await hmacKey(secret, ["verify"]);
    const ok = await crypto.subtle.verify("HMAC", key, fromBase64Url(parts[1]), encoder.encode(parts[0]));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    if (!payload.exp || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Comparação em tempo constante (evita ataques de temporização no PIN). */
export async function safeEqual(a, b) {
  const ha = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(String(a))));
  const hb = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(String(b))));
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

export function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return "";
}
export function sessionCookie(request, name, value, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
export function clearCookie(request, name) {
  return sessionCookie(request, name, "", 0);
}

export async function participantFrom(request, env) {
  const p = await verifyToken(readCookie(request, PARTICIPANT_COOKIE), env.SESSION_SECRET);
  return p?.role === "participant" ? p : null;
}
export async function adminFrom(request, env) {
  const p = await verifyToken(readCookie(request, ADMIN_COOKIE), env.SESSION_SECRET);
  return p?.role === "admin" ? p : null;
}

export function json(data, status = 200, extraHeaders = {}) {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else headers.set(k, v);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export function backendReady(env) {
  return Boolean(env.DB && env.PHOTOS && env.SESSION_SECRET && env.SESSION_SECRET.length >= 32 && env.ADMIN_PIN && env.ADMIN_PIN.length >= 6);
}
