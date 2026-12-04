// Teste ponta a ponta com navegador real (Chrome) contra o servidor local (npm run dev).
// Cobre: cadastro, validação, missões, envio único e múltiplo, álbum, download do original,
// estúdio (5 opções, gorros, rostos preservados, moldura, Instagram), painel, CSV e segurança.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { devices } from "playwright";
import { launch, BASE } from "./browser.mjs";

const OUT = "tests/e2e/output";
mkdirSync(OUT, { recursive: true });
const PIN = (readFileSync(".dev.vars", "utf8").match(/ADMIN_PIN=(.+)/) || [])[1]?.trim();
const RUN = Date.now().toString().slice(-7);
const PHONE = `(31) 9${RUN.slice(0, 4)}-${RUN.slice(3, 7)}`;

let browser, guest, page, errors = [];
test.before(async () => {
  browser = await launch();
  guest = await browser.newContext({ ...devices[process.env.DEVICE || "Pixel 7"], acceptDownloads: true });
  page = await guest.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/401|404|Failed to load resource|^INFO: Created TensorFlow/.test(m.text())) errors.push(m.text()); });
});
test.after(async () => { await browser?.close(); });

test("1. Abertura do endereço do QR Code (/memorias/) sem PWA", async () => {
  const res = await page.goto(BASE + "/memorias/");
  assert.equal(res.status(), 200);
  await page.getByRole("heading", { name: /Faço parte/ }).waitFor();
  assert.equal(await page.locator('link[rel="manifest"]').count(), 0);
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations?.() || []).length), 0);
  const csp = res.headers()["content-security-policy"] || "";
  assert.match(csp, /frame-ancestors 'none'/);
  await page.screenshot({ path: `${OUT}/01-inicio.png`, fullPage: true });
});

test("2. Cadastro: validação de telefone e consentimento obrigatório", async () => {
  await page.getByRole("link", { name: "Participar agora" }).click();
  await page.locator("#regName").fill("Convidada Teste " + RUN);
  await page.locator("#regPhone").fill("3199");
  await page.getByRole("button", { name: "Entrar na festa" }).click();
  await assert.doesNotReject(page.locator("#err-whatsapp", { hasText: "DDD" }).waitFor());
  await page.locator("#err-consent", { hasText: "autorização" }).waitFor();
  // máscara automática
  await page.locator("#regPhone").fill("");
  await page.locator("#regPhone").pressSequentially(PHONE.replace(/\D/g, ""));
  assert.equal(await page.locator("#regPhone").inputValue(), PHONE);
  await page.locator("#regConsent").check();
  await page.screenshot({ path: `${OUT}/02-cadastro.png` });
  await page.getByRole("button", { name: "Entrar na festa" }).click();
  await page.getByRole("heading", { name: /suas missões/ }).waitFor();
  const cookies = await guest.cookies();
  const c = cookies.find((x) => x.name === "riseup_convidado");
  assert.ok(c && c.httpOnly, "sessão em cookie HttpOnly");
});

test("3. Missões aprovadas visíveis com nome, descrição, orientação e botões", async () => {
  for (const t of ["O sorriso mais contagiante da festa", "O brinde mais animado da noite", "Uma foto que represente pertencimento", "Foto espontânea"])
    await page.getByRole("heading", { name: t }).waitFor();
  assert.equal(await page.locator(".mission").count(), 4);
  assert.equal(await page.locator(".mission .guide").count(), 4);
  assert.equal(await page.locator(".mission input[capture]").count(), 4);
  await page.screenshot({ path: `${OUT}/03-missoes.png`, fullPage: true });
});

test("4. Envio de uma fotografia na Missão 2 (brinde)", async () => {
  const card = page.locator(".mission", { has: page.getByRole("heading", { name: "O brinde mais animado da noite" }) });
  await card.locator('input[type=file]:not([capture])').setInputFiles("tests/fixtures/grupo.jpg");
  await page.locator("#uploadSheet").waitFor();
  await page.screenshot({ path: `${OUT}/04-envio-selecionado.png` });
  await page.locator("#uploadSend").click();
  await page.locator("#uploadMessage", { hasText: "Foto enviada" }).waitFor({ timeout: 30000 });
  await page.screenshot({ path: `${OUT}/05-envio-ok.png` });
  await page.locator("#doneMore").click();
  await page.locator(".mission .done").first().waitFor();
  assert.match(await page.locator("#missionProgress").textContent(), /1 de 3/);
});

test("5. Envio de várias fotografias espontâneas + arquivo falso recusado", async () => {
  const card = page.locator(".mission.spontaneous");
  await card.locator('input[type=file]:not([capture])').setInputFiles(["tests/fixtures/pequena.jpg", "tests/fixtures/grupo.png", "tests/fixtures/falsa.jpg"]);
  await page.locator("#uploadSend").click();
  await page.locator("#uploadMessage", { hasText: "não foi" }).waitFor({ timeout: 30000 });
  assert.equal(await page.locator(".upload-item.ok").count(), 2);
  assert.equal(await page.locator(".upload-item.fail").count(), 1);
  assert.match(await page.locator(".upload-item.fail").textContent(), /Formato não aceito|não é uma fotografia/);
  await page.screenshot({ path: `${OUT}/06-envio-multiplo.png` });
  await page.locator("#uploadSheet .sheet-close button").click();
});

