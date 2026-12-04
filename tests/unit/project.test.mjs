// Garante as decisões de arquitetura: site sem PWA, endereço /memorias/ e moldura oficial.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const front = walk("memorias").filter((f) => /\.(html|js|css)$/.test(f) && !f.includes("vendor"));

test("Sem PWA: nenhum manifest, service worker ou convite de instalação", () => {
  assert.ok(!existsSync("memorias/manifest.webmanifest"));
  assert.ok(!existsSync("memorias/sw.js"));
  for (const f of front) {
    const s = readFileSync(f, "utf8");
    assert.ok(!/rel=["']manifest/.test(s), f);
    assert.ok(!/serviceWorker\.register/.test(s), f);
    assert.ok(!/beforeinstallprompt|Instalar aplicativo|tela inicial/i.test(s), f);
  }
});
test("Endereço impresso preservado: /memorias/ e projeto studio-rise-up", () => {
  assert.ok(existsSync("memorias/index.html"));
  assert.match(readFileSync("wrangler.toml", "utf8"), /name = "studio-rise-up"/);
  const routes = JSON.parse(readFileSync("_routes.json", "utf8"));
  assert.deepEqual(routes.include, ["/api/*"]);
});
test("Moldura oficial: 1080×1350 e frase obrigatória no site", () => {
  const png = readFileSync("memorias/assets/moldura-oficial.png");
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1350);
  const html = readFileSync("memorias/index.html", "utf8");
  assert.match(html, /Faço parte<br><em>dessa história/);
  assert.match(html, /@studioriseup/);
  for (const f of front) assert.ok(!/Eu fiz parte|Memórias com propósito|Movimento com propósito/.test(readFileSync(f, "utf8")), f);
});
test("Nenhum segredo no código-fonte", () => {
  for (const f of [...front, ...walk("functions")]) {
    const s = readFileSync(f, "utf8");
    assert.ok(!/ADMIN_PIN\s*=\s*["'][^"']+["']|SESSION_SECRET\s*=\s*["'][^"']+["']/.test(s), f);
  }
  assert.match(readFileSync(".gitignore", "utf8"), /\.dev\.vars/);
});
