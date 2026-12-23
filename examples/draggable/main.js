// Moving elements by a pinch or by the grip of a controller (`draggable`), together with stretching,
// clicking and highlighting. The page checks it with simulated devices, also the grabbing of
// a panel after touching a button in it:
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/70
import AFRAME from "aframe";
import { simulateDevices } from "../interaction/devices.js";
import "../../components/interaction.js";
import "../../components/hoverable.js";
import "../../components/draggable.js";
import "../../components/stretchable.js";
import "../../components/autoXr.js";
import "../../components/controllers.js";
import "../../components/ar/hands.js";
import "../../primitives/ar-button.js";

const { THREE } = AFRAME;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const size = "width=\"0.4\" height=\"0.4\" depth=\"0.2\"";

const scene = document.createElement("a-scene");
scene.setAttribute("interaction", "");
scene.setAttribute("auto-xr", "autoEnter: false");
scene.innerHTML = `
  <a-entity id="rig" controllers hands>
    <a-entity camera look-controls position="0 1.6 0"></a-entity>
  </a-entity>
  <a-box id="box" draggable hoverable position="-1.2 2 -2" ${size} color="#33658A"></a-box>
  <a-box id="fixed" draggable="enabled: false" position="-0.6 2 -2" ${size} color="#888"></a-box>
  <a-box id="html" draggable="true" position="0 2 -2" ${size} color="#018A6C"></a-box>
  <a-box id="stretch" draggable stretchable position="0.6 2 -2" ${size} color="#ED7046"></a-box>
  <a-entity position="1.3 2 -2" rotation="0 90 30" scale="2 2 2">
    <a-box id="nested" draggable rotation="10 20 30" scale="0.5 1 1" width="0.2" height="0.2" depth="0.2" color="#9966cc"></a-box>
  </a-entity>
  <a-box id="panel" draggable position="-0.8 1.3 -2" width="0.9" height="0.5" depth="0.04" color="#efbf30">
    <sds-button id="button" content="Button" position="0 0 0.05"></sds-button>
  </a-box>
  <a-box id="trigger" draggable="buttons: trigger" position="0.4 1.3 -2" width="0.9" height="0.5" depth="0.04" color="#efbf30">
    <sds-button id="button2" content="Button" position="0 0 0.05"></sds-button>
  </a-box>
  <a-sky color="#dde3ea"></a-sky>`;
document.getElementById("app").appendChild(scene);

const get = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition, detail = "") => results.push({ label: !condition && detail !== "" ? `${label}: ${detail}` : label, ok: !!condition });
const { DEVICES, AWAY, centerOf, click, controller, hand, tick, useDevice } = simulateDevices(scene);
const NONE = new THREE.Quaternion();
const turn = (x, y, z, angle) => new THREE.Quaternion().setFromAxisAngle(vec(x, y, z).normalize(), angle);

const log = [];
["drag-started", "drag-moved", "drag-ended", "click", "click-nothing", "stretch-started", "stretch-ended", "hover-started", "hover-ended"].forEach((name) =>
    scene.addEventListener(name, (event) => event.detail?.source !== undefined || name.startsWith("stretch") ? log.push({ name, id: event.target.id, detail: event.detail }) : 0));
const count = (name, id) => log.filter((entry) => entry.name === name && (!id || entry.id === id)).length;
const logged = () => log.map(({ name, id }) => `${name} ${id}`).join(", ");

const pose = (id) => {
    const { object3D } = get(id);
    object3D.updateWorldMatrix(true, true);
    return { position: object3D.getWorldPosition(vec()), rotation: object3D.getWorldQuaternion(new THREE.Quaternion()), scale: object3D.scale.clone() };
};
const restore = (id, { position, rotation, scale }) => {
    const { object3D } = get(id);
    object3D.position.copy(position);
    object3D.quaternion.copy(rotation);
    object3D.scale.copy(scale);
    object3D.updateWorldMatrix(true, true);
};
const localPose = (id) => {
    const { position, quaternion, scale } = get(id).object3D;
    return { position: position.clone(), rotation: quaternion.clone(), scale: scale.clone() };
};
const isNear = (a, b) => a.distanceTo(b) < 1e-4;
const isSameRotation = (a, b) => a.angleTo(b) < 1e-3;

