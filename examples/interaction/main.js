// One interaction for all devices (issue #144). The page runs every UI element with a simulated
// mouse, touchscreen, touchscreen in an AR session, controller, pointing finger and pinching hand.
// Elements can be tried also manually, on a computer, a phone or a headset.
import AFRAME from "aframe";
import "../../components/interaction.js";
import "../../components/autoXr.js";
import "../../components/controllers.js";
import "../../components/ar/hands.js";
import "../../components/stretchable.js";
import "../../primitives/ar-button.js";
import "../../primitives/ar-button-toggle.js";
import "../../primitives/ar-card.js";
import "../../primitives/ar-carousel.js";
import "../../primitives/ar-checkbox.js";
import "../../primitives/ar-dialog.js";
import "../../primitives/ar-list.js";
import "../../primitives/ar-menu.js";
import "../../primitives/ar-ratings.js";
import "../../primitives/ar-switch.js";
import "../../primitives/ar-tabs.js";
import "../../primitives/ar-textbox.js";

const { THREE } = AFRAME;
const icon = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2732%27 height=%2732%27%3E%3Ccircle cx=%2716%27 cy=%2716%27 r=%2712%27 fill=%27white%27/%3E%3C/svg%3E";
const findButton = (el, text) => [...el.querySelectorAll("sds-button")].find((button) => button.getAttribute("content") === text);
const buttonWith = (text) => (el) => findButton(el, text);
// Clicking the active tab does nothing
const inactiveTab = (el) => findButton(el, el.dataset.active === "Two" ? "One" : "Two");

// name: [html, element to press inside of it, event that proves it reacted]
const ELEMENTS = {
    button: [`<sds-button content="Button"></sds-button>`, (el) => el, "click"],
    switch: [`<sds-switch></sds-switch>`, (el) => el, "value-changed"],
    checkbox: [`<sds-checkbox></sds-checkbox>`, (el) => el, "value-changed"],
    ratings: [`<sds-ratings value="1" readonly="false"></sds-ratings>`, (el) => el, "rating-changed", 0.17],
    textbox: [`<sds-textbox label="Text" scale="0.4 0.4 0.4"></sds-textbox>`, (el) => el, "is-textbox-activated"],
    buttontoggle: [`<sds-buttontoggle buttons="One,Two" scale="0.6 0.6 0.6"></sds-buttontoggle>`, buttonWith("Two"), "buttonAction"],
    tabs: [`<sds-tabs tabitems="One,Two" scale="0.6 0.6 0.6"></sds-tabs>`, inactiveTab, "tab-changed"],
    menu: [`<sds-menu items="[{'icon':'${icon}','title':'One'},{'icon':'${icon}','title':'Two'}]" selectionmode="basic" scale="0.7 0.7 0.7"></sds-menu>`,
        (el) => el.querySelectorAll(".menu-item")[1], "select"],
    list: [`<sds-list items="One,Two" scale="0.4 0.4 0.4"></sds-list>`, (el) => el.querySelectorAll(".clickable")[1], "selected"],
    card: [`<sds-card title="Card" content="Text" buttons="Yes" scale="0.4 0.4 0.4"></sds-card>`, buttonWith("Yes"), "cardAction"],
    dialog: [`<sds-dialog title="Dialog" content="Text" buttons="Yes" scale="0.3 0.3 0.3"></sds-dialog>`, buttonWith("Yes"), "dialogAction"],
    carousel: [`<sds-carousel images="${icon},${icon}" scale="0.4 0.4 0.4"></sds-carousel>`, (el) => el.querySelectorAll(".clickable")[1], "change"],
};

