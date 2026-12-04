import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWhatsapp, normalizeName, sniffImageType, csvCell, safeFilename, firstName } from "../../functions/_shared/validate.js";
import { signToken, verifyToken, safeEqual } from "../../functions/_shared/auth.js";
import { MISSIONS, missionTitle } from "../../functions/_shared/missions.js";

test("WhatsApp: formatos válidos com DDD", () => {
  for (const v of ["(31) 99999-1234", "31999991234", "+55 31 99999-1234", "5531999991234", "031 99999-1234", "(31) 3333-4444"]) {
    assert.ok(normalizeWhatsapp(v), v);
  }
  assert.deepEqual(normalizeWhatsapp("(31) 99876-5432"), { digits: "5531998765432", display: "(31) 99876-5432" });
  assert.equal(normalizeWhatsapp("31 3333-4444").display, "(31) 3333-4444");
});
test("WhatsApp: inválidos são recusados", () => {
  for (const v of ["", "123", "99999-1234", "(00) 99999-1234", "(31) 89999-1234", "(31) 99999-999", "(31) 99999-12345", "(31) 9999-9999", "(31) 999999999", "abc", "(10) 99999-1234"]) {
    assert.equal(normalizeWhatsapp(v), null, v);
  }
});
test("Nome: limpeza e limites", () => {
  assert.equal(normalizeName("  Ana   Souza "), "Ana Souza");
  assert.equal(normalizeName("<b>Ana</b>"), "bAna/b");
  assert.equal(normalizeName("A"), null);
  assert.equal(normalizeName("12345"), null);
  assert.equal(normalizeName("x".repeat(81)), null);
  assert.equal(firstName("Maria da Silva"), "Maria");
});
test("Assinatura real dos arquivos (não confia na extensão)", () => {
  const b = (...x) => new Uint8Array([...x, ...new Array(20).fill(0)]);
  assert.equal(sniffImageType(b(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
  assert.equal(sniffImageType(b(0x89, 0x50, 0x4e, 0x47)), "image/png");
  const enc = (s) => [...s].map((c) => c.charCodeAt(0));
  assert.equal(sniffImageType(new Uint8Array([...enc("RIFF"), 0, 0, 0, 0, ...enc("WEBP"), 0, 0])), "image/webp");
  assert.equal(sniffImageType(new Uint8Array([0, 0, 0, 24, ...enc("ftypheic"), 0, 0, 0, 0])), "image/heic");
  assert.equal(sniffImageType(new Uint8Array([0, 0, 0, 24, ...enc("ftypmif1"), 0, 0, 0, 0])), "image/heif");
  assert.equal(sniffImageType(new TextEncoder().encode("<html><script>alert(1)</script></html>")), null);
  assert.equal(sniffImageType(new TextEncoder().encode("GIF89a.........")), null);
});
test("CSV: aspas e proteção contra fórmulas", () => {
  assert.equal(csvCell('Ana "Bia"'), '"Ana ""Bia"""');
  assert.equal(csvCell("=HYPERLINK(1)"), "\"'=HYPERLINK(1)\"");
  assert.equal(csvCell("+5531"), "\"'+5531\"");
  assert.equal(safeFilename("../../etc/passwd", "x"), "etc_passwd");
});
test("Sessão: token assinado, expiração e adulteração", async () => {
  const secret = "s".repeat(40);
  const tok = await signToken({ sub: "a", role: "participant", exp: Date.now() / 1000 + 60 }, secret);
  assert.equal((await verifyToken(tok, secret)).sub, "a");
  assert.equal(await verifyToken(tok, "t".repeat(40)), null);
  const [body, sig] = tok.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "a", role: "admin", exp: 9e9 })).toString("base64url");
  assert.equal(await verifyToken(forged + "." + sig, secret), null);
  const old = await signToken({ sub: "a", role: "participant", exp: Date.now() / 1000 - 1 }, secret);
  assert.equal(await verifyToken(old, secret), null);
  await assert.rejects(signToken({}, "curto"));
  assert.equal(await safeEqual("abc123", "abc123"), true);
  assert.equal(await safeEqual("abc123", "abc124"), false);
});
test("Missões aprovadas preservadas", () => {
  assert.deepEqual(MISSIONS.slice(0, 3).map((m) => m.title), [
    "O sorriso mais contagiante da festa", "O brinde mais animado da noite", "Uma foto que represente pertencimento",
  ]);
  for (const m of MISSIONS) assert.ok(m.id && m.title && m.description && m.guidance);
  assert.equal(missionTitle(null), "Foto espontânea");
});