// Two ways of dragging with the same steps: reach a point, take, move and turn, let go
const DRAGGERS = {
    pinch: {
        device: "pinching hand", source: "hand", button: null,
        reach: (point) => hand.reach(point),
        take: () => hand.pinch("started"),
        move: (point, rotation = NONE) => { hand.reach(point, rotation, false); hand.pinch("moved"); tick(); },
        release: () => hand.pinch("ended"),
        // The point that the element turns around
        pivot: (point) => point.clone(),
    },
    grip: {
        device: "controller", source: "controller", button: "grip",
        reach: (point) => DEVICES.controller.move(point),
        take: () => controller().emit("gripdown"),
        move: (point, rotation = NONE) => {
            const { object3D } = controller();
            object3D.position.copy(get("rig").object3D.worldToLocal(DRAGGERS.grip.pivot(point)));
            object3D.quaternion.copy(rotation);
            tick();
        },
        release: () => controller().emit("gripup"),
        pivot: (point) => point.clone().add(vec(0, 0.4, 1)),
    },
};

function checkDragger(name, dragger) {
    const shift = vec(0.2, -0.1, 0.3);
    for (const id of ["box", "html", "nested"]) {
        const before = localPose(id);
        const { position, rotation } = pose(id);
        const point = position.clone().add(vec(0.02, 0.03, 0.01));
        log.length = 0;
        dragger.reach(point);
        dragger.take();
        check(`${name} ${id}: taking does not move it`, isNear(pose(id).position, position) && isSameRotation(pose(id).rotation, rotation));
        dragger.move(point.clone().add(shift));
        check(`${name} ${id}: moves with the hand`, isNear(pose(id).position, position.clone().add(shift)) && isSameRotation(pose(id).rotation, rotation),
            pose(id).position.sub(position).toArray());

        const quarter = turn(0, 1, 0, Math.PI / 2);
        dragger.move(point, quarter);
        const pivot = dragger.pivot(point);
        check(`${name} ${id}: turns around the hand`,
            isNear(pose(id).position, position.clone().sub(pivot).applyQuaternion(quarter).add(pivot)) && isSameRotation(pose(id).rotation, quarter.clone().multiply(rotation)));
        check(`${name} ${id}: keeps its scale`, isNear(get(id).object3D.scale, before.scale));
        dragger.move(point);
        dragger.release();
        const end = pose(id).position;
        dragger.move(point.clone().add(shift));
        check(`${name} ${id}: stays after the release`, isNear(pose(id).position, end) && isNear(end, position));
        restore(id, before);
        dragger.reach(AWAY);
    }

    const before = localPose("box");
    const point = centerOf(get("box")).add(vec(0.05, 0, -0.02));
    log.length = 0;
    dragger.reach(point);
    dragger.take();
    dragger.move(point.clone().add(shift));
    dragger.move(point.clone().add(shift));
    dragger.release();
    const events = log.filter((entry) => entry.name.startsWith("drag") || entry.name === "click");
    check(`${name}: events, drag-moved only after a move`, events.map((entry) => entry.name).join() === "drag-started,drag-moved,drag-ended", logged());
    const { detail } = events[1];
    check(`${name}: detail of the events`,
        detail.source === dragger.source && detail.side === "right" && detail.button === dragger.button && detail.sourceEl?.isEntity && events.every((entry) => entry.id === "box"));
    check(`${name}: point moves with the element`, detail.point.distanceTo(events[0].detail.point.clone().add(shift)) < 1e-4, detail.point.toArray());
    restore("box", before);

    log.length = 0;
    dragger.reach(AWAY);
    dragger.reach(point);
    const isHovered = count("hover-started", "box") === 1 && !count("hover-ended", "box");
    dragger.take();
    const isEnded = count("hover-ended", "box") === 1;
    dragger.release();
    tick();
    check(`${name}: the highlight disappears while dragging and comes back`, isHovered && isEnded && count("hover-started", "box") === 2, logged());

    log.length = 0;
    dragger.reach(centerOf(get("fixed")));
    dragger.take();
    dragger.release();
    check(`${name}: a disabled element is not dragged`, !count("drag-started"), logged());

    const panel = localPose("panel");
    log.length = 0;
    dragger.reach(centerOf(get("button")));
    dragger.take();
    dragger.move(centerOf(get("button")).add(shift));
    dragger.release();
    check(`${name}: a button in a panel drags the panel and is not clicked`,
        isNear(get("panel").object3D.position, panel.position.clone().add(shift)) && count("drag-ended", "panel") === 1 && !count("click"), logged());
    restore("panel", panel);
    dragger.reach(AWAY);

    log.length = 0;
    dragger.reach(AWAY);
    dragger.take();
    dragger.move(centerOf(get("box")));
    dragger.release();
    check(`${name}: taking nothing and moving into an element does not drag it`, !count("drag-started") && !count("click"), logged());
    dragger.reach(AWAY);

    // Things that end a drag by themselves
    const interrupted = (label, interrupt, repair) => {
        const start = localPose("box");
        log.length = 0;
        dragger.reach(point);
        dragger.take();
        interrupt();
        tick();
        dragger.move(point.clone().add(shift));
        check(`${name}: ${label} ends the drag`, count("drag-started") === 1 && count("drag-ended") === 1 && isNear(get("box").object3D.position, start.position), logged());
        dragger.release();
        repair();
        restore("box", start);
        dragger.reach(AWAY);
    };
    interrupted("disabling it", () => get("box").setAttribute("draggable", "enabled", false), () => get("box").setAttribute("draggable", "enabled", true));
    interrupted("removing the component", () => get("box").removeAttribute("draggable"), () => get("box").setAttribute("draggable", ""));
}

