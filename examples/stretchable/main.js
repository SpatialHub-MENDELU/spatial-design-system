// Resizing elements by their corners (`stretchable`), by a pinch or by the trigger of a controller.
// The page checks it with simulated devices.
import AFRAME from "aframe";
import { simulateDevices } from "../interaction/devices.js";
import "../../components/interaction.js";
import "../../components/draggable.js";
import "../../components/stretchable.js";
import "../../components/autoXr.js";
import "../../components/controllers.js";
import "../../components/ar/hands.js";
import "../../primitives/ar-button.js";

const { THREE } = AFRAME;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const size = "width=\"0.4\" height=\"0.4\" depth=\"0.4\"";

const scene = document.createElement("a-scene");
scene.setAttribute("interaction", "");
scene.setAttribute("auto-xr", "autoEnter: false");
scene.innerHTML = `
  <a-entity id="rig" controllers hands>
    <a-entity camera look-controls position="0 1.6 0"></a-entity>
  </a-entity>
  <a-box id="box" stretchable draggable position="-1.2 2 -2" ${size} color="#33658A"></a-box>
  <a-box id="whole" stretchable="mode: scale; maxSize: 2" position="-0.4 2 -2" ${size} color="#ED7046"></a-box>
  <a-box id="axes" stretchable="dimensionAxes: x, z" position="0.4 2 -2" ${size} color="#018A6C"></a-box>
  <a-entity position="1.2 2 -2" rotation="0 90 0" scale="2 2 2">
    <a-box id="nested" stretchable rotation="0 60 0" scale="0.5 1 1" width="0.4" height="0.2" depth="0.2" color="#9966cc"></a-box>
  </a-entity>
  <a-box id="off" stretchable="enabled: false" position="-1.2 1.3 -2" ${size} color="#888"></a-box>
  <a-box id="grip" stretchable="buttons: grip" position="-0.4 1.3 -2" ${size} color="#efbf30"></a-box>
  <a-box id="panel" stretchable position="0.6 1.3 -2" width="0.9" height="0.5" depth="0.04" color="#888">
    <sds-button id="button" size="small" content="Button" position="0.42 0.23 0.03"></sds-button>
  </a-box>
  <a-sky color="#dde3ea"></a-sky>`;
document.getElementById("app").appendChild(scene);

const get = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition, detail = "") => results.push({ label: !condition && detail !== "" ? `${label}: ${detail}` : label, ok: !!condition });
const { DEVICES, AWAY, centerOf, click, controller, hand, tick, useDevice } = simulateDevices(scene);

const log = [];
["stretch-started", "stretch-moved", "stretch-ended", "drag-started", "drag-ended", "click", "hover-started", "hover-ended"].forEach((name) =>
    scene.addEventListener(name, (event) => event.detail?.source && log.push({ name, id: event.target.id, detail: event.detail })));
const count = (name, id) => log.filter((entry) => entry.name === name && (!id || entry.id === id)).length;
const logged = () => log.map(({ name, id }) => `${name} ${id}`).join(", ");
const scaleOf = (id) => get(id).object3D.scale;
const isScale = (id, x, y, z) => scaleOf(id).distanceTo(vec(x, y, z)) < 1e-3;
const worldOf = (id, x, y, z) => {
    get(id).object3D.updateWorldMatrix(true, false);
    return get(id).object3D.localToWorld(vec(x, y, z));
};
const reset = (id, scale = vec(1, 1, 1)) => {
    scaleOf(id).copy(scale);
    get(id).object3D.updateWorldMatrix(true, true);
    log.length = 0;
};

const STRETCHERS = {
    pinch: {
        device: "pinching hand", source: "hand", button: null,
        reach: (point) => hand.reach(point),
        take: () => hand.pinch("started"),
        move: (point) => { hand.reach(point, undefined, false); hand.pinch("moved"); tick(); },
        release: () => hand.pinch("ended"),
    },
    trigger: {
        device: "controller", source: "controller", button: "trigger",
        reach: (point) => DEVICES.controller.move(point),
        take: () => controller().emit("triggerdown"),
        // The ray may miss the element, the point is fixed to the controller
        move: (point) => DEVICES.controller.move(point),
        release: () => controller().emit("triggerup"),
    },
};

function stretch(stretcher, from, to) {
    stretcher.reach(from);
    stretcher.take();
    stretcher.move(to);
    stretcher.release();
}

