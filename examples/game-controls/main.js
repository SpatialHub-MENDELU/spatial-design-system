// Controls of the game components: clicking with targetWalk in an embedded scene, events of
// sprinting, zoom of the camera, writing in text fields, and removing of the components.
//
// The page controls the characters and reports OK/FAIL in the overlay.
import "../../components/game/setup.js";
import "../../components/game/walk.js";
import "../../components/game/fly.js";
import "../../components/game/gameview.js";

const app = document.getElementById("app");
const report = document.getElementById("report");

const body = `ammo-body="type: dynamic; angularFactor: 0 0 0; mass: 20; activationState: disableDeactivation" ammo-shape="type: box; fit: manual; halfExtents: 0.3 0.3 0.3"`;
const box = (color) => `<a-box color="${color}" width="0.6" height="0.6" depth="0.6"></a-box>`;

app.innerHTML = `
  <a-scene embedded physics="driver: ammo" style="width: 100%; height: 100%">
    <a-sky color="#dde3ea"></a-sky>
    <a-entity id="camera" camera look-controls="enabled: false" position="0 6 10" rotation="-30 0 0"></a-entity>
    <a-box ammo-body="type: static" ammo-shape="type: box" position="0 -0.5 0" width="60" height="1" depth="60" color="#5b8c5a"></a-box>
    <a-entity id="target" ${body} position="0 0.4 0" walk="targetWalk: true; rotationSpeed: 450">${box("#e63946")}</a-entity>
    <a-entity id="walk" ${body} position="-12 0.4 0" walk="sprint: true">${box("#f4a261")}</a-entity>
    <a-entity id="fly" ${body} position="12 3 0" fly="sprint: true">${box("#457b9d")}</a-entity>
  </a-scene>
`;

