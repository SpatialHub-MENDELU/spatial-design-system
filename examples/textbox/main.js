// Text field with its keyboard. Click a field and write with the keys at the bottom of the view.
// The page checks the size of the text, the position of the cursor and where the keyboard is.
import AFRAME from "aframe";
import "../../primitives/ar-textbox.js";
import "../../components/interaction.js";
import "../../components/autoXr.js";

const { THREE } = AFRAME;

const SIZES = ["small", "medium", "large", "extra-large"];
const scene = document.createElement("a-scene");
scene.setAttribute("interaction", "");
scene.setAttribute("auto-xr", "autoEnter: false");
scene.innerHTML = `
  <a-entity id="rig"><a-camera id="camera" position="0 1.6 0"></a-camera></a-entity>
  ${SIZES.map((size, i) => `<sds-textbox id="${size}" size="${size}" label="Label" position="-1.4 ${2.7 - i * 0.5} -3"></sds-textbox>`).join("")}
  <sds-textbox id="dark" variant="dark" label="Dark" position="1.4 2.7 -3"></sds-textbox>
  <sds-textbox id="colors" label="Colors" primary="#7B2CBF" textcolor="#7B2CBF" position="1.4 2.2 -3"></sds-textbox>
  <sds-textbox id="below" label="Keyboard below" keyboardplacement="textbox" position="1.4 1.7 -3" rotation="0 -20 0" scale="0.8 0.8 0.8"></sds-textbox>
  <a-sky color="#b7c9d9"></a-sky>`;
document.getElementById("app").appendChild(scene);

const get = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition, detail = "") => results.push({ label: !condition && detail !== "" ? `${label}: ${detail}` : label, ok: !!condition });
const near = (a, b, tolerance = 0.002) => Math.abs(a - b) <= tolerance;

const textbox = (id) => get(id).components.textbox;
const keyboard = (id) => get(id).components.virtualKeyboard;
const textMesh = (id) => textbox(id).textEl.getObject3D("mesh");
const press = (id, ...keys) => keys.forEach((key) => get(id).querySelector(`.sds-key[data-key="${CSS.escape(key)}"]`).emit("click"));
const cursorX = (id) => textbox(id).cursorEl.object3D.position.x;
async function until(condition) {
    for (let i = 0; i < 60 && !condition(); i++) await wait(50);
    return condition();
}
const isLaidOut = (id, text) => until(() => textMesh(id)?.textRenderInfo?.parameters.text === text);
// Visible part of the text in the space of the textbox
function textBounds(id) {
    const [minX, minY, maxX, maxY] = textMesh(id).textRenderInfo.visibleBounds;
    const { x, y } = textbox(id).textEl.object3D.position;
    const clip = textMesh(id).clipRect;
    return { minX: Math.max(minX, clip[0]) + x, maxX: Math.min(maxX, clip[2]) + x, minY: minY + y, maxY: maxY + y };
}

function keyboardInView(id) {
    const { camera } = scene;
    const el = keyboard(id).keyboard;
    camera.updateWorldMatrix(true, false);
    el.object3D.updateWorldMatrix(true, true);
    const center = new THREE.Vector3().setFromMatrixPosition(el.object3D.matrixWorld);
    const inCamera = center.clone().applyMatrix4(camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
        new THREE.Vector3(x * 1.125, y * 0.45, 0).applyMatrix4(el.object3D.matrixWorld).project(camera));
    const width = el.object3D.getWorldScale(new THREE.Vector3()).x * 2.25;
    return { center, inCamera, corners, width, isInside: corners.every((c) => Math.abs(c.x) <= 1 && Math.abs(c.y) <= 1) };
}

