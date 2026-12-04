// Monta dist-em-breve/: raiz institucional intacta + página "em breve" em /memorias/ (sem APIs).
// Usada apenas enquanto o site completo da festa não é aprovado.
import { rmSync, mkdirSync, cpSync } from "node:fs";
const out = "dist-em-breve";
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/memorias/assets/fonts`, { recursive: true });
cpSync("index.html", `${out}/index.html`);
cpSync("em-breve/memorias/index.html", `${out}/memorias/index.html`);
for (const f of ["logo-riseup.webp", "logo-riseup@2x.webp", "moldura-oficial.webp"]) cpSync(`memorias/assets/${f}`, `${out}/memorias/assets/${f}`);
for (const f of ["cormorant-garamond-latin-600-italic.woff2", "cormorant-garamond-latin-400-normal.woff2", "montserrat-latin-400-normal.woff2", "montserrat-latin-700-normal.woff2"]) cpSync(`memorias/assets/fonts/${f}`, `${out}/memorias/assets/fonts/${f}`);
cpSync("_headers", `${out}/_headers`);
console.log(out + " pronto");
