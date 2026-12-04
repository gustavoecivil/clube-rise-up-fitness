// Abre o Chromium para os testes. Usa o Google Chrome instalado (assinado) quando disponível.
import { chromium } from "playwright";
export async function launch() {
  const tries = [{ channel: "chrome" }, { channel: "msedge" }, {}];
  let last;
  for (const opt of tries) {
    try { return await chromium.launch({ headless: true, ...opt }); } catch (e) { last = e; }
  }
  throw last;
}
export const BASE = process.env.BASE_URL || "http://127.0.0.1:8788";
