// Middleware das APIs: cabeçalhos de segurança, bloqueio de requisições de outros sites (CSRF)
// e tratamento uniforme de erros.
import { json } from "../_shared/auth.js";

export async function onRequest({ request, next }) {
  const method = request.method.toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const origin = request.headers.get("Origin");
    const self = new URL(request.url).origin;
    if (origin && origin !== self) return json({ error: "Origem não permitida." }, 403);
    const site = request.headers.get("Sec-Fetch-Site");
    if (site && !["same-origin", "none"].includes(site)) return json({ error: "Origem não permitida." }, 403);
  }
  let response;
  try {
    response = await next();
  } catch (err) {
    console.error("api_error", request.method, new URL(request.url).pathname, err && err.stack || err);
    response = json({ error: "Algo não saiu como esperado. Tente novamente em instantes." }, 500);
  }
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "same-origin");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
