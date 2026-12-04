// Monta a pasta dist/ publicada no Cloudflare Pages (projeto studio-rise-up).
// Mantém a página institucional da raiz intacta e publica o site da festa em /memorias/.
import { rmSync, mkdirSync, cpSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
cpSync("index.html", "dist/index.html");
cpSync("memorias", "dist/memorias", { recursive: true });
cpSync("_headers", "dist/_headers");
cpSync("_routes.json", "dist/_routes.json");
console.log("dist pronto");
