// Jumping of a walking character (issue #146):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/146
//
// The page presses the keys and reports OK/FAIL in the overlay. Then you can play:
// W, A, S, D to walk, space to jump.
import "../../components/game/setup.js"
import "../../components/game/walk.js";
import "../../components/game/jump.js";

const app = document.getElementById("app");
const report = document.getElementById("report");

const body = `ammo-body="type: dynamic; angularFactor: 0 0 0; mass: 20; activationState: disableDeactivation"`;
const box = (color) => `<a-box color="${color}" width="0.6" height="0.6" depth="0.6"></a-box>`;
const boxShape = `ammo-shape="type: box; fit: manual; halfExtents: 0.3 0.3 0.3"`;
const ground = `ammo-body="type: static" ammo-shape="type: box"`;

app.innerHTML = `
  <a-scene physics="driver: ammo">
    <a-assets><a-asset-item id="fox-model" src="../game-components/models/Fox.glb"></a-asset-item></a-assets>
    <a-entity camera position="0 4 10" rotation="-12 0 0"></a-entity>
    <a-sky color="#dde3ea"></a-sky>
    <a-box ${ground} position="0 -0.5 0" width="40" height="1" depth="40" color="#5b8c5a"></a-box>
    <a-box ${ground} position="4 0.5 0" width="2" height="1" depth="2" color="#a3b18a"></a-box>
    <a-box ${ground} position="8 0 0" rotation="0 0 20" width="4" height="1" depth="2" color="#a3b18a"></a-box>
    <a-box ${ground} position="-6 1.5 -0.9" width="3" height="3" depth="1" color="#a3b18a"></a-box>

    <a-entity id="fox" ${body} position="0 1.5 0" walk="speed: 3" jump>
      <a-entity gltf-model="#fox-model" ammo-shape="type: hull" position="0 -1.3 0.2"></a-entity>
    </a-entity>
    <a-entity id="box" ${body} ${boxShape} position="-3 0.5 0" jump="keyJump: j; height: 3">${box("#e63946")}</a-entity>
    <a-entity id="platform" ${body} ${boxShape} position="4 1.5 0" jump="keyJump: j; height: 1">${box("#f4a261")}</a-entity>
    <a-entity id="slope" ${body} ${boxShape} position="8 1.5 0" jump="keyJump: j; height: 1">${box("#457b9d")}</a-entity>
    <a-entity id="disabled" ${body} ${boxShape} position="-9 0.5 0" jump="keyJump: j; enabled: false">${box("#6d597a")}</a-entity>
  </a-scene>
`;

