// Options of single elements: `clickable` (buttons, press animation) and `hoverable` (highlight).
// The page checks them with simulated devices. They can be tried also manually.
import AFRAME from "aframe";
import { simulateDevices } from "../interaction/devices.js";
import "../../components/interaction.js";
import "../../components/clickable.js";
import "../../components/hoverable.js";
import "../../components/autoXr.js";
import "../../components/controllers.js";
import "../../components/ar/hands.js";
import "../../primitives/ar-button.js";
import "../../primitives/ar-menu.js";

const { THREE } = AFRAME;
const icon = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2732%27 height=%2732%27%3E%3Ccircle cx=%2716%27 cy=%2716%27 r=%2712%27 fill=%27white%27/%3E%3C/svg%3E";
const box = "width=\"0.4\" height=\"0.4\" depth=\"0.1\"";

const scene = document.createElement("a-scene");
scene.setAttribute("interaction", "");
scene.setAttribute("auto-xr", "autoEnter: false");
scene.innerHTML = `
  <a-entity id="rig" controllers hands>
    <a-entity camera look-controls position="0 1.6 0"></a-entity>
  </a-entity>
  <a-box id="both" clickable hoverable position="-1.2 2.1 -2" ${box} color="#33658A"></a-box>
  <a-box id="grip" clickable="buttons: grip, a" position="-0.6 2.1 -2" ${box} color="#ED7046"></a-box>
  <a-box id="disabled" clickable="enabled: false" hoverable position="0 2.1 -2" ${box} color="#888"></a-box>
  <a-box id="still" clickable="pressAnimation: false" position="0.6 2.1 -2" ${box} color="#018A6C"></a-box>
  <a-box id="scaled" clickable="pressScale: 0.5" hoverable="color: #ff0000; opacity: 0.7; padding: 0.05" scale="2 1 1" rotation="0 0 30"
         position="1.3 2.1 -2" width="0.2" height="0.3" depth="0.1" color="#9966cc"></a-box>
  <a-box id="wide" clickable position="0.2 1.5 -2" width="2" height="0.3" depth="0.02" color="#efbf30"></a-box>
  <a-box id="tolerant" clickable="touchTolerance: 0.1" position="1.6 1.5 -2" width="0.3" height="0.3" depth="0.1" color="#efbf30"></a-box>
  <sds-button id="button" clickable hoverable content="Button" position="-1.2 1 -2"></sds-button>
  <sds-menu id="menu" clickable hoverable selectionmode="basic" items="[{'icon':'${icon}','title':'One'},{'icon':'${icon}','title':'Two'}]" position="-0.2 1 -2"></sds-menu>
  <a-box id="outer" clickable="pressScale: 0.8" position="0.9 1 -2" width="0.8" height="0.4" depth="0.02" color="#888">
    <a-box id="inner" clickable position="0 0 0.03" width="0.2" height="0.2" depth="0.02" color="#018A6C"></a-box>
    <a-box id="plain" class="clickable" position="0.27 0 0.03" width="0.15" height="0.2" depth="0.02" color="#33658A"></a-box>
  </a-box>
  <a-sky color="#dde3ea"></a-sky>`;
document.getElementById("app").appendChild(scene);

const get = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition, detail = "") => results.push({ label: !condition && detail ? `${label}: ${detail}` : label, ok: !!condition });
const { DEVICES, AWAY, centerOf, click, controller, setFinger, tick, useDevice } = simulateDevices(scene);

const clicks = [];
scene.addEventListener("click", (event) => event.detail?.source && clicks.push(event.target.id));
const isClicked = (id) => clicks.join() === id;
const reset = () => { clicks.length = 0; };
const scaleOf = (id) => get(id).object3D.scale.x;
const isScale = (id, scale) => Math.abs(scaleOf(id) - scale) < 1e-6;
// Highlights are the only boxes added right into the scene
const highlights = () => scene.object3D.children.filter((object) => object.isMesh && object.visible);
const right = (id, distance) => centerOf(get(id)).add(new THREE.Vector3(distance, 0, 0));

