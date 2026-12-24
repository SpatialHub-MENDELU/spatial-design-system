// Moving by thumbsticks (`controller-movement`), also up and down with `fly`. The page checks it with
// simulated thumbsticks. In a headset, the left thumbstick moves, the right one rotates and flies.
import AFRAME from "aframe";
import "../../components/controllerMovement.js";
import "../../components/controllers.js";
import "../../components/autoXr.js";

const { THREE } = AFRAME;

const scene = document.createElement("a-scene");
scene.setAttribute("auto-xr", "autoEnter: false");
scene.innerHTML = `
  <a-entity id="rig" controllers>
    <a-camera look-controls="enabled: false" wasd-controls="enabled: false"></a-camera>
    <a-entity id="movement" controller-movement="fly: true; smoothing: 1"></a-entity>
  </a-entity>
  <a-plane rotation="-90 0 0" width="20" height="20" color="#7BC8A4"></a-plane>
  ${[1, 2, 3, 4].map((y) => `<a-box position="${y - 2.5} ${y} -4" width="0.8" height="0.2" depth="0.8" color="#33658A"></a-box>`).join("")}
  <a-sky color="#dde3ea"></a-sky>`;
document.getElementById("app").appendChild(scene);

const get = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition, detail = "") => results.push({ label: !condition && detail !== "" ? `${label}: ${detail}` : label, ok: !!condition });

const near = (a, b) => Math.abs(a - b) < 1e-3;
const rig = () => get("rig").object3D;
const component = () => get("movement").components["controller-movement"];
const set = (value) => get("movement").setAttribute("controller-movement", value);
const tick = (seconds = 1) => component().tick(0, seconds * 1000);
const stick = (side, x, y) => get(`${side}Hand`).emit("axismove", { axis: [0, 0, x, y] }, false);
function reset() {
    ["left", "right"].forEach((side) => stick(side, 0, 0));
    tick();
    rig().position.set(0, 0, 0);
    rig().rotation.set(0, 0, 0);
    rig().updateMatrixWorld(true);
}
// Holds a thumbstick for a second and tells where the rig got
function hold(side, x, y) {
    reset();
    stick(side, x, y);
    tick();
    return rig().position.clone();
}
const isAt = (position, x, y, z) => position.distanceTo(new THREE.Vector3(x, y, z)) < 1e-3;
const angle = () => THREE.MathUtils.radToDeg(rig().rotation.y);

async function runChecks() {
    scene.pause();
    tick();
    for (const mode of ["controller", "head"]) {
        set({ mode });
        let position = hold("left", 0, -1);
        check(`${mode}: forward`, isAt(position, 0, 0, -2), position.toArray());
        position = hold("left", 1, 0);
        check(`${mode}: right`, isAt(position, 2, 0, 0), position.toArray());
        const directionEl = mode === "head" ? scene.camera.el : get("leftHand");
        reset();
        stick("left", 0, -1);
        directionEl.object3D.rotation.set(0.5, Math.PI / 2, 0, "YXZ");
        directionEl.object3D.updateMatrixWorld(true);
        tick();
        check(`${mode}: the direction follows a turn while the thumbstick is held, and stays horizontal`, isAt(rig().position, -2, 0, 0), rig().position.toArray());
        directionEl.object3D.rotation.set(0, 0, 0);
        directionEl.object3D.updateMatrixWorld(true);
    }

    let position = hold("right", 0, -1);
    check("fly: up", isAt(position, 0, 2, 0) && Math.abs(angle()) < 1e-3, position.toArray());
    position = hold("right", 0, 1);
    check("fly: down", isAt(position, 0, -2, 0), position.toArray());
    position = hold("right", 0, 0.1);
    check("fly: dead zone", isAt(position, 0, 0, 0), position.toArray());
    position = hold("right", 1, 0.5);
    check("fly: rotating does not move up or down", isAt(position, 0, 0, 0) && Math.abs(angle() + 60) < 1e-3, `${position.toArray()}, ${angle()}°`);
    position = hold("right", 0.4, -1);
    check("fly: flying does not rotate", Math.abs(angle()) < 1e-3 && position.y > 1.9, `${position.toArray()}, ${angle()}°`);
    reset();
    stick("left", 0, -1);
    stick("right", 0, -1);
    tick();
    check("fly: together with walking", isAt(rig().position, 0, 2, -2), rig().position.toArray());
    set("flySpeed: 0.5");
    position = hold("right", 0, -1);
    check("flySpeed", isAt(position, 0, 0.5, 0), position.toArray());
    set("flySpeed: 0");

    set("fly: false");
    position = hold("right", 0.5, -1);
    check("without fly the thumbstick only rotates", isAt(position, 0, 0, 0) && Math.abs(angle() + 30) < 1e-3, `${position.toArray()}, ${angle()}°`);
    check("fly is off by default", AFRAME.components["controller-movement"].schema.fly.default === false);
    set("fly: true");

    reset();
    stick("right", 0, -1);
    get("rightHand").emit("controllerdisconnected", {}, false);
    tick();
    check("a disconnected controller stops the movement", isAt(rig().position, 0, 0, 0), rig().position.toArray());

    // Controllers are created again when their options change
    get("rig").setAttribute("controllers", "leftColor", "#ff0000");
    await wait(300);
    tick();
    position = hold("right", 0, -1);
    check("works with controllers created later", isAt(position, 0, 2, 0), position.toArray());
    reset();

    // The ray points where the device says, not where its grip does
    const { xrSession, frame } = scene;
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 4);
    scene.xrSession = { inputSources: [{ handedness: "right", gripSpace: "grip", targetRaySpace: "ray" }] };
    scene.frame = { getPose: (space, base) => (space === "ray" && base === "grip" ? { transform: { position: { x: 0, y: 0.01, z: -0.05 }, orientation: tilt } } : null) };
    get("rig").components.controllers.tick();
    Object.assign(scene, { xrSession, frame });
    const { origin, direction } = get("rightHand").getAttribute("raycaster");
    check("the ray is the one of the device", near(direction.y, -Math.SQRT1_2) && near(direction.z, -Math.SQRT1_2) && near(origin.z, -0.05), JSON.stringify({ origin, direction }));

    set("smoothing: 0.1");
    scene.play();
}

function showResults() {
    const failed = results.filter((r) => !r.ok).length;
    const line = (r) => `<span class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"}</span> ${r.label}`;
    document.getElementById("report").innerHTML =
        `<b class="${failed ? "fail" : "ok"}">${failed ? `FAIL (${failed}/${results.length})` : `OK (${results.length} checks)`}</b>\n${results.filter((r) => !r.ok).map(line).join("\n")}`
        + `<details><summary>${results.length - failed} passed</summary>${results.filter((r) => r.ok).map(line).join("\n")}</details>`;
    window.__result = { failed, results };
}

const start = () => setTimeout(() => runChecks().catch((error) => check(`error: ${error.stack}`, false)).then(showResults), 2000);
if (scene.hasLoaded) start();
else scene.addEventListener("loaded", start);