const scene = document.querySelector("a-scene");
const get = (id) => document.getElementById(id);
const jump = (id) => get(id).components.jump;
const y = (id) => get(id).object3D.position.y;
const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const press = (key) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const release = (key) => document.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
// Whether the body touches something from the side
function hasSideContact(id) {
    const dispatcher = scene.systems.physics.driver.physicsWorld.getDispatcher();
    const pointer = Ammo.getPointer(get(id).body);
    for (let i = 0; i < dispatcher.getNumManifolds(); i++) {
        const manifold = dispatcher.getManifoldByIndexInternal(i);
        if (![manifold.getBody0(), manifold.getBody1()].some((body) => Ammo.getPointer(body) === pointer)) continue;
        for (let j = 0; j < manifold.getNumContacts(); j++) {
            const point = manifold.getContactPoint(j);
            if (point.getDistance() <= 0.05 && Math.abs(point.get_m_normalWorldOnB().y()) < 0.1) return true;
        }
    }
    return false;
}
async function until(condition, ms = 6000) {
    const start = performance.now();
    while (!condition()) {
        if (performance.now() - start > ms) return false;
        await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return true;
}

async function runChecks() {
    const count = {};
    ["fox", "box", "platform", "slope", "disabled"].forEach((id) => {
        count[id] = { start: 0, end: 0 };
        get(id).addEventListener("jump-start", () => count[id].start++);
        get(id).addEventListener("jump-end", () => count[id].end++);
    });
    const highest = {};
    const measure = () => { Object.keys(count).forEach((id) => { highest[id] = Math.max(highest[id] ?? -Infinity, y(id)); }); requestAnimationFrame(measure); };

    const animation = () => get("fox").children[0].getAttribute("animation-mixer");
    await until(() => get("fox").children[0].getObject3D("mesh") && Object.keys(count).every((id) => jump(id).isOnGround()));
    await wait(300);
    check("all characters stand on the ground, on a box or on a slope", Object.keys(count).every((id) => jump(id).isOnGround()));

    // 1. Jump of boxes
    const start = Object.fromEntries(Object.keys(count).map((id) => [id, y(id)]));
    measure();
    press("j");
    await until(() => count.box.start === 1 && y("box") > start.box + 1);
    check("in the air, the character is not on the ground", !jump("box").isOnGround());
    press("j"); // must not jump again in the air
    await until(() => count.box.end === 1 && count.platform.end === 1 && count.slope.end === 1);
    const height = (id) => highest[id] - start[id];
    check(`height: 3 m (measured ${height("box").toFixed(2)})`, Math.abs(height("box") - 3) < 0.2);
    check(`jump from a box, 1 m (measured ${height("platform").toFixed(2)})`, Math.abs(height("platform") - 1) < 0.15);
    check(`jump from a slope, 1 m (measured ${height("slope").toFixed(2)})`, Math.abs(height("slope") - 1) < 0.15);
    check("one jump emits jump-start and jump-end once, no jump in the air", count.box.start === 1 && count.box.end === 1);
    check("enabled: false", count.disabled.start === 0 && height("disabled") < 0.05);

    // 2. With walk
    check("the character is idle", animation().clip === "Idle");
    const foxStart = get("fox").object3D.position.clone();
    press("w");
    await wait(400);
    press(" ");
    await wait(150);
    check("space starts the jump and its animation while walking", jump("fox").isJumping && animation().clip === "Gallop_Jump" && animation().loop === "once");
    const inAir = get("fox").object3D.position.clone();
    await wait(300);
    check("the character still moves forward in the air", get("fox").object3D.position.distanceTo(inAir) > 0.4 && animation().clip === "Gallop_Jump");
    await until(() => count.fox.end === 1);
    await wait(50);
    check("it walks again after the landing", animation().clip === "Walk" && animation().loop === "repeat");
    release("w");
    await wait(100);
    check("and stops", animation().clip === "Idle" && get("fox").object3D.position.distanceTo(foxStart) > 1);

    // 3. Stop walking in the air, jump by an event
    press("w");
    await wait(100);
    get("fox").emit("jump", {}, false);
    await wait(100);
    release("w");
    check("the jump event starts a jump", jump("fox").isJumping);
    await wait(150);
    check("the jump animation continues when walking stops in the air", jump("fox").isJumping && animation().clip === "Gallop_Jump");
    await until(() => count.fox.end === 2);
    await wait(50);
    check("walking stopped in the air: idle after the landing", animation().clip === "Idle");

    // 4. A wall next to the character is not the ground: the box slides down along it
    const box = get("box").body;
    const transform = box.getWorldTransform();
    transform.setOrigin(new Ammo.btVector3(-6, 2.2, -0.11));
    box.setWorldTransform(transform);
    box.getMotionState()?.setWorldTransform(transform);
    let isTouchingWall = false;
    let isStandingOnWall = false;
    const isFalling = await until(() => {
        if (get("box").object3D.position.x > -5) return false; // not moved yet
        if (y("box") > 0.6) {
            box.setLinearVelocity(new Ammo.btVector3(0, -1, -1)); // push it to the wall
            isTouchingWall ||= hasSideContact("box");
            isStandingOnWall ||= jump("box").isOnGround();
        }
        return y("box") < 0.6 && jump("box").isOnGround();
    });
    check("a wall is not the ground", isFalling && isTouchingWall && !isStandingOnWall);

    // 5. Text fields and removing
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
    check("writing a space in a text field does not jump", !jump("fox").isJumping);
    input.remove();
    get("fox").removeAttribute("jump");
    press(" ");
    await wait(200);
    check("no jump after the component is removed", count.fox.start === 2);
    get("fox").setAttribute("jump", "");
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