async function checkDevice(name, device) {
    const point = centerOf(get("both"));
    const isTouch = device.source === "touch";
    reset();
    device.move(point);
    // A finger 20 cm in front of the element does not hover yet
    if (name !== "finger") check(`${name}: ${isTouch ? "does not highlight" : "highlights"} the element`, highlights().length === (isTouch ? 0 : 1), highlights().length);
    device.down(point);
    check(`${name}: the pressed element is smaller`, isScale("both", 0.9), scaleOf("both"));
    device.up(point);
    check(`${name}: after the release it has its size back and is clicked once`, isScale("both", 1) && isClicked("both"), `${scaleOf("both")} ${clicks}`);
    device.move(AWAY);
    check(`${name}: the highlight disappears`, highlights().length === 0);

    // The edge that the press animation moves away from the pointer
    reset();
    const edge = right("wide", 0.96);
    device.move(edge);
    device.down(edge);
    // As in the next frame: the smaller element is not under the pointer any more
    scene.object3D.updateMatrixWorld(true);
    if (name === "finger") device.down(edge);
    else device.move(edge);
    check(`${name}: a press at the edge lasts`, isScale("wide", 0.9), scaleOf("wide"));
    device.up(edge);
    device.move(AWAY);
    check(`${name}: a click at the edge works, once`, isClicked("wide") && isScale("wide", 1), clicks);

    if (name !== "finger") {
        reset();
        device.move(edge);
        device.down(edge);
        device.move(AWAY);
        device.up(AWAY);
        scene.object3D.updateMatrixWorld(true);
        check(`${name}: moving away cancels the click and restores the size`, !clicks.length && isScale("wide", 1), clicks);
    }

    reset();
    const center = centerOf(get("disabled"));
    device.move(center);
    device.down(center);
    const isStill = isScale("disabled", 1);
    device.up(center);
    device.move(AWAY);
    check(`${name}: a disabled element is not clicked nor animated`, isStill && !clicks.length, clicks);

    device.move(centerOf(get("still")));
    device.down(centerOf(get("still")));
    check(`${name}: pressAnimation: false`, isScale("still", 1));
    device.up(centerOf(get("still")));
    device.move(AWAY);
}

function checkButtons(device) {
    const press = (button) => ["down", "up"].map((state) => controller().emit(button + state));
    reset();
    device.move(centerOf(get("grip")));
    press("trigger");
    check("buttons: the trigger does not click an element with `buttons: grip, a`", !clicks.length, clicks);
    press("grip");
    press("abutton");
    check("buttons: grip and a click it", clicks.join() === "grip,grip", clicks);
    controller().emit("triggerdown");
    check("buttons: a button that does not click does not animate", isScale("grip", 1));
    controller().emit("triggerup");
    controller().emit("gripdown");
    controller().emit("abuttondown");
    controller().emit("gripup");
    check("buttons: the element stays pressed until the last button is released", isScale("grip", 0.9), scaleOf("grip"));
    controller().emit("abuttonup");
    check("buttons: then it has its size back", isScale("grip", 1), scaleOf("grip"));
    device.move(AWAY);
}

function checkNested(device) {
    const down = (id) => { device.move(centerOf(get(id))); device.down(); };
    down("inner");
    check("nested: only the pressed element is animated", isScale("inner", 0.9) && isScale("outer", 1));
    device.up();
    down("plain");
    check("nested: a part without `clickable` uses the options of its parent", isScale("plain", 0.8) && isScale("outer", 1), scaleOf("plain"));
    device.up();
    get("outer").setAttribute("clickable", "enabled", false);
    reset();
    click(device, centerOf(get("plain")));
    check("nested: disabling the parent disables its parts", !clicks.length, clicks);
    click(device, centerOf(get("inner")));
    check("nested: a part with its own `clickable` still works", isClicked("inner"), clicks);
    get("outer").setAttribute("clickable", "enabled", true);

    const item = get("menu").querySelectorAll(".menu-item")[1];
    let selected = 0;
    get("menu").addEventListener("select", () => selected++);
    device.move(centerOf(item));
    const size = new THREE.Vector3();
    if (highlights().length) new THREE.Box3().setFromObject(highlights()[0]).getSize(size);
    const menuSize = new THREE.Box3().setFromObject(get("menu").object3D).getSize(new THREE.Vector3());
    check("menu: only the item is highlighted", highlights().length === 1 && size.x < menuSize.x * 0.8, `${size.x} of ${menuSize.x}`);
    device.down();
    check("menu: only the item is animated", Math.abs(item.object3D.scale.x - 0.9) < 1e-6 && isScale("menu", 1), item.object3D.scale.x);
    device.up();
    check("menu: the item is selected", selected === 1, selected);
    device.move(AWAY);
}

