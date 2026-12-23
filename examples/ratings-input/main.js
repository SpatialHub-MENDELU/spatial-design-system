// Rating stars with every input method (issue #140):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/140
//
// On load, the page simulates a tap (touch-raycaster), a mouse click (A-Frame
// cursor), a finger poke (finger-touch) and a controller trigger
// (vr-interactive) and reports OK/FAIL in the overlay. The stars can also be
// tapped or clicked manually.
import "../../primitives/ar-ratings.js";
import "../../components/ar/touch-raycaster.js";
import "../../components/finger-touch.js";
import "../../components/vrinteractive.js";

const app = document.getElementById("app");
const report = document.getElementById("report");
const params = new URLSearchParams(location.search);
// The mouse cursor and the touch raycaster would both react to a real tap, so
// only one of them is active at a time: add ?mouse to try the A-Frame cursor.
const useMouse = params.has("mouse");

const scene = document.createElement("a-scene");
if (!useMouse) scene.setAttribute("touch-raycaster", "");
scene.innerHTML = `
  ${useMouse ? `<a-entity raycaster="objects: .clickable" cursor="rayOrigin: mouse; fuse: false;"></a-entity>` : ""}
  <a-entity camera position="0 1.6 0"></a-entity>
  <a-ar-ratings id="flat" value="0" size="large" position="0 1.9 -1.5"></a-ar-ratings>
  <a-ar-ratings id="rotated" value="0" size="large" position="0 1.6 -1.5" rotation="0 35 20" scale="0.8 0.8 0.8"></a-ar-ratings>
  <a-ar-ratings id="readonly" value="2" size="large" readonly="true" position="0 1.3 -1.5"></a-ar-ratings>
  <a-entity id="fakeHand" pointing="true"></a-entity>
  <a-sky color="#dde3ea"></a-sky>
`;
app.appendChild(scene);

const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const errors = [];
window.addEventListener("error", (e) => errors.push(e.message));

const get = (id) => document.getElementById(id);
const value = (id) => get(id).getAttribute("ratings").value;
const starWorld = (id, index) => {
    const star = get(id).components.ratings.stars[index];
    star.updateWorldMatrix(true, false);
    return star.getWorldPosition(new THREE.Vector3());
};
const pointer = (type, id, index) => {
    const p = starWorld(id, index).project(scene.camera);
    const init = {
        clientX: ((p.x + 1) / 2) * window.innerWidth,
        clientY: ((1 - p.y) / 2) * window.innerHeight,
        bubbles: true,
    };
    const Event = type.startsWith("pointer") ? PointerEvent : MouseEvent;
    scene.canvas.dispatchEvent(new Event(type, init));
};
const poke = (id, index, offset = [0, 0, 0]) => get(id).emit("hand-hover-started", {
    hand: get("fakeHand"),
    side: "right",
    point: starWorld(id, index).add(new THREE.Vector3(...offset)),
}, false);

async function runChecks() {
    const changes = [];
    scene.addEventListener("rating-changed", (e) => changes.push(e.detail.value));

    if (useMouse) {
        pointer("mousemove", "flat", 3);
        await wait(200);
        pointer("mousedown", "flat", 3);
        pointer("mouseup", "flat", 3);
        check("mouse: clicking the 4th star sets 4", value("flat") === 4);
    } else {
        for (const id of ["flat", "rotated"]) {
            for (const i of [0, 2, 4]) {
                pointer("pointerup", id, i);
                check(`touch: tapping star ${i + 1} of "${id}" sets ${i + 1}`, value(id) === i + 1);
            }
        }
        check("touch: rating-changed is emitted once per tap", changes.join() === "1,3,5,1,3,5");
        pointer("pointerup", "flat", 4);
        check("touch: tapping the selected star clears the rating", value("flat") === 0);
        pointer("pointerup", "readonly", 4);
        check("touch: readonly rating does not change", value("readonly") === 2);
    }

    // Fingers
    get("rotated").setAttribute("finger-touch", "");
    poke("rotated", 1);
    check("finger: poking the 2nd star sets 2", value("rotated") === 2);
    poke("rotated", 3, [0, 0, 0.01]);
    check("finger: poking 1 cm in front of the 4th star sets 4", value("rotated") === 4);
    get("rotated").removeAttribute("finger-touch");

    // Controllers: a real raycaster aimed at a star, and a simulated trigger press
    const aim = document.createElement("a-entity");
    aim.setAttribute("raycaster", "objects: #flat; interval: 0");
    get("flat").setAttribute("vr-interactive", "");
    scene.appendChild(aim);
    await wait(100);
    aim.object3D.position.copy(starWorld("flat", 1)).add(new THREE.Vector3(0, 0, 1));
    await wait(300);
    get("flat").emit("triggerdown");
    check("controller: trigger on the 2nd star sets 2", value("flat") === 2);
    // Moving along the same rating does not start a new intersection
    aim.object3D.position.copy(starWorld("flat", 2)).add(new THREE.Vector3(0, 0, 1));
    await wait(300);
    get("flat").emit("triggerdown");
    check("controller: sliding the ray to the 3rd star and pressing sets 3", value("flat") === 3);
    aim.remove();
    get("flat").removeAttribute("vr-interactive");

    // Third-party clicks that carry no position
    const before = value("flat");
    get("flat").emit("click");
    get("flat").emit("click", { source: "custom" });
    check("click without a position is ignored", value("flat") === before);
    await wait(50);
    check(`no uncaught errors${errors.length ? `: ${errors[0]}` : ""}`, errors.length === 0);

    const failed = results.filter(r => !r.ok).length;
    report.innerHTML =
        `<b class="${failed ? "fail" : "ok"}">${failed ? `FAIL (${failed}/${results.length})` : `OK (${results.length} checks)`}</b>\n` +
        results.map(r => `<span class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"}</span> ${r.label}`).join("\n");
    window.__result = { failed, results };
}

const start = () => setTimeout(runChecks, 500);
if (scene.hasLoaded) start();
else scene.addEventListener("loaded", start);
