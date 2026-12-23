// Grabbing a panel after touching a button in it (issue #70):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/70
//
// The page simulates a tracked hand: it moves a real hand collider and emits the
// pinch events, the collisions are detected by A-Frame. It reports OK/FAIL.
import "../../primitives/ar-button.js";
import "../../components/stretchable.js";
import "../../components/finger-touch.js";
import "../../components/ar/hand-grabbable-controls.js";

const app = document.getElementById("app");
const report = document.getElementById("report");

const scene = document.createElement("a-scene");
scene.innerHTML = `
  <a-entity camera position="0 1.6 0"></a-entity>
  <a-sky color="#dde3ea"></a-sky>
  <a-box id="panel" position="0 1.6 -1" width="0.6" height="0.4" depth="0.1" color="#33658A"
         grabbable stretchable>
    <a-ar-button id="button" content="Button" position="0 0 0.08" finger-touch></a-ar-button>
  </a-box>
  <a-box id="left" position="1 1.6 -1" width="0.2" height="0.2" depth="0.2" color="#efbf30" grabbable obb-collider></a-box>
  <a-box id="right" position="1.21 1.6 -1" width="0.2" height="0.2" depth="0.2" color="#9966cc" grabbable obb-collider></a-box>
  <a-entity id="hand" hand-grabbable-controls="hand: right"></a-entity>
`;
app.appendChild(scene);

const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const get = (id) => document.getElementById(id);

const FAR = [0, 1.6, 0.5];
const pinch = { position: new THREE.Vector3(), wristRotation: new THREE.Quaternion() };
const moveHand = async (x, y, z) => {
    get("hand").object3D.position.set(x, y, z);
    pinch.position.set(x, y, z);
    await wait(150); // let A-Frame detect the collisions
};
const worldPosition = (id) => new THREE.Vector3().setFromMatrixPosition(get(id).object3D.matrixWorld);

// Pinches, moves the hand by 20 cm and returns how far the element has moved
async function drag(id) {
    const hand = get("hand").object3D.position.clone();
    const before = worldPosition(id);
    get("hand").emit("pinchstarted", pinch, false);
    await moveHand(hand.x + 0.2, hand.y, hand.z);
    get("hand").emit("pinchended", pinch, false);
    await wait(100);
    return worldPosition(id).distanceTo(before);
}
async function reset() {
    await moveHand(...FAR);
    get("panel").object3D.position.set(0, 1.6, -1);
    get("panel").object3D.scale.set(1, 1, 1);
    await wait(150);
}
async function stretch() {
    const emit = (name, point) => document.dispatchEvent(new CustomEvent(name, { detail: { hand: get("hand"), pinchPointWorld: point } }));
    emit("hand-pinch-started", new THREE.Vector3(0.3, 1.8, -0.95));
    emit("hand-pinch-moved", new THREE.Vector3(0.4, 1.9, -0.92));
    emit("hand-pinch-ended");
    await wait(150);
}
// The finger comes from the front, touches the button, and slides off it to the
// side, while it stays in the panel
async function touchButton() {
    await moveHand(...FAR);
    events.length = 0;
    await moveHand(0, 1.6, worldPosition("button").z + 0.01);
    const isTouched = events.includes("button");
    await moveHand(0.27, 1.6, -0.94);
    return isTouched;
}

const events = [];

async function runChecks() {
    get("hand").addEventListener("obbcollisionstarted", (e) => events.push(e.detail.withEl.id));
    const isMoved = (distance) => Math.abs(distance - 0.2) < 0.01;

    await reset();
    await moveHand(0.27, 1.6, -0.94);
    check("the panel can be dragged", isMoved(await drag("panel")));

    await reset();
    await stretch();
    check("stretch works", get("panel").object3D.scale.x > 1.1);
    await moveHand(0.27, 1.6, -0.94);
    check("stretch -> drag", isMoved(await drag("panel")));

    await reset();
    check("the finger touches the button", await touchButton());
    check("touch the button -> drag", isMoved(await drag("panel")));

    await reset();
    await stretch();
    check("the finger touches the button of the stretched panel", await touchButton());
    check("stretch -> touch the button -> drag (#70)", isMoved(await drag("panel")));

    await reset();
    await touchButton();
    await moveHand(...FAR);
    check("nothing is dragged when the hand is out of the panel", (await drag("panel")) < 0.001);

    // Two grabbable objects touched at the same time
    await reset();
    await moveHand(1, 1.6, -1);
    await moveHand(1.105, 1.6, -1); // between the boxes, in both of them
    await moveHand(1.21, 1.6, -1);
    const distance = await drag("right");
    check("moving from one grabbable object to a neighbouring one drags the second one",
        isMoved(distance) && Math.abs(worldPosition("left").x - 1) < 0.001);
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