function checkController() {
    const { controller: device } = DEVICES;
    log.length = 0;
    click(device, centerOf(get("box")));
    check("controller: the trigger clicks a draggable element", count("click", "box") === 1 && !count("drag-started"), logged());

    const before = localPose("trigger");
    log.length = 0;
    click(device, centerOf(get("button2")));
    check("`buttons: trigger`: a button in the panel is still clicked", count("click", "button2") === 1 && !count("drag-started"), logged());
    log.length = 0;
    const point = centerOf(get("trigger")).add(vec(0.35, 0, -0.05));
    device.move(point);
    controller().emit("gripdown");
    controller().emit("gripup");
    check("`buttons: trigger`: the grip does not drag", !count("drag-started"), logged());
    device.down();
    DRAGGERS.grip.move(point.clone().add(vec(0.1, 0, 0)));
    device.up();
    check("`buttons: trigger`: the trigger drags the panel, without a click",
        Math.abs(get("trigger").object3D.position.x - before.position.x - 0.1) < 1e-4 && !count("click"), logged());
    restore("trigger", before);

    log.length = 0;
    device.move(centerOf(get("box")));
    controller().emit("gripdown");
    controller().emit("triggerdown");
    controller().emit("triggerup");
    check("controller: other buttons do nothing during a drag", !count("click") && !count("drag-ended"), logged());
    controller().emit("controllerdisconnected", { name: "test" });
    check("controller: disconnecting ends the drag", count("drag-ended", "box") === 1, logged());
    controller().emit("gripup");
    device.move(AWAY);
}