const scene = document.createElement("a-scene");
scene.setAttribute("interaction", "");
scene.setAttribute("auto-xr", "autoEnter: false");
scene.innerHTML = `
  <a-entity id="rig" controllers hands>
    <a-entity id="camera" camera look-controls position="0 1.6 0"></a-entity>
  </a-entity>
  ${Object.entries(ELEMENTS).map(([name, [html]], i) =>
        `<a-entity id="${name}" position="${(i % 4 - 1.5) * 0.85} ${2.2 - Math.floor(i / 4) * 0.55} -2">${html}</a-entity>`).join("")}
  <a-box id="box" class="clickable" position="-1.2 0.55 -2" width="0.3" height="0.3" depth="0.1" color="#33658A"></a-box>
  <a-box id="stretch" stretchable position="-0.4 0.55 -2" width="0.3" height="0.3" depth="0.1" color="#ED7046"></a-box>
  <a-entity id="panel" class="clickable" position="0.6 0.55 -2" geometry="primitive: box; width: 0.8; height: 0.3; depth: 0.02" material="color: #888">
    <a-box id="inner" class="clickable" position="0 0 0.02" width="0.2" height="0.2" depth="0.02" color="#018A6C"></a-box>
  </a-entity>
  <a-box id="hidden" class="clickable" position="-1.2 0.55 -1.7" width="0.3" height="0.3" depth="0.1" visible="false"></a-box>
  <a-sky color="#dde3ea"></a-sky>`;
document.getElementById("app").appendChild(scene);

/* ---------- simulated devices ---------- */

const get = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition, detail = "") => results.push({ label: !condition && detail ? `${label}: ${detail}` : label, ok: !!condition });
const AWAY = new THREE.Vector3(0.4, 2.75, -2);

function centerOf(el, offsetX = 0) {
    el.object3D.updateWorldMatrix(true, true);
    // The keyboard belongs to the textbox too, but it lies below it
    const box = new THREE.Box3().setFromObject(el.getObject3D("border") ?? el.object3D);
    const center = box.getCenter(new THREE.Vector3());
    return new THREE.Vector3(center.x + offsetX, center.y, box.max.z);
}

const toScreen = (point) => {
    const p = point.clone().project(scene.camera);
    const bounds = scene.canvas.getBoundingClientRect();
    return { clientX: bounds.left + ((p.x + 1) / 2) * bounds.width, clientY: bounds.top + ((1 - p.y) / 2) * bounds.height };
};
const pointerEvent = (type, point, pointerType) => scene.canvas.dispatchEvent(new PointerEvent(type, {
    ...toScreen(point), pointerType, pointerId: pointerType === "touch" ? 7 : 1, button: type === "pointermove" ? -1 : 0, bubbles: true,
}));

// An XR session with only what the components read
const session = Object.assign(new EventTarget(), { inputSources: [], requestReferenceSpace: async () => ({}) });
function withFakeSession(isActive) {
    if (isActive) {
        scene.xrSession = session;
        scene.emit("enter-vr");
    } else {
        delete scene.xrSession;
        scene.emit("exit-vr");
    }
}
// Input sources point from `position` along -z. The rig is not at the origin, as in an app.
const rays = new Map();
const frame = {
    getPose: (space) => rays.has(space) ? { transform: { position: rays.get(space), orientation: new THREE.Quaternion() } } : null,
};
const inRig = (point) => get("rig").object3D.worldToLocal(point.clone());
function aimSource(space, point) {
    rays.set(space, inRig(point.clone().add(new THREE.Vector3(0, 0, 1))));
}

const screenSource = { targetRayMode: "screen", targetRaySpace: "screen" };
const handSource = { targetRayMode: "tracked-pointer", targetRaySpace: "hand", hand: new Map() };

// The tested hand is driven by hand: A-Frame gets no poses, so it does not overwrite these
const hand = { get el() { return get("right"); }, get controls() { return this.el.components["hand-tracking-controls"]; } };
function setFinger(point, isPointing = true) {
    hand.controls.hasPoses = true;
    hand.el.object3D.updateWorldMatrix(true, false);
    hand.controls.indexTipPosition.copy(hand.el.object3D.worldToLocal(point.clone()));
    hand.el.setAttribute("pointing", isPointing);
}
const tick = () => scene.components.interaction.tick(performance.now());
const controller = () => get("rightHand");
function aimController(point) {
    const el = controller();
    // The raycaster of a controller points slightly down: "0 -0.4 -1"
    el.object3D.position.copy(inRig(point.clone().add(new THREE.Vector3(0, 0.4, 1))));
    el.object3D.rotation.set(0, 0, 0);
    el.object3D.updateWorldMatrix(true, true);
    // A paused raycaster does not notice new elements
    el.components.raycaster.setDirty();
    el.components.raycaster.checkIntersections();
}