async function checkText() {
    for (const id of SIZES) {
        const box = textbox(id);
        await isLaidOut(id, "Label");
        const { minX, minY, maxY } = textBounds(id);
        check(`${id}: the text takes 40 % of the height`, near(textMesh(id).fontSize / box.height, 0.4));
        check(`${id}: vertically centered`, near((minY + maxY) / 2, 0, box.height * 0.08), `${(minY + maxY) / 2} of ${box.height}`);
        check(`${id}: starts at the left padding`, near(minX, -box.width / 2 + box.height * 0.35, box.height * 0.1), minX);
        check(`${id}: the cursor is as high as the text`, near(box.cursorEl.object3D.scale.y / (box.height * 0.4), 1.25));
    }

    const id = "medium";
    const box = textbox(id);
    const changes = [];
    get(id).addEventListener("text-changed", (event) => changes.push(event.detail.value));
    get(id).emit("click");
    check("a click opens the keyboard", box.isActive && keyboard(id).keyboard && get(id).querySelectorAll(".sds-key").length === 33, get(id).querySelectorAll(".sds-key").length);
    check("the border is visible", get(id).getObject3D("border").visible);
    check("letters do not move the camera", get("camera").getAttribute("wasd-controls").enabled === false);
    const left = -box.width / 2 + box.height * 0.35;
    check("empty: the cursor is at the start", near(cursorX(id), left));

    press(id, "h", "i", "SPACE");
    check("written text", box.value === "hi " && changes.join() === "h,hi,hi ", JSON.stringify(changes));
    await isLaidOut(id, "hi ");
    const carets = [...textMesh(id).textRenderInfo.caretPositions];
    check("the cursor is behind the text, also behind a space", near(cursorX(id) - left, carets[9]) && carets[9] > carets[5], `${cursorX(id) - left}, ${carets}`);
    press(id, "<", "<");
    check("the cursor moves by characters", near(cursorX(id) - left, carets[1]));
    press(id, "o");
    await isLaidOut(id, "hoi ");
    check("inserts at the cursor", box.value === "hoi " && box.cursor === 2, box.value);
    press(id, "DEL");
    check("deletes before the cursor", box.value === "hi " && box.cursor === 1, box.value);
    press(id, "<", "<", "<", "DEL");
    check("nothing happens before the start", box.value === "hi " && box.cursor === 0, box.value);
    press(id, ">", ">", ">", ">", "DEL", "DEL", "DEL");
    check("deleting everything shows the label", box.value === "" && textMesh(id).text === "Label");
    await isLaidOut(id, "Label");
    check("deleted: the cursor is at the start", near(cursorX(id), left));

    press(id, "^", "a", "b", "CPS", "c", "d", "^", "e", "CPS", "f");
    check("shift for one letter, caps lock until it is switched off", box.value === "AbCDef", box.value);
    press(id, "123", "1", "@", "ABC", "x");
    check("symbols", box.value === "AbCDef1@x", box.value);

    box.setValue("The quick brown fox jumps over the lazy dog", 43);
    await isLaidOut(id, box.value);
    const right = box.width / 2 - box.height * 0.35;
    let bounds = textBounds(id);
    check("a long text stays inside", bounds.minX >= -box.width / 2 && bounds.maxX <= box.width / 2, JSON.stringify(bounds));
    check("a long text: its end is visible", near(cursorX(id), right) && box.scroll > 0, `${cursorX(id)}, ${right}`);
    for (let i = 0; i < 43; i++) press(id, "<");
    bounds = textBounds(id);
    check("a long text: the cursor scrolls it back to the start", near(cursorX(id), left) && box.scroll === 0 && bounds.maxX <= box.width / 2, `${cursorX(id)}, ${box.scroll}`);

    get("large").emit("click");
    check("only one field is active", !box.isActive && textbox("large").isActive && document.querySelectorAll(".sds-keyboard").length === 1);
    scene.emit("click-nothing");
    check("a click elsewhere closes the keyboard", !textbox("large").isActive && document.querySelectorAll(".sds-keyboard").length === 0);
    check("the camera moves again", get("camera").getAttribute("wasd-controls").enabled === true);

    get(id).setAttribute("size", "small");
    get(id).setAttribute("width", "2");
    await wait(300);
    check("size and width change", near(box.width, 2) && near(box.height, 0.20625) && near(textMesh(id).fontSize, 0.0825) && box.value.length === 43, `${box.width} × ${box.height}`);
}

function checkColors() {
    const color = (id, name = "mesh") => `#${get(id).getObject3D(name).material.color.getHexString()}`;
    check("dark variant", color("dark") === "#545454" && textbox("dark").textEl.getAttribute("troika-text").color === "white", color("dark"));
    check("own colors", color("colors", "border") === "#7b2cbf" && textbox("colors").textEl.getAttribute("troika-text").color === "#7B2CBF");
    get("dark").setAttribute("variant", "light");
}