async function checkHand() {
    const { pinch } = DRAGGERS;
    const shift = vec(0.2, 0, 0);

    // One pinch does one thing
    const box = localPose("box");
    log.length = 0;
    DEVICES["pinching hand"].move(centerOf(get("box")));
    hand.pinch("started");
    hand.pinch("ended");
    check("rule: a pinch at a distance clicks", count("click", "box") === 1 && !count("drag-started"), logged());

    const start = localPose("stretch");
    const drag = () => {
        const from = get("stretch").object3D.position.clone();
        const point = centerOf(get("stretch")).add(vec(0, 0, -0.05));
        pinch.reach(point);
        pinch.take();
        pinch.move(point.clone().add(shift));
        pinch.release();
        return isNear(get("stretch").object3D.position, from.add(shift));
    };
    log.length = 0;
    check("rule: a pinch elsewhere in a stretchable element drags it", drag() && !count("stretch-started") && !count("click"), logged());
    restore("stretch", start);

    log.length = 0;
    const corner = centerOf(get("stretch")).add(vec(0.19, 0.19, -0.01));
    pinch.reach(corner);
    pinch.take();
    pinch.move(corner.clone().add(vec(0.05, 0.05, 0.03)));
    pinch.release();
    check("rule: a pinch on a corner stretches",
        count("stretch-started") === 1 && count("stretch-ended") === 1 && !count("drag-started") && !count("click")
        && get("stretch").object3D.scale.x > 1.1 && isNear(get("stretch").object3D.position, start.position), logged());
    tick();
    check("after stretching the hand hovers the element again", log.at(-1).name === "hover-started", logged());
    hand.el.setAttribute("pointing", true);
    pinch.reach(corner);
    hand.el.setAttribute("pointing", true);
    tick();
    check("a finger that stays in the element after stretching does not click", !count("click"), logged());
    check("stretching -> dragging", drag());
    restore("stretch", start);
    pinch.reach(AWAY);

    // Issue #70
    const panel = localPose("panel");
    log.length = 0;
    const button = centerOf(get("button"));
    click(DEVICES.finger, button);
    check("the finger clicks the button in the panel", count("click", "button") === 1, logged());
    const point = centerOf(get("panel")).add(vec(0.4, 0.2, -0.05));
    pinch.reach(point);
    pinch.take();
    pinch.move(point.clone().add(shift));
    pinch.release();
    check("clicking the button -> dragging the panel (#70)", isNear(get("panel").object3D.position, panel.position.clone().add(shift)), logged());
    restore("panel", panel);
    pinch.reach(AWAY);

    // Tracking
    log.length = 0;
    const inBox = centerOf(get("box")).add(vec(0, 0, -0.05));
    pinch.reach(inBox);
    pinch.take();
    hand.controls.hasPoses = false;
    tick();
    check("a short loss of tracking keeps the drag", !count("drag-ended") && isNear(get("box").object3D.position, box.position), logged());
    pinch.move(inBox.clone().add(shift));
    check("then the element continues with the hand", isNear(get("box").object3D.position, box.position.clone().add(shift)));
    hand.controls.hasPoses = false;
    await wait(600);
    tick();
    check("a long loss of tracking ends the drag", count("drag-ended", "box") === 1, logged());
    pinch.release();
    restore("box", box);

    // Both hands
    hand.useSide("left");
    pinch.reach(inBox);
    pinch.take();
    hand.useSide("right");
    log.length = 0;
    pinch.reach(inBox);
    pinch.take();
    check("the other hand takes the element over", logged().includes("drag-ended box, ") && log.find(({ name }) => name === "drag-ended")?.detail.side === "left"
        && log.find(({ name }) => name === "drag-started")?.detail.side === "right", logged());
    pinch.move(inBox.clone().add(shift));
    hand.useSide("left");
    hand.pinch("moved");
    tick();
    check("and only the other hand moves it", isNear(get("box").object3D.position, box.position.clone().add(shift)));
    pinch.release();
    hand.controls.hasPoses = false;
    hand.useSide("right");
    check("the first hand does not release it", !log.some(({ name, detail }) => name === "drag-ended" && detail.side === "right"), logged());
    pinch.release();
    restore("box", box);
    pinch.reach(AWAY);

    // A session that ends during a drag
    log.length = 0;
    pinch.reach(inBox);
    pinch.take();
}

async function runChecks() {
    // Dragging has to work also when the user has moved and turned
    get("rig").object3D.position.set(0.1, 0, 0.1);
    get("rig").object3D.updateMatrixWorld(true);
    scene.renderer.xr.getReferenceSpace = () => ({});
    scene.pause();

    for (const [name, dragger] of Object.entries(DRAGGERS)) {
        await useDevice(dragger.device, async () => {
            checkDragger(name, dragger);
            if (name === "grip") checkController();
            else await checkHand();
        });
        // useDevice has ended the session
        if (name === "pinch") check("the end of the session ends the drag", count("drag-ended", "box") === 1, logged());
    }

    // The hand is turned with the rig
    get("rig").object3D.rotation.y = Math.PI / 3;
    get("rig").object3D.updateMatrixWorld(true);
    await useDevice("pinching hand", async () => {
        const before = localPose("box");
        const point = centerOf(get("box")).add(vec(0, 0, -0.05));
        const rotation = turn(1, 0, 0, 0.5);
        DRAGGERS.pinch.reach(point);
        DRAGGERS.pinch.take();
        DRAGGERS.pinch.move(point.clone().add(vec(0.1, 0.2, 0.3)), rotation);
        // Rotation of the wrist is relative to the rig
        const rig = get("rig").object3D.quaternion;
        const inWorld = rig.clone().multiply(rotation).multiply(rig.clone().invert());
        check("a turned rig: position and rotation", isSameRotation(pose("box").rotation, inWorld)
            && isNear(pose("box").position, before.position.clone().sub(point).applyQuaternion(inWorld).add(point).add(vec(0.1, 0.2, 0.3))));
        DRAGGERS.pinch.release();
        restore("box", before);
    });
    get("rig").object3D.rotation.y = 0;

    get("html").removeAttribute("draggable");
    check("removing the component: the element is not a target any more", !get("html").classList.contains("clickable"));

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