// Each device: move to a point, press, release
const DEVICES = {
    mouse: {
        source: "mouse", side: null, button: null,
        move: (point) => { pointerEvent("pointermove", point, "mouse"); tick(); },
        down: (point) => pointerEvent("pointerdown", point, "mouse"),
        up: (point) => pointerEvent("pointerup", point, "mouse"),
    },
    touchscreen: {
        source: "touch", side: null, button: null,
        move: (point) => { pointerEvent("pointermove", point, "touch"); tick(); },
        down: (point) => pointerEvent("pointerdown", point, "touch"),
        up: (point) => pointerEvent("pointerup", point, "touch"),
    },
    "touchscreen in AR": {
        source: "touch", side: null, button: null, isXR: true,
        move: (point) => { aimSource("screen", point); tick(); },
        down: (point) => { aimSource("screen", point); session.dispatchEvent(Object.assign(new Event("selectstart"), { inputSource: screenSource, frame })); },
        up: (point) => { aimSource("screen", point); session.dispatchEvent(Object.assign(new Event("selectend"), { inputSource: screenSource, frame })); },
    },
    controller: {
        source: "controller", side: "right", button: "trigger", isXR: true,
        move: (point) => { aimController(point); tick(); },
        down: () => controller().emit("triggerdown"),
        up: () => controller().emit("triggerup"),
    },
    "pinching hand": {
        source: "hand", side: "right", button: null, isXR: true,
        move: (point) => { setFinger(AWAY, false); aimSource("hand", point); tick(); },
        down: () => hand.el.emit("pinchstarted", { position: new THREE.Vector3(), wristRotation: new THREE.Quaternion() }),
        up: () => hand.el.emit("pinchended", {}),
    },
    finger: {
        source: "hand", side: "right", button: null, isXR: true,
        move: (point) => { setFinger(point.clone().add(new THREE.Vector3(0, 0, 0.2))); tick(); },
        down: (point) => { setFinger(point.clone().add(new THREE.Vector3(0, 0, 0.005))); tick(); },
        up: (point) => { setFinger(point.clone().add(new THREE.Vector3(0, 0, 0.2))); tick(); },
    },
};

function click(device, point) {
    device.move(point);
    device.down(point);
    device.up(point);
}
async function useDevice(name, callback) {
    const device = DEVICES[name];
    if (device.isXR) {
        withFakeSession(true);
        hand.el.setAttribute("tracked-controls", "hand: right; handTrackingEnabled: true");
        hand.el.components["tracked-controls"].controller = handSource;
        Object.defineProperty(scene, "frame", { configurable: true, get: () => frame, set() {} });
    }
    await callback(device);
    device.move(AWAY);
    if (device.isXR) {
        hand.controls.hasPoses = false;
        hand.el.removeAttribute("tracked-controls");
        rays.clear();
        aimController(AWAY);
        delete scene.frame;
        withFakeSession(false);
    }
}

const NAMES = ["hover-started", "hover-ended", "press-started", "press-ended", "click"];
const log = [];
NAMES.forEach((name) => scene.addEventListener(name, (event) => {
    if (event.target.id) log.push({ name, id: event.target.id, detail: event.detail });
}));
const logged = () => log.map(({ name, id }) => `${name} ${id}`).join(", ");
const count = (name, id) => log.filter((entry) => entry.name === name && entry.id === id).length;

/* ---------- checks ---------- */