async function checkKeyboard() {
    const camera = get("camera").object3D;
    get("large").emit("click");
    await wait(100);
    let view = keyboardInView("large");
    check("keyboard: 0.3 m from the user", near(-view.inCamera.z, 0.3), view.inCamera.toArray());
    check("keyboard: inside the view, in its lower half", view.isInside && view.corners.every((c) => c.y < 0), JSON.stringify(view.corners));
    camera.rotation.set(0.3, 1, 0, "YXZ");
    camera.position.set(1, 1.2, 0.5);
    get("large").setAttribute("rotation", "10 50 20");
    keyboard("large").tick(0, 16);
    view = keyboardInView("large");
    check("keyboard on a screen: follows the camera at once, also in a rotated field", view.isInside && near(-view.inCamera.z, 0.3), view.inCamera.toArray());
    get("large").setAttribute("rotation", "0 0 0");

    // A phone held upright has a narrow view
    const { aspect } = scene.camera;
    scene.camera.aspect = 0.46;
    scene.camera.updateProjectionMatrix();
    keyboard("large").tick(0, 16);
    view = keyboardInView("large");
    check("keyboard on a phone: fits into the width", view.isInside && view.corners[1].x > 0.9, view.corners[1].x);
    scene.camera.aspect = aspect;
    scene.camera.updateProjectionMatrix();

    // Headset
    const session = scene.xrSession;
    scene.xrSession = { interactionMode: "world-space", inputSources: [] };
    camera.position.set(0, 1.6, 0);
    camera.rotation.set(0, 0, 0);
    keyboard("large").open();
    const center = () => keyboardInView("large").center;
    const start = center();
    check("keyboard in a headset: below the eyes, 0.3 m from them", near(start.distanceTo(new THREE.Vector3(0, 1.6, 0)), 0.3) && near(start.y, 1.45) && start.z < 0, start.toArray());
    scene.xrSession.inputSources.push({ gripSpace: {} });
    keyboard("large").tick(0, 100);
    const distance = center().distanceTo(new THREE.Vector3(0, 1.6, 0));
    check("keyboard with controllers: farther, so that they can point at it", near(distance, 0.6), distance);
    scene.xrSession.inputSources.length = 0;
    keyboard("large").tick(0, 100);
    const pitch = pitchOf("large");
    check("keyboard in a headset: faces the eyes", near(pitch, -30, 0.1), pitch);
    camera.rotation.set(-0.6, 0.3, 0, "YXZ");
    camera.position.x = 0.05;
    keyboard("large").tick(0, 100);
    check("keyboard in a headset: stays when the user looks at it or moves slightly", near(center().distanceTo(start), 0), center().toArray());
    camera.rotation.set(0, Math.PI / 2, 0, "YXZ");
    keyboard("large").tick(0, 100);
    const first = center().distanceTo(start);
    for (let i = 0; i < 40; i++) keyboard("large").tick(0, 100);
    const end = center();
    check("keyboard in a headset: follows a turn smoothly", first > 0.01 && first < 0.3 && end.x < -0.18 && near(end.z, 0, 0.02), `${first}, ${end.toArray()}`);
    scene.xrSession = session;
    scene.emit("click-nothing");
    camera.rotation.set(0, 0, 0);
    camera.position.set(0, 1.6, 0);

    get("below").emit("click");
    await wait(200);
    view = keyboardInView("below");
    const field = get("below").object3D.getWorldPosition(new THREE.Vector3());
    const panel = keyboard("below").panel.object3D.getWorldPosition(new THREE.Vector3());
    check("keyboard below the field", panel.y < field.y - 0.3 && near(panel.x, field.x, 0.4) && near(panel.z, field.z, 0.4), `${panel.toArray()}, ${field.toArray()}`);
    scene.emit("click-nothing");

    const inputs = () => document.querySelectorAll("body > input").length;
    const before = inputs();
    get("small").remove();
    await wait(50);
    check("a removed field leaves nothing", inputs() === before - 1);
}
function pitchOf(id) {
    const quaternion = keyboard(id).keyboard.object3D.getWorldQuaternion(new THREE.Quaternion());
    return THREE.MathUtils.radToDeg(new THREE.Euler().setFromQuaternion(quaternion, "YXZ").x);
}

async function runChecks() {
    await checkText();
    checkColors();
    await checkKeyboard();
    if (new URLSearchParams(location.search).has("open")) get("large").emit("click");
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