function checkStretcher(name, stretcher) {
    // A corner is 0.2 from the centre; the front one, so that a ray can hit it
    const corner = worldOf("box", 0.19, 0.19, 0.2);
    const center = worldOf("box", 0, 0, 0);
    // Twice, 1.2 times and 0.8 times as far from the centre
    const by = (id, from, x, y, z) => from.clone().sub(worldOf(id, 0, 0, 0)).multiply(vec(x, y, z)).add(worldOf(id, 0, 0, 0));

    reset("box");
    stretcher.reach(corner);
    stretcher.take();
    check(`${name}: taking a corner does not resize`, isScale("box", 1, 1, 1), scaleOf("box").toArray());
    stretcher.move(by("box", corner, 1.2, 1.4, 0.8));
    check(`${name}: each axis follows the corner`, isScale("box", 1.2, 1.4, 0.8), scaleOf("box").toArray());
    stretcher.move(by("box", corner, 2, 0.1, 1));
    check(`${name}: size limits`, isScale("box", 1.5, 0.5, 1), scaleOf("box").toArray());
    stretcher.move(by("box", corner, 1.1, 1.1, 1.1));
    stretcher.move(by("box", corner, 1.1, 1.1, 1.1));
    stretcher.release();
    const events = log.filter(({ name }) => /stretch|drag|click/.test(name));
    check(`${name}: events`, events.map((entry) => entry.name.replace("stretch-", "")).join() === "started,moved,moved,moved,ended", logged());
    const { detail } = events.at(-1);
    check(`${name}: detail of the events`, detail.source === stretcher.source && detail.side === "right" && detail.button === stretcher.button
        && detail.sourceEl?.isEntity && detail.scale.distanceTo(vec(1.1, 1.1, 1.1)) < 1e-3
        && detail.point.distanceTo(by("box", corner, 1.1, 1.1, 1.1)) < 1e-3, detail.point?.toArray());
    check(`${name}: the element stays at its place`, worldOf("box", 0, 0, 0).distanceTo(center) < 1e-6);
    stretcher.move(by("box", corner, 1.5, 1.5, 1.5));
    check(`${name}: nothing changes after the release`, isScale("box", 1.1, 1.1, 1.1), scaleOf("box").toArray());
    stretcher.reach(AWAY);
    reset("box");

    const whole = worldOf("whole", 0.19, 0.19, 0.2);
    stretch(stretcher, whole, by("whole", whole, 1.8, 1.8, 1.8));
    check(`${name}: mode: scale, with its own maxSize`, isScale("whole", 1.8, 1.8, 1.8), scaleOf("whole").toArray());
    reset("whole");
    stretch(stretcher, whole, by("whole", whole, 1.6, 1, 1));
    const { x, y, z } = scaleOf("whole");
    check(`${name}: mode: scale keeps the proportions`, x > 1.1 && Math.abs(x - y) < 1e-6 && Math.abs(x - z) < 1e-6, [x, y, z]);
    reset("whole");

    const axes = worldOf("axes", 0.19, 0.19, 0.2);
    stretch(stretcher, axes, by("axes", axes, 1.3, 1.3, 1.3));
    check(`${name}: dimensionAxes: x, z`, isScale("axes", 1.3, 1, 1.3), scaleOf("axes").toArray());
    reset("axes");

    // The axes of the element are not parallel to the ones of the world
    const start = scaleOf("nested").clone();
    const nested = worldOf("nested", -0.19, 0.095, -0.1);
    stretch(stretcher, nested, worldOf("nested", -0.19 * 1.2, 0.095 * 1.3, -0.1));
    check(`${name}: rotated and scaled parent`, isScale("nested", 0.6, 1.3, 1), scaleOf("nested").toArray());
    reset("nested", start);

    stretch(stretcher, worldOf("off", 0.19, 0.19, 0.2), worldOf("off", 0.3, 0.3, 0.3));
    check(`${name}: a disabled element`, isScale("off", 1, 1, 1) && !count("stretch-started"), logged());
    reset("off");
    stretch(stretcher, worldOf("whole", 0, 0, 0.19), worldOf("whole", 0.2, 0.2, 0.3));
    check(`${name}: not by its middle`, isScale("whole", 1, 1, 1) && !count("stretch-started"), logged());
    stretcher.reach(AWAY);

    const interrupted = (label, interrupt, repair) => {
        reset("box");
        stretcher.reach(corner);
        stretcher.take();
        interrupt();
        tick();
        stretcher.move(by("box", corner, 1.3, 1.3, 1.3));
        check(`${name}: ${label} ends stretching`, count("stretch-started") === 1 && count("stretch-ended") === 1 && isScale("box", 1, 1, 1), logged());
        stretcher.release();
        repair();
        stretcher.reach(AWAY);
        reset("box");
    };
    interrupted("disabling it", () => get("box").setAttribute("stretchable", "enabled", false), () => get("box").setAttribute("stretchable", "enabled", true));
    interrupted("removing the component", () => get("box").removeAttribute("stretchable"), () => get("box").setAttribute("stretchable", ""));
}