function checkCovered({ mouse }) {
    const edge = right("wide", 0.96);
    const cover = get("tolerant").object3D;
    const position = cover.position.clone();
    reset();
    mouse.move(edge);
    mouse.down(edge);
    cover.position.copy(edge).add(new THREE.Vector3(0, 0, 0.1));
    scene.object3D.updateMatrixWorld(true);
    mouse.up(edge);
    check("an element that gets in front of the pressed one cancels the click", !clicks.length, clicks);
    cover.position.copy(position);
    scene.object3D.updateMatrixWorld(true);
    mouse.move(AWAY);
}

async function checkHighlight({ mouse }) {
    const el = get("scaled");
    mouse.move(centerOf(el));
    const mesh = highlights()[0];
    // In the space of the element: 0.2 × 0.3 × 0.1, scale 2 1 1, padding 0.05 on each side
    const inverse = new THREE.Matrix4().makeRotationZ(-Math.PI / 6);
    const size = new THREE.Vector3().setFromMatrixScale(mesh.matrix.clone().premultiply(inverse));
    check("highlight: size and padding of a scaled and rotated element", size.distanceTo(new THREE.Vector3(0.5, 0.4, 0.2)) < 1e-4, size.toArray());
    check("highlight: color and opacity", mesh.material.color.getHexString() === "ff0000" && mesh.material.opacity === 0.7);
    el.setAttribute("hoverable", "color", "#00ff00");
    check("highlight: the color can change during a hover", mesh.material.color.getHexString() === "00ff00");
    el.object3D.position.y += 0.1;
    el.components.hoverable.tick();
    check("highlight: follows the element", Math.abs(mesh.matrix.elements[13] - 2.2) < 1e-6);
    el.object3D.position.y -= 0.1;
    el.object3D.visible = false;
    el.components.hoverable.tick();
    check("highlight: disappears with a hidden element", !highlights().length);
    el.object3D.visible = true;
    mouse.move(AWAY);
}

async function checkRemoval({ mouse }) {
    mouse.move(centerOf(get("both")));
    mouse.down(centerOf(get("both")));
    get("both").removeAttribute("hoverable");
    check("removing hoverable removes the highlight, the element stays clickable",
        !scene.object3D.children.some((object) => object.isMesh) && get("both").classList.contains("clickable"));
    get("both").removeAttribute("clickable");
    check("removing clickable restores the size and the element is not clickable", isScale("both", 1) && !get("both").classList.contains("clickable"));
    mouse.up(centerOf(get("both")));
    reset();
    click(mouse, centerOf(get("both")));
    check("removed components do nothing", !clicks.length, clicks);

    get("button").removeAttribute("clickable");
    get("button").removeAttribute("hoverable");
    click(mouse, centerOf(get("button")));
    check("sds-button stays clickable without the components", isClicked("button"), clicks);

    // An element removed while it is pressed and highlighted
    const el = get("scaled");
    mouse.move(centerOf(el));
    mouse.down(centerOf(el));
    el.remove();
    await wait(50);
    tick();
    mouse.up(AWAY);
    check("removing a pressed element removes the highlight", !scene.object3D.children.some((object) => object.isMesh));
}

async function runChecks() {
    get("rig").object3D.position.set(0.1, 0, 0.1);
    get("rig").object3D.updateMatrixWorld(true);
    scene.renderer.xr.getReferenceSpace = () => ({});
    scene.pause();

    for (const name of Object.keys(DEVICES)) {
        await useDevice(name, async (device) => {
            await checkDevice(name, device);
            if (name === "controller") {
                checkButtons(device);
                checkNested(device);
            }
            if (name !== "finger") return;
            const near = (id) => right(id, 0).add(new THREE.Vector3(0, 0, 0.08));
            reset();
            ["both", "tolerant"].forEach((id) => {
                device.move(near(id));
                setFinger(near(id));
                tick();
                device.move(AWAY);
            });
            check("finger: touchTolerance of an element", isClicked("tolerant"), clicks);
        });
    }
    // Two pointers on one element
    await useDevice("controller", async (device) => {
        const point = centerOf(get("both"));
        DEVICES.mouse.move(point);
        device.move(point);
        const count = highlights().length;
        device.move(AWAY);
        check("two devices on one element share one highlight, which stays for the second one", count === 1 && highlights().length === 1, `${count} ${highlights().length}`);
        DEVICES.mouse.move(AWAY);
        check("it disappears with the last one", !highlights().length);
    });
    checkCovered(DEVICES);
    await checkHighlight(DEVICES);
    await checkRemoval(DEVICES);

    get("rig").object3D.position.set(0, 0, 0);
    delete scene.renderer.xr.getReferenceSpace;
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
