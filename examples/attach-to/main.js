// Keeping an element at a controller or a hand (`attach-to`). The page checks it with simulated
// devices. In a headset, the panel is at the right hand and the cube at the left one.
import AFRAME from "aframe";
import { simulateDevices } from "../interaction/devices.js";
import "../../components/interaction.js";
import "../../components/attachTo.js";
import "../../components/autoXr.js";
import "../../components/controllers.js";
import "../../components/ar/hands.js";
import "../../primitives/ar-button.js";

const { THREE } = AFRAME;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

const scene = document.createElement("a-scene");
scene.setAttribute("interaction", "");
scene.setAttribute("auto-xr", "autoEnter: false");
scene.innerHTML = `
  <a-entity id="rig" controllers hands>
    <a-entity camera look-controls position="0 1.6 0"></a-entity>
  </a-entity>
  <a-box id="cube" attach-to="side: left; offset: 0 0.1 0" width="0.05" height="0.05" depth="0.05" color="#ED7046"></a-box>
  <a-entity id="panel" attach-to="side: right; offset: 0.1 0.05 -0.1; rotation: 0 90 0"
            geometry="primitive: plane; width: 0.25; height: 0.15" material="color: #33658A; side: double">
    <sds-button id="button" content="Button" scale="0.3 0.3 0.3" position="0 0 0.01"></sds-button>
  </a-entity>
  <a-entity id="facing" attach-to="faceCamera: true" geometry="primitive: plane; width: 0.05; height: 0.05"></a-entity>
  <a-entity position="1 1 1" rotation="0 90 0" scale="2 2 2">
    <a-box id="nested" attach-to="offset: 0 0 -0.2" width="0.02" height="0.02" depth="0.02"></a-box>
  </a-entity>
  <a-box id="hand" attach-to="sources: hand" width="0.02" height="0.02" depth="0.02"></a-box>
  <a-box id="stays" attach-to="hideUntracked: false" width="0.02" height="0.02" depth="0.02"></a-box>
  <a-box id="invisible" visible="false" attach-to width="0.02" height="0.02" depth="0.02"></a-box>
  <a-sky color="#dde3ea"></a-sky>`;
document.getElementById("app").appendChild(scene);

const get = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition, detail = "") => results.push({ label: !condition && detail !== "" ? `${label}: ${detail}` : label, ok: !!condition });
const { controller, hand, useDevice } = simulateDevices(scene);

let time = 1000;
const tick = (ms = 10) => {
    time += ms;
    document.querySelectorAll("[attach-to]").forEach((el) => el.components["attach-to"].tick(time));
};
const position = (id) => get(id).object3D.getWorldPosition(vec());
const rotation = (id) => get(id).object3D.getWorldQuaternion(new THREE.Quaternion());
const isNear = (id, point) => position(id).distanceTo(point) < 1e-4;
const isTurned = (id, quaternion) => rotation(id).angleTo(quaternion) < 1e-3;
const isVisible = (id) => get(id).object3D.visible;
const turn = (angle) => new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), angle);

const moveController = (point, quaternion) => {
    const { object3D } = controller();
    object3D.position.copy(get("rig").object3D.worldToLocal(point.clone()));
    object3D.quaternion.copy(quaternion);
};

function checkFollowing(name, move) {
    // In the world the device is turned also by the rig
    const point = vec(0.4, 1.3, -0.5);
    const local = turn(0.7);
    const world = get("rig").object3D.quaternion.clone().multiply(local);
    move(point, local);
    tick();
    check(`${name}: offset in the space of the device`, isNear("panel", vec(0.1, 0.05, -0.1).applyQuaternion(world).add(point)), position("panel").toArray());
    check(`${name}: rotation is added`, isTurned("panel", world.clone().multiply(turn(Math.PI / 2))));
    check(`${name}: rotated and scaled parent`, isNear("nested", vec(0, 0, -0.2).applyQuaternion(world).add(point)) && isTurned("nested", world), position("nested").toArray());
    const toCamera = get("rig").object3D.localToWorld(vec(0, 1.6, 0)).sub(position("facing")).normalize();
    check(`${name}: faceCamera`, isNear("facing", point) && vec(0, 0, 1).applyQuaternion(rotation("facing")).distanceTo(toCamera) < 1e-3);
    check(`${name}: the element is visible`, isVisible("panel"));
    check(`${name}: an element hidden by \`visible\` stays hidden`, !isVisible("invisible"));
    check(`${name}: the other side is not used`, !isVisible("cube"));
}

