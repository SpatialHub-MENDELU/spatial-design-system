// Generates components/game/vendor/ammo.js, an ES module with the WebAssembly build of ammo.js inside.
//
// aframe-physics-system needs the build of MozillaReality, which is not in npm. The .wasm file is
// embedded, because every bundler and dev server handles separate .wasm files differently.
//
// Usage: npm run ammo
import { writeFileSync } from "node:fs";

const COMMIT = "8bbc0ea";
const REPOSITORY = "https://raw.githubusercontent.com/MozillaReality/ammo.js";

const download = async (path) => {
  const response = await fetch(`${REPOSITORY}/${COMMIT}/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
};
const [script, wasm, license] = await Promise.all(["builds/ammo.wasm.js", "builds/ammo.wasm.wasm", "LICENSE"].map(download));

// The export for other module systems at the end of the file
const code = script.toString().replace(/if \(typeof exports === 'object'[\s\S]*$/, "");
if (code.length === script.length) throw new Error("The end of the file has changed");

writeFileSync(new URL("../../components/game/vendor/ammo.js", import.meta.url), `/*
ammo.js, https://github.com/MozillaReality/ammo.js/tree/${COMMIT}
Changed by scripts/ammo/generate.mjs of Spatial Design System: the WebAssembly is embedded and the
file is an ES module. Do not edit.

${license.toString().replace(/\n---[\s\S]*$/, "").trim()}
*/
/* eslint-disable */
${code}
const wasm = "${wasm.toString("base64")}";

export default (options) => {
  const wasmBinary = Uint8Array.from(atob(wasm), (character) => character.charCodeAt(0));
  // ammo.js writes to \`this\`, which is undefined in modules
  return Ammo.call({}, { wasmBinary, ...options });
};
`);
