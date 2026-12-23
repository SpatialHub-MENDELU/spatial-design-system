// Rating stars with every input method (issue #140):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/140
//
// On load, the page clicks the stars with every simulated device and reports OK/FAIL in the overlay.
// The stars can also be tapped or clicked manually.
import AFRAME from "aframe";
import { simulateDevices } from "../interaction/devices.js";
import "../../components/interaction.js";
import "../../components/controllers.js";
import "../../components/ar/hands.js";
import "../../primitives/ar-ratings.js";

const { THREE } = AFRAME;
const app = document.getElementById("app");
const report = document.getElementById("report");

const scene = document.createElement("a-scene");
scene.setAttribute("interaction", "");
scene.innerHTML = `
  <a-entity id="rig" controllers hands>
    <a-entity camera position="0 1.6 0"></a-entity>
  </a-entity>
  <sds-ratings id="flat" value="0" size="large" position="0 2.1 -1.5"></sds-ratings>
  <sds-ratings id="rotated" value="0" size="large" position="0 1.6 -1.5" rotation="0 35 20" scale="0.8 0.8 0.8"></sds-ratings>
  <sds-ratings id="readonly" value="2" size="large" readonly="true" position="0 1.3 -1.5"></sds-ratings>
  <a-sky color="#dde3ea"></a-sky>
`;
app.appendChild(scene);

const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const errors = [];
window.addEventListener("error", (e) => errors.push(e.message));

const get = (id) => document.getElementById(id);
const value = (id) => get(id).getAttribute("ratings").value;
const starWorld = (id, index) => {
    const star = get(id).components.ratings.stars[index];
    star.updateWorldMatrix(true, false);
    return star.getWorldPosition(new THREE.Vector3());
};
async function runChecks() {
    scene.renderer.xr.getReferenceSpace = () => ({});
    scene.pause();
    const { DEVICES, click, useDevice } = simulateDevices(scene);
    const changes = [];
    scene.addEventListener("rating-changed", (e) => changes.push(e.detail.value));

    for (const name of Object.keys(DEVICES)) {
        await useDevice(name, async (device) => {
            for (const id of ["flat", "rotated"]) {
                changes.length = 0;
                for (const i of [0, 2, 4]) {
                    click(device, starWorld(id, i));
                    check(`${name}: star ${i + 1} of "${id}" sets ${i + 1}`, value(id) === i + 1);
                }
                check(`${name}: "${id}" emits rating-changed once per click`, changes.join() === "1,3,5");
                click(device, starWorld(id, 4));
                check(`${name}: the selected star of "${id}" clears the rating`, value(id) === 0);
            }
            click(device, starWorld("readonly", 4));
            check(`${name}: readonly rating does not change`, value("readonly") === 2);
        });
    }
    delete scene.renderer.xr.getReferenceSpace;
    scene.play();

    // Third-party clicks that carry no position
    const before = value("flat");
    get("flat").emit("click");
    get("flat").emit("click", { source: "custom" });
    check("click without a position is ignored", value("flat") === before);
    await wait(50);
    check(`no uncaught errors${errors.length ? `: ${errors[0]}` : ""}`, errors.length === 0);

    const failed = results.filter(r => !r.ok).length;
    report.innerHTML =
        `<b class="${failed ? "fail" : "ok"}">${failed ? `FAIL (${failed}/${results.length})` : `OK (${results.length} checks)`}</b>\n` +
        results.map(r => `<span class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"}</span> ${r.label}`).join("\n");
    window.__result = { failed, results };
}

const start = () => setTimeout(runChecks, 1500);
if (scene.hasLoaded) start();
else scene.addEventListener("loaded", start);