const scene = document.querySelector("a-scene");
const get = (id) => document.getElementById(id);
const position = (id) => get(id).object3D.position;
const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const key = (type, name, target = document) => target.dispatchEvent(new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true }));
async function until(condition, ms = 6000) {
    const start = performance.now();
    while (!condition()) {
        if (performance.now() - start > ms) return false;
        await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return true;
}
// Position on the page of a place in the scene
function toPage(x, y, z) {
    const point = new AFRAME.THREE.Vector3(x, y, z).project(scene.camera);
    const canvas = scene.canvas.getBoundingClientRect();
    return { clientX: canvas.left + (point.x + 1) / 2 * canvas.width, clientY: canvas.top + (1 - point.y) / 2 * canvas.height };
}
const click = (place, target = scene.canvas) => target.dispatchEvent(new MouseEvent("click", { ...place, bubbles: true }));
const distance = (id, x, z) => Math.hypot(position(id).x - x, position(id).z - z);

async function runChecks() {
    const errors = [];
    window.addEventListener("error", (event) => errors.push(event.message));
    await until(() => ["target", "walk", "fly"].every((id) => get(id).body));
    await wait(500);

    // 1. targetWalk
    click(toPage(3, 0, 1));
    await until(() => distance("target", 3, 1) < 0.6);
    check("targetWalk: goes to the clicked place, also in a scene which does not fill the page", distance("target", 3, 1) < 0.6);
    let starts = 0;
    get("target").addEventListener("walk-move-start", () => starts++);
    const canvas = scene.canvas.getBoundingClientRect();
    get("camera").object3D.rotation.x = 0;
    await wait(100);
    click({ clientX: canvas.left + canvas.width / 2, clientY: canvas.top + 5 });
    check("targetWalk: nothing happens after a click on the sky", starts === 0);
    get("camera").object3D.rotation.x = -Math.PI / 6;
    await wait(100);
    click(toPage(-3, 0, 0), document.body);
    check("targetWalk: nothing happens after a click outside the scene", starts === 0);
    const { x, y, z } = position("target");
    click(toPage(x, y, z));
    check("targetWalk: a click on the character is a click on the ground behind it", starts === 1 && get("target").components.walk.targetPosition.y < 0.1);

    // 2. Changing of targetWalk
    get("target").setAttribute("walk", "targetWalk", false);
    await wait(100);
    const before = position("target").clone();
    key("keydown", "w");
    await wait(500);
    key("keyup", "w");
    check("targetWalk turned off: the character is controlled by the keys", position("target").distanceTo(before) > 0.5);
    get("target").setAttribute("walk", "targetWalk", true);
    key("keydown", "w");
    await wait(300);
    const stopped = position("target").clone();
    await wait(300);
    key("keyup", "w");
    check("targetWalk turned on again: the keys do not work", position("target").distanceTo(stopped) < 0.05);

    // 3. Sprinting
    for (const id of ["walk", "fly"]) {
        const events = [];
        get(id).addEventListener(`${id}-sprint-start`, (event) => events.push(event.detail.speed));
        get(id).addEventListener(`${id}-sprint-stop`, () => events.push("stop"));
        key("keydown", "a");
        key("keyup", "a");
        check(`${id}: no event of sprinting after another key`, events.length === 0);
        key("keydown", "w");
        key("keydown", "Shift");
        key("keydown", "Shift"); // repeated by the browser while it is held
        key("keyup", "Shift");
        key("keydown", "Shift");
        key("keyup", "w");
        key("keyup", "Shift");
        const speed = id === "walk" ? 6 : 10;
        check(`${id}: sprint-start and sprint-stop once for each sprint (${events})`, events.join() === `${speed},stop,${speed},stop`);
    }

    // 4. Text fields
    const input = document.createElement("input");
    document.body.appendChild(input);
    let moves = 0;
    const count = () => moves++;
    get("walk").addEventListener("walk-move-start", count);
    get("fly").addEventListener("fly-move-start", count);
    key("keydown", "w", input);
    check("writing in a text field does not move the characters", moves === 0);
    input.remove();

    // 5. Camera
    get("camera").setAttribute("game-view", "target: #walk; type: thirdPersonFixed; zoom: true; distance: 5; height: 5");
    await wait(100);
    const wheel = (place) => {
        const event = new WheelEvent("wheel", { ...place, deltaY: 100, bubbles: true, cancelable: true });
        document.body.dispatchEvent(event);
        return event.defaultPrevented;
    };
    const getDistance = () => get("camera").components["game-view"].data.distance;
    check("zoom: the page is not scrolled at the same time", wheel({ clientX: canvas.left + 50, clientY: canvas.top + 50 }) && getDistance() > 5);
    const zoomed = getDistance();
    check("zoom: the wheel outside the scene scrolls the page", !wheel({ clientX: 10, clientY: 10 }) && getDistance() === zoomed);

    get("camera").removeAttribute("game-view");
    get("camera").setAttribute("game-view", "type: fixed; position: 1 8 10; rotation: -35 0 0");
    await wait(100);
    const { position: place, rotation } = get("camera").object3D;
    check(`fixed: the camera is in the given position and rotation (${place.toArray()}, ${rotation.x})`, place.toArray().join() === "1,8,10" && Math.abs(rotation.x + 35 * Math.PI / 180) < 0.001);

    // 6. Removing
    get("camera").setAttribute("game-view", "type: thirdPersonFixed; target: #walk; zoom: true");
    get("camera").removeAttribute("game-view");
    check("removed game-view does not block scrolling", !wheel({ clientX: canvas.left + 50, clientY: canvas.top + 50 }));
    get("walk").removeAttribute("walk");
    get("fly").removeAttribute("fly");
    get("target").removeAttribute("walk");
    starts = 0;
    key("keydown", "w");
    key("keyup", "w");
    click(toPage(0, 0, 0));
    check("removed walk and fly do not react to keys and clicks", moves === 0 && starts === 0);

    get("walk").setAttribute("walk", "");
    get("fly").setAttribute("fly", "");
    key("keydown", "w");
    key("keyup", "w");
    check("they work after they are added again", moves === 2);
    check(`no errors ${errors.join()}`, errors.length === 0);
}
function showResults() {
    const failed = results.filter(r => !r.ok).length;
    report.innerHTML =
        `<b class="${failed ? "fail" : "ok"}">${failed ? `FAIL (${failed}/${results.length})` : `OK (${results.length} checks)`}</b>\n` +
        results.map(r => `<span class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"}</span> ${r.label}`).join("\n");
    window.__result = { failed, results };
}

const start = () => setTimeout(() => runChecks().then(showResults), 1000);
if (scene.hasLoaded) start();
else scene.addEventListener("loaded", start);