async function checkElement(name, deviceName, device) {
    const [, findTarget, eventName, offsetX = 0] = ELEMENTS[name];
    const root = get(name).firstElementChild;
    // The dialog closes after a click, the textbox stays active until a click elsewhere
    if (name === "dialog") {
        root.emit("open-dialog");
        await wait(700);
    }
    const target = findTarget(root);
    if (name === "tabs") root.dataset.active = target.getAttribute("content");
    let count = 0;
    const listener = () => count++;
    root.addEventListener(eventName, listener);
    click(device, centerOf(target, offsetX));
    root.removeEventListener(eventName, listener);
    check(`${name}: ${deviceName}`, count === 1, `${eventName} ${count}×`);
    device.move(AWAY);
    if (name === "textbox") {
        const { data } = root.components.textbox;
        await wait(100);
        const keys = root.querySelectorAll(".sds-key");
        if (keys.length) {
            const [first, second] = [centerOf(keys[0]), centerOf(keys[1])];
            const clicked = [];
            const listener = (event) => clicked.push(event.target);
            root.addEventListener("click", listener);
            click(device, first);
            click(device, first.lerp(second, 0.5));
            // The edge of a key can be closer to the centre of the row than to the centre of the key
            const middle = centerOf(keys[4]).lerp(centerOf(keys[5]), 0.4);
            const beforeMiddle = clicked.length;
            click(device, middle);
            root.removeEventListener("click", listener);
            // Fingers have a tolerance, so between two keys they press one of them
            check(`textbox: ${deviceName} presses a key, and between two keys it does not close the keyboard`,
                clicked[0] === keys[0] && clicked[beforeMiddle] === keys[4] && !clicked.includes(root) && data.isactivated);
        } else check(`textbox: ${deviceName} opens the keyboard`, false);
        click(device, AWAY);
        // A finger in the air is not a click
        if (deviceName === "finger") scene.emit("click-nothing");
        else check(`textbox: ${deviceName} closes the keyboard by a click elsewhere`, !data.isactivated);
    }
    if (name === "dialog") await wait(500);
    await wait(20);
}

async function checkEvents(deviceName, device) {
    const point = centerOf(get("box"));
    log.length = 0;
    click(device, point);
    device.move(AWAY);
    const isTouch = device.source === "touch";
    const isFinger = deviceName === "finger";
    const press = isFinger ? "press-started box, click box, press-ended box" : "press-started box, press-ended box, click box";
    check(`${deviceName}: order of events`, logged() === (isTouch ? press : `hover-started box, ${press}, hover-ended box`), logged());

    const detail = log.find(({ name }) => name === "click")?.detail ?? {};
    const isNear = detail.point?.distanceTo(point) < 0.05;
    check(`${deviceName}: detail of the click`,
        detail.source === device.source && detail.side === device.side && detail.button === device.button && isNear
        && (device.side ? detail.sourceEl?.isEntity : detail.sourceEl === null),
        JSON.stringify({ source: detail.source, side: detail.side, button: detail.button, point: detail.point }));

    let clicksBeside = 0;
    const listener = () => clicksBeside++;
    scene.addEventListener("click-nothing", listener);
    click(device, AWAY);
    scene.removeEventListener("click-nothing", listener);
    check(`${deviceName}: click-nothing`, clicksBeside === (isFinger ? 0 : 1), `${clicksBeside}×`);
    if (isFinger) return;
    log.length = 0;
    device.move(point);
    device.down(point);
    device.move(AWAY);
    device.up(AWAY);
    check(`${deviceName}: moving away before the release cancels the click`, count("press-ended", "box") === 1 && !count("click", "box"), logged());
    log.length = 0;
    device.move(AWAY);
    device.down(AWAY);
    device.move(point);
    device.up(point);
    check(`${deviceName}: a press started elsewhere does not click`, !count("click", "box") && !count("press-started", "box"), logged());
}

async function checkController(device) {
    const point = centerOf(get("box"));
    device.move(point);
    log.length = 0;
    ["grip", "abutton", "menu"].forEach((button) => ["down", "up"].forEach((state) => controller().emit(`${button}${state}`)));
    check("controller: other buttons only press",
        !count("click", "box") && log.filter(({ name }) => name === "press-started").map(({ detail }) => detail.button).join() === "grip,a,menu", logged());

    log.length = 0;
    device.down();
    controller().emit("controllerdisconnected", { name: "test" });
    device.up();
    check("controller: disconnecting cancels the click", count("press-ended", "box") === 1 && !count("click", "box"), logged());

    // Aiming at a corner stretches the box, aiming at its middle clicks
    const stretchEvents = [];
    ["stretch-started", "stretch-ended"].forEach((name) => get("stretch").addEventListener(name, () => stretchEvents.push(name)));
    log.length = 0;
    device.move(centerOf(get("stretch")).add(new THREE.Vector3(0.145, 0.145, 0)));
    device.down();
    device.up();
    check("controller: stretching does not click", stretchEvents.join() === "stretch-started,stretch-ended" && !count("click", "stretch"),
        `${stretchEvents.join()}; ${logged()}`);
    log.length = 0;
    click(device, centerOf(get("stretch")));
    check("controller: a stretchable box can be clicked", count("click", "stretch") === 1, logged());
}

