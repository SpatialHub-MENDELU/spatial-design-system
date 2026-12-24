// One room to try everything about interaction and movement by hand, on any device: a mouse, a touchscreen,
// controllers and hands. The board on the left recognises what was done, and by which device.
import AFRAME from "aframe";
import "aframe-troika-text";
import "../../components/interaction.js";
import "../../components/clickable.js";
import "../../components/hoverable.js";
import "../../components/draggable.js";
import "../../components/stretchable.js";
import "../../components/attachTo.js";
import "../../components/controllers.js";
import "../../components/controllerMovement.js";
import "../../components/controllerTeleport.js";
import "../../components/ar/hands.js";
import "../../primitives/ar-button.js";
import "../../primitives/ar-switch.js";
import "../../primitives/ar-checkbox.js";
import "../../primitives/ar-ratings.js";
import "../../primitives/ar-menu.js";
import "../../primitives/ar-textbox.js";
import { stringifyForHTML } from "../../utils/utils.js";

const TASKS = {
    button: "Click the button",
    cancel: "Press the button, move away, release: no click",
    switch: "Turn the switch",
    rating: "Give 4 stars",
    menu: "Choose an item in the round menu",
    type: "Write hi in the text field",
    drag: "Drag the red box",
    stretch: "Stretch the orange box by its corner",
    walk: "Walk (left thumbstick)",
    rotate: "Rotate (right thumbstick, left or right)",
    fly: "Fly up into the ring (right thumbstick up)",
    land: "Fly back down",
    teleport: "Teleport to a blue pad (point at it, press A)",
};
const SOURCES = { mouse: "mouse", touch: "touch", controller: "controllers", hand: "hands" };
const GREEN = "#0B6B53";
const isEmbedded = window.parent !== window;

const label = (text, position, size = 0.055, color = "#22302C") =>
    `<a-troika-text value="${text}" position="${position}" font-size="${size}" color="${color}" align="center" anchor="center"></a-troika-text>`;
const menuItems = ["A", "B", "C", "D"].map((title) => ({ color: "white", title, textColor: "black" }));
const rowY = (index) => 0.62 - index * 0.105;

const scene = document.createElement("a-scene");
scene.setAttribute("interaction", "");
scene.setAttribute("xr-mode-ui", isEmbedded ? "enabled: false" : "XRMode: xr");
scene.innerHTML = `
  <a-entity id="rig" controllers hands>
    <a-camera id="camera" look-controls wasd-controls="enabled: false"></a-camera>
    <a-entity controller-movement="fly: true"></a-entity>
    <a-entity controller-teleport="hand: right; button: a"></a-entity>
  </a-entity>

  <a-sky color="#DDEBE5"></a-sky>
  <a-plane class="teleportable" rotation="-90 0 0" width="16" height="16" color="#A9C9BC"></a-plane>
  <a-cylinder class="teleportable" position="-2.6 0.02 1.5" radius="0.6" height="0.04" color="#3A7CA5"></a-cylinder>
  <a-cylinder class="teleportable" position="2.6 0.25 1.5" radius="0.6" height="0.5" color="#3A7CA5"></a-cylinder>
  <a-torus position="0 3.6 -1.2" radius="0.7" radius-tubular="0.03" rotation="90 0 0" color="#F2B632"></a-torus>

  <a-entity position="0 1.65 -2">
    <a-plane width="2.3" height="1.35" position="0 0 -0.06" color="#FFFFFF"></a-plane>
    <sds-button id="button" position="-0.6 0.36 0" size="small" primary="${GREEN}" content="Click me"></sds-button>
    ${label("not clicked", "-0.6 0.12 0", 0.05).replace("<a-troika-text", '<a-troika-text id="clicks"')}
    <sds-switch id="switch" position="-0.6 -0.12 0" size="small" primary="${GREEN}"></sds-switch>
    <sds-ratings id="rating" position="-0.6 -0.42 0" size="small" activecolor="#F2B632"></sds-ratings>
    <sds-menu id="menu" position="0.6 0 0" scale="0.8 0.8 0.8" layout="circle" color="${GREEN}" activecolor="#F2B632" showtext="true" items="${stringifyForHTML(menuItems)}"></sds-menu>
  </a-entity>

  <a-entity position="1.75 1.65 -1.35" rotation="0 -50 0">
    <a-plane width="1.3" height="0.6" position="0 0 -0.06" color="#FFFFFF"></a-plane>
    <sds-textbox id="textbox" position="0 0 0" size="small" width="1" label="Write hi" primary="${GREEN}"></sds-textbox>
  </a-entity>

  <a-box position="0 0.86 -0.62" width="0.9" height="0.03" depth="0.4" color="#8C6A4F"></a-box>
  <a-box id="drag" draggable hoverable position="-0.22 0.96 -0.6" width="0.14" height="0.14" depth="0.14" color="#D1495B"></a-box>
  <a-box id="stretch" stretchable position="0.22 0.98 -0.6" width="0.16" height="0.16" depth="0.16" color="#ED8B2D"></a-box>
  ${label("drag", "-0.22 0.9 -0.41", 0.03, "#FFFFFF").replace("anchor", 'rotation="-90 0 0" anchor')}
  ${label("stretch", "0.22 0.9 -0.41", 0.03, "#FFFFFF").replace("anchor", 'rotation="-90 0 0" anchor')}

  <a-entity id="board" position="-1.75 1.65 -1.35" rotation="0 50 0">
    <a-plane width="1.6" height="1.65" color="${GREEN}"></a-plane>
    <a-troika-text id="progress" value="" position="-0.72 0.74 0.01" font-size="0.07" color="#FFFFFF" anchor="left"></a-troika-text>
    ${Object.entries(TASKS).map(([id, text], index) => `
      <a-circle id="dot-${id}" position="-0.69 ${rowY(index)} 0.01" radius="0.02" color="#4F9683"></a-circle>
      <a-troika-text id="task-${id}" value="${text}" position="-0.63 ${rowY(index)} 0.01" font-size="0.043" color="#CFE6DE" anchor="left"></a-troika-text>`).join("")}
  </a-entity>

  <a-entity id="wrist" attach-to="side: left; offset: 0 0.08 0; faceCamera: true">
    <a-plane width="0.12" height="0.04" color="${GREEN}"></a-plane>
    <a-troika-text id="wrist-text" value="" position="0 0 0.002" font-size="0.018" color="#FFFFFF" anchor="center"></a-troika-text>
  </a-entity>`;
