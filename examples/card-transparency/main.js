// Transparent cards in front of other cards (issue #117):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/117
//
// The translucent cards come first in the scene, which used to hide every other
// card behind them. On load, the page renders the scene, reads pixels back and
// reports OK/FAIL in the overlay.
import "../../primitives/ar-card.js";

const app = document.getElementById("app");
const report = document.getElementById("report");

const image = (alpha) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = `rgba(0, 0, 255, ${alpha})`;
    ctx.fillRect(0, 0, 64, 64);
    return canvas.toDataURL("image/png");
};

const scene = document.createElement("a-scene");
scene.innerHTML = `
  <a-entity camera position="0 1.6 0"></a-entity>

  <!-- front cards, declared before the things they cover -->
  <a-ar-card id="front-plain" position="-1.8 2.2 -2.5" color="#ffffff" opacity="0.5" title="Front"></a-ar-card>
  <a-ar-card id="front-image" position="0 2.2 -2.5" color="#ffffff" opacity="0.5" title="Front"></a-ar-card>
  <a-ar-card id="front-translucent" position="1.8 2.2 -2.5" color="#ffffff" opacity="0.5" title="Front"></a-ar-card>
  <a-ar-card id="front-opaque" position="-1.8 1.2 -2.5" color="#ffffff" title="Front"></a-ar-card>
  <a-ar-card id="front-outlined" position="0 1.2 -2.5" color="#ffffff" opacity="0.5" outlined="true" title="Front"></a-ar-card>
  <a-ar-card id="front-alpha-image" position="1.8 1.2 -2.5" color="#ffffff" image="${image(0.5)}" title="Front"></a-ar-card>

  <!-- back cards -->
  <a-ar-card position="-1.8 2.2 -2.8" color="#ff0000" content="Back"></a-ar-card>
  <a-ar-card position="0 2.2 -2.8" color="#ffffff" image="${image(1)}" content="Back"></a-ar-card>
  <a-ar-card position="1.8 2.2 -2.8" color="#ff0000" opacity="0.9" content="Back"></a-ar-card>
  <a-ar-card position="-1.8 1.2 -2.8" color="#ff0000" content="Back"></a-ar-card>
  <a-ar-card position="0 1.2 -2.8" color="#ff0000" content="Back"></a-ar-card>
  <a-ar-card position="1.8 1.2 -2.8" color="#ff0000" content="Back"></a-ar-card>
  <a-sky color="#00ff00"></a-sky>
`;
app.appendChild(scene);

const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Color of the card's empty lower part
function pixel(id) {
    const renderer = scene.renderer;
    renderer.render(scene.object3D, scene.camera);
    const p = document.getElementById(id).object3D.localToWorld(new THREE.Vector3(0.3, -0.13, 0.01)).project(scene.camera);
    const gl = renderer.getContext();
    const out = new Uint8Array(4);
    gl.readPixels(
        Math.round(((p.x + 1) / 2) * gl.drawingBufferWidth),
        Math.round(((p.y + 1) / 2) * gl.drawingBufferHeight),
        1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return [...out].slice(0, 3);
}
const isMix = ([r, g, b], channel) => {
    // white (front) blended with a red or blue back card, no green sky
    const c = { r, g, b };
    return c[channel] > 200 && c.g > 60 && c.g < 230 && Math.abs(c.g - (channel === "r" ? b : r)) < 25;
};

async function runChecks() {
    const seen = {};
    const test = (label, id, fn) => {
        seen[id] = pixel(id);
        check(`${label} rgb(${seen[id]})`, fn(seen[id]));
    };
    test("translucent card blends with the opaque card behind", "front-plain", c => isMix(c, "r"));
    test("translucent card blends with the image card behind", "front-image", c => isMix(c, "b"));
    test("translucent card does not hide a translucent card behind", "front-translucent", c => c[0] > 200 && c[1] < 230 && c[2] < 230 && c[1] - c[2] < 60);
    test("opaque card hides the card behind", "front-opaque", c => c.every(v => v > 250));
    test("outlined translucent card blends with the card behind", "front-outlined", c => isMix(c, "r"));
    test("image with an alpha channel stays see-through", "front-alpha-image", ([r, g, b]) => r > 60 && b > 60 && g < 60);

    // Changing the opacity at runtime
    const plain = document.getElementById("front-plain");
    const opaque = document.getElementById("front-opaque");
    plain.setAttribute("opacity", 1);
    opaque.setAttribute("opacity", 0.5);
    await wait(100);
    test("opacity 0.5 -> 1 makes the card opaque", "front-plain", c => c.every(v => v > 250));
    test("opacity 1 -> 0.5 makes the card see-through", "front-opaque", c => isMix(c, "r"));
    plain.setAttribute("opacity", 0.5);
    opaque.setAttribute("opacity", 1);
    await wait(100);
    test("...and back", "front-opaque", c => c.every(v => v > 250));

    const failed = results.filter(r => !r.ok).length;
    report.innerHTML =
        `<b class="${failed ? "fail" : "ok"}">${failed ? `FAIL (${failed}/${results.length})` : `OK (${results.length} checks)`}</b>\n` +
        results.map(r => `<span class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"}</span> ${r.label}`).join("\n");
    window.__result = { failed, results };
}

const start = () => setTimeout(runChecks, 2500); // texts and images load asynchronously
if (scene.hasLoaded) start();
else scene.addEventListener("loaded", start);