async function checkFinger(device) {
    const touch = (point, isPointing) => { setFinger(point, isPointing); tick(); };
    const box = centerOf(get("box"));
    device.move(box);
    log.length = 0;
    touch(box, false);
    touch(box, true);
    check("finger: a hand that does not point hovers, but does not click", count("hover-started", "box") === 1 && !count("click", "box"), logged());

    device.up(box);
    log.length = 0;
    const edge = (z) => box.clone().add(new THREE.Vector3(0, 0, z));
    [0.019, 0.022, 0.018, 0.023, 0.019].forEach((z) => touch(edge(z)));
    check("finger: trembling on the edge clicks once", count("click", "box") === 1, logged());
    hand.controls.hasPoses = false;
    tick();
    touch(box);
    check("finger: a short loss of tracking does not click again", count("click", "box") === 1, logged());
    device.up(box);

    const inner = centerOf(get("inner"));
    log.length = 0;
    click(device, inner);
    check("finger: the innermost element is clicked", count("click", "inner") === 1 && !count("click", "panel"), logged());
    log.length = 0;
    const left = inner.clone().add(new THREE.Vector3(-0.3, 0, -0.02));
    device.move(left);
    touch(left);
    touch(inner);
    check("finger: sliding from one element to another clicks only the first one", count("click", "panel") === 1 && !count("click", "inner"), logged());
    device.up(inner);

    log.length = 0;
    touch(box, false);
    hand.el.emit("pinchstarted", { position: new THREE.Vector3(), wristRotation: new THREE.Quaternion() });
    hand.el.emit("pinchended", {});
    check("pinch inside of an element does not click", !count("click", "box"), logged());
}

async function runChecks() {
    get("rig").object3D.position.set(0.1, 0, 0.1);
    get("rig").object3D.updateMatrixWorld(true);
    scene.renderer.xr.getReferenceSpace = () => ({});
    // Only the simulated input is tested
    scene.pause();

    for (const deviceName of Object.keys(DEVICES)) {
        await useDevice(deviceName, async (device) => {
            for (const name of Object.keys(ELEMENTS)) await checkElement(name, deviceName, device);
            await checkEvents(deviceName, device);
            if (deviceName === "controller") await checkController(device);
            if (deviceName === "finger") await checkFinger(device);
        });
    }

    const { mouse } = DEVICES;
    const box = centerOf(get("box"));
    log.length = 0;
    click(mouse, box);
    check("a hidden element in front is ignored", count("click", "box") === 1 && !count("click", "hidden"), logged());

    scene.setAttribute("interaction", "sources", ["touch"]);
    log.length = 0;
    click(mouse, box);
    check("a device missing in `sources` is ignored", log.length === 0, logged());
    click(DEVICES.touchscreen, box);
    check("a device listed in `sources` works", count("click", "box") === 1, logged());
    scene.setAttribute("interaction", "sources", ["mouse", "touch", "controller", "hand"]);

    let clicksBeside = 0;
    const listener = () => clicksBeside++;
    scene.addEventListener("click-nothing", listener);
    mouse.move(AWAY);
    mouse.down(AWAY);
    const end = AWAY.clone().add(new THREE.Vector3(0.3, 0, 0));
    mouse.move(end);
    mouse.up(end);
    scene.removeEventListener("click-nothing", listener);
    check("turning the camera with the mouse is not a click", clicksBeside === 0);

    log.length = 0;
    mouse.move(box);
    scene.removeAttribute("interaction");
    check("removing the component ends the hover", logged() === "hover-started box, hover-ended box", logged());
    log.length = 0;
    pointerEvent("pointerdown", box, "mouse");
    pointerEvent("pointerup", box, "mouse");
    check("nothing is emitted after the component is removed", log.length === 0, logged());

    scene.setAttribute("interaction", "");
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

const start = () => setTimeout(() => runChecks().catch((error) => check(`error: ${error.stack}`, false)).then(showResults), 2500);
if (scene.hasLoaded) start();
else scene.addEventListener("loaded", start);