async function runChecks() {
    get("rig").object3D.position.set(0.3, 0.2, 0.1);
    get("rig").object3D.rotation.y = 0.5;
    get("rig").object3D.updateMatrixWorld(true);
    scene.pause();
    tick();
    check("nothing is shown before a device is tracked", ["panel", "cube", "nested", "hand"].every((id) => !isVisible(id)));
    check("hideUntracked: false", isVisible("stays"));

    await useDevice("controller", () => {
        checkFollowing("controller", moveController);
        check("`sources: hand` ignores a controller", !isVisible("hand"));
        // Both are tracked: the controller is the first of the sources
        hand.moveWrist(vec(0, 1, -1));
        tick();
        check("a controller has priority over a hand", isNear("facing", vec(0.4, 1.3, -0.5)) && isNear("hand", vec(0, 1, -1)), position("facing").toArray());
        hand.controls.hasPoses = false;
        get("panel").setAttribute("attach-to", "sources", ["hand", "controller"]);
        tick();
        check("the second source is used if the first one is not tracked", isVisible("panel"));
    });
    tick();
    check("the element is not hidden immediately", isVisible("panel"));
    const last = position("stays");
    tick(1000);
    check("it is hidden after the device is lost", !isVisible("panel"));
    check("hideUntracked: false keeps it at the last position", isVisible("stays") && isNear("stays", last));

    await useDevice("pinching hand", () => {
        checkFollowing("hand", (point, quaternion) => hand.moveWrist(point, quaternion));
        hand.controls.hasPoses = false;
        tick(100);
        const isKept = isVisible("panel");
        tick(1000);
        const isHidden = !isVisible("panel");
        get("panel").setAttribute("visible", false);
        hand.moveWrist(vec(0, 1, -1));
        tick();
        check("hand: a short loss of tracking does not hide it, a longer one does", isKept && isHidden);
        check("hand: `visible` set in the meantime is respected", !isVisible("panel"));
        get("panel").setAttribute("visible", true);
        tick();
        check("hand: and it can be shown again", isVisible("panel"));
        get("panel").setAttribute("attach-to", "side", "left");
        hand.useSide("left");
        hand.moveWrist(vec(-0.5, 1, -1));
        tick();
        check("the side can change", position("panel").distanceTo(vec(-0.5, 1, -1)) < 0.2 && isNear("cube", vec(0, 0.1, 0).applyQuaternion(get("rig").object3D.quaternion).add(vec(-0.5, 1, -1))),
            position("cube").toArray());
        hand.controls.hasPoses = false;
        hand.useSide("right");
    });
    // A hand keeps its last poses when the session ends. The panel and the cube are at the left one.
    hand.useSide("left");
    hand.controls.hasPoses = true;
    tick(1000);
    tick(1000);
    check("everything is hidden after the session", !isVisible("panel") && !isVisible("cube"));
    hand.controls.hasPoses = false;
    hand.useSide("right");
    get("cube").removeAttribute("attach-to");
    check("removing the component shows the element", isVisible("cube"));
    get("cube").setAttribute("attach-to", "side: left; offset: 0 0.1 0");
    get("panel").setAttribute("attach-to", "side: right; sources: controller, hand");

    get("rig").object3D.position.set(0, 0, 0);
    get("rig").object3D.rotation.y = 0;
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