document.getElementById("app").appendChild(scene);

const get = (id) => document.getElementById(id);
const done = {}; // Devices by the task
window.__done = done;

function finish(task, source) {
    const sources = (done[task] ??= new Set());
    if (sources.has(source)) return;
    sources.add(source);
    get(`dot-${task}`).setAttribute("color", "#F2B632");
    get(`task-${task}`).setAttribute("troika-text", { value: `${TASKS[task]} (${[...sources].map((name) => SOURCES[name]).join(", ")})`, color: "#FFFFFF" });
    // A page which embeds the room can note it
    if (isEmbedded) window.parent.postMessage({ type: "sds-test-room", task, source }, "*");
    showProgress();
}

function showProgress() {
    const text = `Done ${Object.keys(done).length} of ${Object.keys(TASKS).length}`;
    get("progress").setAttribute("troika-text", "value", text);
    get("wrist-text").setAttribute("troika-text", "value", text);
}

/* ---------- elements ---------- */

let clicks = 0;
get("button").addEventListener("click", ({ detail }) => {
    clicks++;
    get("clicks").setAttribute("troika-text", "value", `clicked ${clicks}x`);
    finish("button", detail.source);
});
get("button").addEventListener("press-ended", ({ detail }) => {
    const before = clicks;
    // The click comes right after the end of the press
    setTimeout(() => { if (clicks === before) finish("cancel", detail.source); }, 50);
});

// Events of the values do not say which device was used, the last click does
let lastSource = "mouse";
scene.addEventListener("click", ({ detail, target }) => {
    if (!SOURCES[detail?.source]) return;
    lastSource = detail.source;
    if (target.closest("#menu")) finish("menu", lastSource);
}, true);
const later = (callback) => setTimeout(callback, 0);
get("switch").addEventListener("value-changed", () => later(() => finish("switch", lastSource)));
get("rating").addEventListener("rating-changed", ({ detail }) => { if (detail.value === 4) later(() => finish("rating", lastSource)); });
get("textbox").addEventListener("text-changed", ({ detail }) => {
    if (detail.value.trim().toLowerCase() === "hi") later(() => finish("type", lastSource));
});
get("drag").addEventListener("drag-ended", ({ detail }) => finish("drag", detail.source));
get("stretch").addEventListener("stretch-ended", ({ detail }) => finish("stretch", detail.source));

/* ---------- movement ---------- */

const rig = get("rig").object3D;
const last = rig.position.clone();
let walked = 0;
let rotated = 0;
let lastAngle = 0;
let hasFlown = false;
scene.addEventListener("teleported", () => {
    last.copy(rig.position);
    finish("teleport", "controller");
});
setInterval(() => {
    walked += Math.hypot(rig.position.x - last.x, rig.position.z - last.z);
    rotated += Math.abs(rig.rotation.y - lastAngle);
    last.copy(rig.position);
    lastAngle = rig.rotation.y;
    if (walked > 0.7) finish("walk", "controller");
    if (rotated > 0.4) finish("rotate", "controller");
    if (rig.position.y > 1.5) hasFlown = true;
    if (hasFlown) finish("fly", "controller");
    if (hasFlown && rig.position.y < 0.6) finish("land", "controller");
}, 200);

if (scene.hasLoaded) showProgress();
else scene.addEventListener("loaded", showProgress);