function checkController() {
    const { controller: device } = DEVICES;
    const corner = worldOf("grip", 0.19, 0.19, 0.2);
    reset("grip");
    stretch(STRETCHERS.trigger, corner, corner.clone().addScalar(0.05));
    check("`buttons: grip`: the trigger clicks", !count("stretch-started"), logged());
    device.move(corner);
    controller().emit("gripdown");
    device.move(corner.clone().addScalar(0.05));
    controller().emit("gripup");
    check("`buttons: grip`: the grip stretches", count("stretch-started") === 1 && scaleOf("grip").x > 1.2, logged());
    reset("grip");

    click(device, centerOf(get("button")));
    check("a button in the corner of a panel is clicked", count("click", "button") === 1 && !count("stretch-started"), logged());

    reset("box");
    device.move(worldOf("box", 0.19, 0.19, 0.2));
    device.down();
    controller().emit("controllerdisconnected", { name: "test" });
    check("disconnecting ends stretching", count("stretch-ended", "box") === 1, logged());
    device.up();
    check("and does not click", !count("click"), logged());
    device.move(AWAY);
}

function checkHands() {
    const { pinch } = STRETCHERS;
    // 2.5 cm outside of the box, farther than a touch reaches
    const outside = worldOf("box", 0.19, 0.19, 0.225);
    reset("box");
    stretch(pinch, outside, outside.clone().addScalar(0.05));
    check("pinch: a corner can be taken a little outside of the element", count("stretch-started") === 1, logged());
    reset("box");

    const corner = worldOf("box", 0.19, 0.19, 0.19);
    const by = (ratio) => corner.clone().sub(worldOf("box", 0, 0, 0)).multiplyScalar(ratio).add(worldOf("box", 0, 0, 0));
    hand.useSide("left");
    pinch.reach(corner);
    pinch.take();
    hand.useSide("right");
    pinch.reach(corner);
    pinch.take();
    pinch.move(by(1.3));
    check("the other hand takes the corner over", count("stretch-started") === 2 && count("stretch-ended") === 1 && isScale("box", 1.3, 1.3, 1.3), logged());
    hand.useSide("left");
    pinch.release();
    hand.controls.hasPoses = false;
    hand.useSide("right");
    check("the first hand does not release it", count("stretch-ended") === 1, logged());
    pinch.release();
    reset("box");

    // One hand drags the box, the other one stretches it
    const position = get("box").object3D.position.clone();
    const middle = worldOf("box", 0, 0, 0);
    hand.useSide("left");
    pinch.reach(middle);
    pinch.take();
    hand.useSide("right");
    pinch.reach(corner);
    pinch.take();
    const shift = vec(0.3, 0.1, 0.2);
    hand.useSide("left");
    pinch.move(middle.clone().add(shift));
    hand.useSide("right");
    pinch.move(by(1).add(shift));
    check("dragging by one hand and stretching by the other", isScale("box", 1, 1, 1) && count("drag-started") === 1 && count("stretch-started") === 1,
        `${scaleOf("box").toArray()} ${logged()}`);
    pinch.release();
    hand.useSide("left");
    pinch.release();
    hand.controls.hasPoses = false;
    hand.useSide("right");
    get("box").object3D.position.copy(position);
    reset("box");
}

async function runChecks() {
    get("rig").object3D.position.set(0.1, 0, 0.1);
    get("rig").object3D.updateMatrixWorld(true);
    scene.renderer.xr.getReferenceSpace = () => ({});
    scene.pause();

    await useDevice("controller", () => {
        checkStretcher("trigger", STRETCHERS.trigger);
        checkController();
    });
    await useDevice("pinching hand", () => {
        checkStretcher("pinch", STRETCHERS.pinch);
        checkHands();
    });
    get("rig").setAttribute("hands", "rightHandColor", "#ffffff");
    check("changing the color of a hand does not add another one", document.querySelectorAll("#right").length === 1, document.querySelectorAll("#right").length);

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