let photoId;
test("6. Álbum: grade, filtros, visualização individual, sem WhatsApp", async () => {
  await page.locator('.bottom-nav a[data-nav="album"]').click();
  await page.locator(".tile").first().waitFor();
  assert.ok(await page.locator(".tile").count() >= 3);
  await page.locator(".tile img.loaded").first().waitFor();
  assert.ok((await page.content()).indexOf(PHONE) === -1, "WhatsApp não aparece no álbum");
  const api = await page.evaluate(async () => (await fetch("/api/photos")).text());
  assert.ok(!/whatsapp|99999|participant_id/i.test(api), "API pública não expõe WhatsApp");
  await page.getByRole("tab", { name: "Missões" }).click();
  await page.locator(".tile .badge", { hasText: "Missão 2" }).first().waitFor();
  await page.getByRole("tab", { name: "Espontâneas" }).click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator(".tile .badge").count(), 0);
  await page.getByRole("tab", { name: "Todas" }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/07-album.png`, fullPage: true });
  await page.locator(".tile", { has: page.locator(".badge") }).first().click();
  await page.locator("#lightbox[open]").waitFor();
  photoId = (await page.locator("#lightboxDownload").getAttribute("href")).split("/")[3];
  await page.screenshot({ path: `${OUT}/08-foto-individual.png` });
});

test("7. Download do original idêntico ao arquivo enviado", async () => {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#lightboxDownload").click()]);
  const path = `${OUT}/original-baixado.jpg`;
  await dl.saveAs(path);
  assert.deepEqual(readFileSync(path), readFileSync("tests/fixtures/grupo.jpg"));
});

test("8. Estúdio: 5 opções, moldura oficial, gorros e rostos preservados", async () => {
  await page.locator("#lightboxStudio").click();
  await page.locator("#studioPanel").waitFor();
  await page.waitForFunction(() => window.riseupStudio?.state().detect === "done" || window.riseupStudio?.state().detect === "failed", null, { timeout: 60000 });
  const st = await page.evaluate(() => window.riseupStudio.state());
  console.log("rostos detectados:", st.faces?.length, "detecção:", st.detect);
  assert.equal(st.detect, "done", "detector de rostos carregou no navegador");
  assert.ok(st.faces.length >= 3, "detecta várias pessoas na foto de grupo");
  for (const [value, label] of [["classica", "Clássica"], ["papai-noel", "Papai Noel"], ["neve", "Neve"], ["luzes", "Luzes"], ["decoracao", "Decoração"]]) {
    await page.locator(`.options input[value="${value}"]`).check({ force: true });
    await page.waitForTimeout(400);
    const blob = await page.evaluate(async () => { const b = await window.riseupStudio.finalBlob(); const a = new Uint8Array(await b.arrayBuffer()); let s = ""; for (const x of a) s += String.fromCharCode(x); return btoa(s); });
    const buf = Buffer.from(blob, "base64");
    writeFileSync(`${OUT}/estudio-${value}.jpg`, buf);
    assert.equal(buf.readUInt16BE(0), 0xffd8, `${label}: JPEG válido`);
  }
  const s2 = await page.evaluate(() => window.riseupStudio.state());
  assert.equal(s2.hats.length, st.faces.length, "um gorro por rosto");
  const check = await page.evaluate(() => window.riseupStudio.facePixelsChanged());
  console.log("pixels alterados nos rostos:", JSON.stringify(check));
  for (const [effect, n] of Object.entries(check.changed)) assert.equal(n, 0, `${effect} não altera pixels dos rostos`);
  await page.screenshot({ path: `${OUT}/09-estudio.png`, fullPage: true });
});

test("9. Estúdio: ajuste manual do gorro (posição, tamanho, rotação)", async () => {
  await page.locator('.options input[value="papai-noel"]').check({ force: true });
  const before = (await page.evaluate(() => window.riseupStudio.state())).hats[0];
  await page.locator("#studioCanvas").scrollIntoViewIfNeeded();
  const box = await page.locator("#studioCanvas").boundingBox();
  const v = (await page.evaluate(() => window.riseupStudio.state())).view;
  const cx = box.x + ((67 + (before.x + Math.sin(before.angle) * before.width * 0.35 - v.sx) * v.scale) / 1080) * box.width;
  const cy = box.y + ((253 + (before.y - Math.cos(before.angle) * before.width * 0.35 - v.sy) * v.scale) / 1350) * box.height;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 20, cy + 10, { steps: 5 }); await page.mouse.up();
  await page.locator("#hatSize").fill("130");
  await page.locator("#hatRotate").fill("15");
  const after = (await page.evaluate(() => window.riseupStudio.state())).hats[0];
  assert.ok(after.x > before.x, "gorro movido");
  assert.ok(after.width > before.width, "gorro aumentado");
  assert.ok(Math.abs(after.angle - (15 * Math.PI) / 180) < 0.01, "gorro girado");
  await page.screenshot({ path: `${OUT}/10-gorro-ajustado.png` });
});

test("10. Estúdio: baixar imagem personalizada", async () => {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#downloadButton").click()]);
  assert.match(dl.suggestedFilename(), /riseup-festa-natalina-2026-papai-noel\.jpg/);
  await dl.saveAs(`${OUT}/personalizada-baixada.jpg`);
  assert.equal(readFileSync(`${OUT}/personalizada-baixada.jpg`).readUInt16BE(0), 0xffd8);
});

test("11. Segurança: APIs protegidas, CSRF, PIN e upload sem sessão", async () => {
  const anon = await browser.newContext();
  const p = await anon.newPage();
  await p.goto(BASE + "/memorias/");
  const r = await p.evaluate(async (id) => ({
    album: (await fetch("/api/photos")).status,
    image: (await fetch(`/api/photos/${id}/original`)).status,
    admin: (await fetch("/api/admin/participants")).status,
    csv: (await fetch("/api/admin/export.csv")).status,
    upload: (await fetch("/api/photos", { method: "POST", body: new FormData() })).status,
    badPin: (await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: "errado123" }) })).status,
  }), photoId);
  assert.deepEqual(r, { album: 401, image: 401, admin: 401, csv: 401, upload: 401, badPin: 401 });
  const csrf = await fetch(BASE + "/api/register", { method: "POST", headers: { Origin: "https://site-malicioso.example", "Content-Type": "application/json" }, body: "{}" });
  assert.equal(csrf.status, 403);
  await anon.close();
});

let admin, ap;
test("12. Painel: login, estatísticas, participantes e WhatsApp", async () => {
  assert.ok(PIN, "ADMIN_PIN em .dev.vars");
  admin = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  ap = await admin.newPage();
  await ap.goto(BASE + "/memorias/admin/");
  await ap.locator("#pin").fill(PIN);
  await ap.getByRole("button", { name: "Entrar" }).click();
  await ap.locator("#panel").waitFor();
  await ap.locator(".stat").first().waitFor();
  assert.match(await ap.locator("#missionTable").textContent(), /Missão 2 — O brinde mais animado da noite\s*11/);
  await ap.getByRole("tab", { name: "Participantes" }).click();
  await ap.locator("#people td", { hasText: PHONE }).waitFor();
  await ap.screenshot({ path: `${OUT}/11-painel-participantes.png`, fullPage: true });
  await ap.getByRole("tab", { name: "Fotografias" }).click();
  await ap.locator(".admin-photo").first().waitFor();
  await ap.screenshot({ path: `${OUT}/12-painel-fotos.png`, fullPage: true });
});

test("13. Painel: exportação CSV dos contatos", async () => {
  await ap.getByRole("tab", { name: "Participantes" }).click();
  const [dl] = await Promise.all([ap.waitForEvent("download"), ap.locator("#exportCsv").click()]);
  const csv = readFileSync(await dl.path(), "utf8");
  assert.ok(csv.startsWith("﻿"), "UTF-8 com BOM (Excel)");
  assert.match(csv, /"Nome";"WhatsApp"/);
  assert.ok(csv.includes(PHONE) && csv.includes("Convidada Teste " + RUN));
  assert.match(csv, /Missão 2 — O brinde mais animado da noite/);
});

test("14. Moderação: ocultar some do álbum; excluir remove de vez", async () => {
  await ap.getByRole("tab", { name: "Fotografias" }).click();
  const card = ap.locator(".admin-photo", { has: ap.locator(`a[href*="${photoId}"]`) });
  await card.getByRole("button", { name: "Ocultar" }).click();
  await ap.locator(".admin-photo.hidden-photo").first().waitFor();
  const st = await page.evaluate(async (id) => (await fetch(`/api/photos/${id}/preview`)).status, photoId);
  // a própria autora ainda vê; outro convidado não
  assert.equal(st, 200);
  const other = await browser.newContext(); const op = await other.newPage();
  await op.goto(BASE + "/memorias/");
  await op.evaluate(async () => fetch("/api/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Outro Convidado", whatsapp: "(31) 98888-7777", consentAlbum: true }) }));
  const seen = await op.evaluate(async (id) => ({ list: (await (await fetch("/api/photos")).json()).photos.some((p) => p.id === id), img: (await fetch(`/api/photos/${id}/preview`)).status }), photoId);
  assert.deepEqual(seen, { list: false, img: 404 });
  ap.once("dialog", (d) => d.accept());
  await ap.locator(".admin-photo", { has: ap.locator(`a[href*="${photoId}"]`) }).getByRole("button", { name: "Excluir" }).click();
  await ap.waitForTimeout(800);
  assert.equal(await ap.locator(`a[href*="${photoId}"]`).count(), 0);
  await other.close();
});

test("15. Sem erros de JavaScript durante o fluxo", () => {
  assert.deepEqual(errors, []);
});
