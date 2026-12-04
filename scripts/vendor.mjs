// Copia dependências de front-end (fontes e detector de rostos) para dentro de /memorias.
// Tudo é servido pelo próprio site: nenhuma chamada a CDN de terceiros durante a festa.
import { cpSync, mkdirSync } from "node:fs";
const nm = "node_modules";
mkdirSync("memorias/vendor/mediapipe", { recursive: true });
mkdirSync("memorias/assets/fonts", { recursive: true });
for (const f of ["vision_bundle.mjs"]) cpSync(`${nm}/@mediapipe/tasks-vision/${f}`, `memorias/vendor/mediapipe/${f}`);
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) cpSync(`${nm}/@mediapipe/tasks-vision/wasm/${f}`, `memorias/vendor/mediapipe/${f}`);
const fonts = {
  "cormorant-garamond-latin-400-normal.woff2": "@fontsource/cormorant-garamond",
  "cormorant-garamond-latin-400-italic.woff2": "@fontsource/cormorant-garamond",
  "cormorant-garamond-latin-600-italic.woff2": "@fontsource/cormorant-garamond",
  "montserrat-latin-400-normal.woff2": "@fontsource/montserrat",
  "montserrat-latin-600-normal.woff2": "@fontsource/montserrat",
  "montserrat-latin-700-normal.woff2": "@fontsource/montserrat",
};
for (const [f, pkg] of Object.entries(fonts)) cpSync(`${nm}/${pkg}/files/${f}`, `memorias/assets/fonts/${f}`);
console.log("vendor ok");
