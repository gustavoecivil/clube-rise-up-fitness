// Validações puras (testadas em tests/unit).

/** Normaliza WhatsApp brasileiro. Retorna { digits, display } ou null se inválido.
 *  Aceita: (31) 99999-9999, 31999999999, +55 31 99999-9999, 3133334444 (fixo).
 */
export function normalizeWhatsapp(input) {
  let d = String(input ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1); // 0 31 ...
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99 || d[1] === "0") return null; // DDDs válidos: 11–99, sem 0 no 2º dígito
  const local = d.slice(2);
  if (local.length === 9 && local[0] !== "9") return null; // celular começa com 9
  if (local.length === 8 && !/[2-5]/.test(local[0])) return null; // fixo começa com 2–5
  if (/^(\d)\1+$/.test(local)) return null; // 999999999, 000000000…
  const display = local.length === 9
    ? `(${d.slice(0, 2)}) ${local.slice(0, 5)}-${local.slice(5)}`
    : `(${d.slice(0, 2)}) ${local.slice(0, 4)}-${local.slice(4)}`;
  return { digits: "55" + d, display };
}

export function normalizeName(input) {
  const name = String(input ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) return null;
  if (!/\p{L}/u.test(name)) return null;
  return name;
}

export function firstName(name) {
  return String(name || "").split(" ")[0].slice(0, 30);
}

/** Identifica o tipo real da imagem pelos bytes iniciais (não confia no nome nem no MIME do navegador). */
export function sniffImageType(bytes) {
  const b = bytes;
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (["heic", "heix", "heim", "heis", "hevc", "hevx"].includes(brand)) return "image/heic";
    if (["mif1", "msf1"].includes(brand)) return "image/heif";
    if (brand === "avif" || brand === "avis") return "image/avif";
  }
  return null;
}

export const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif" };

export const LIMITS = {
  MAX_ORIGINAL_BYTES: 30 * 1024 * 1024, // fotos de celulares modernos cabem com folga
  MAX_PREVIEW_BYTES: 3 * 1024 * 1024,
  MAX_PER_PARTICIPANT: 80,
  MAX_TOTAL_PHOTOS: 5000,
};

/** Nome de arquivo seguro para Content-Disposition. */
export function safeFilename(name, fallback) {
  const base = String(name || "").normalize("NFKD").replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80);
  return base || fallback;
}

/** Escapa valores para CSV (inclui proteção contra fórmulas no Excel). */
export function csvCell(value) {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
