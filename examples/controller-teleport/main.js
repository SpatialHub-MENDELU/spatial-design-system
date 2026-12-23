// Moving the rig by pointing with a controller (`controller-teleport`). The page checks it with a
// simulated controller. In a headset, point at the green surfaces and press the trigger.
import AFRAME from "aframe";
import { simulateDevices } from "../interaction/devices.js";
import "../../components/interaction.js";
import "../../components/controllerTeleport.js";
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
  <a-entity id="world">
    <a-entity id="rig" controllers hands>
      <a-entity camera look-controls position="0 1.6 0"></a-entity>
      <a-entity id="teleport" controller-teleport="cameraHeight: 0"></a-entity>
    </a-entity>
  </a-entity>
  <a-box id="floor" class="teleportable" position="0 -0.05 -3" width="6" height="0.1" depth="6" color="#7BC8A4"></a-box>
  <a-entity class="teleportable" position="-1.5 0.5 -3">
    <a-box id="platform" width="1" height="0.2" depth="1" color="#018A6C"></a-box>
  </a-entity>
  <a-box id="custom" class="landing" position="1.5 0.5 -3" width="1" height="0.2" depth="1" color="#ED7046"></a-box>
  <a-box id="hidden" class="clickable" visible="false" position="0 1 -3" width="0.4" height="0.4" depth="0.02"></a-box>
  <sds-button id="button" content="Button" position="0 1.8 -3"></sds-button>
  <a-sky color="#dde3ea"></a-sky>`;
document.getElementById("app").appendChild(scene);

const get = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition, detail = "") => results.push({ label: !condition && detail !== "" ? `${label}: ${detail}` : label, ok: !!condition });
const { DEVICES, centerOf, controller, useDevice } = simulateDevices(scene);

const CLICKABLE = ".clickable, .clickable *";
const teleports = [];
scene.addEventListener("teleported", (event) => teleports.push(event.detail));
const rig = () => get("rig").object3D.position;
const tick = () => get("teleport").components["controller-teleport"].tick();
const set = (value) => { get("teleport").setAttribute("controller-teleport", value); tick(); };

// Points at a place and presses a button. Returns where the rig got, or null if it stayed.
function press(point, button = "trigger", el = controller()) {
    rig().set(0, 0, 0);
    scene.object3D.updateMatrixWorld(true);
    teleports.length = 0;
    DEVICES.controller.move(point);
    el.emit(`${button}down`);
    el.emit(`${button}up`);
    return teleports.length ? rig().clone() : null;
}
const isAt = (position, x, y, z) => !!position && position.distanceTo(vec(x, y, z)) < 1e-3;
const show = (position) => position?.toArray() ?? "stayed";

async function runChecks() {
    scene.pause();
    tick();
    const floor = vec(0.5, 0, -4);

    await useDevice("controller", () => {
        let position = press(floor);
        check("teleports to the place on the floor", isAt(position, 0.5, 0, -4), show(position));
        check("emits one event with both positions", teleports.length === 1 && isAt(teleports[0].from, 0, 0, 0) && isAt(teleports[0].to, 0.5, 0, -4)
            && teleports[0].intersection.object.el.id === "floor", JSON.stringify(teleports.map(({ from, to }) => [from, to])));
        position = press(vec(-1.5, 0.6, -3));
        check("a child of a teleportable element is a surface", isAt(position, -1.5, 0.6, -3), show(position));

        set("cameraHeight: 1.6");
        position = press(floor);
        check("cameraHeight", isAt(position, 0.5, 1.6, -4), show(position));
        set("cameraHeight: 0");

        const clicks = [];
        get("button").addEventListener("click", () => clicks.push(1));
        position = press(centerOf(get("button")));
        check("a button in front of the floor is clicked and blocks it", !position && clicks.length === 1, `${show(position)}, ${clicks.length} clicks`);
        position = press(vec(0, 1, -2.99));
        check("an invisible element does not block it", !!position, show(position));
        position = press(vec(0, 5, -3));
        check("nothing happens beside surfaces", !position, show(position));

        position = press(vec(1.5, 0.6, -3));
        check("other classes are not surfaces", !position || position.y < 0.1, show(position));
        set("interactionClass: landing");
        position = press(vec(1.5, 0.6, -3));
        check("interactionClass", isAt(position, 1.5, 0.6, -3), show(position));
        check("only the current class is in the raycaster", controller().getAttribute("raycaster").objects === `${CLICKABLE}, .landing, .landing *`,
            controller().getAttribute("raycaster").objects);
        set("interactionClass: teleportable");

        for (const [button, event] of Object.entries({ grip: "grip", a: "abutton", b: "bbutton" })) {
            set(`button: ${button}`);
            position = press(floor, event);
            check(`button: ${button}`, isAt(position, 0.5, 0, -4) && !press(floor), show(position));
        }
        set("button: trigger");

        set("hand: left");
        check("hand: left ignores the right controller", !press(floor));
        set("hand: right");

        set("enabled: false");
        check("enabled: false", !press(floor));
        check("a disabled teleport leaves the raycaster", controller().getAttribute("raycaster").objects === CLICKABLE);
        set("enabled: true");
        check("enabled again", !!press(floor));

        // The rig in a moved and turned entity
        get("world").object3D.position.set(1, 0, 0);
        get("world").object3D.rotation.y = Math.PI / 2;
        press(floor);
        const world = get("rig").object3D.getWorldPosition(vec());
        check("a transformed parent of the rig", teleports.length === 1 && world.distanceTo(teleports[0].intersection.point) < 1e-3, show(world));
        get("world").object3D.position.set(0, 0, 0);
        get("world").object3D.rotation.y = 0;
        scene.object3D.updateMatrixWorld(true);
    });

    // New controllers are created when their options change
    get("rig").setAttribute("controllers", "rightColor", "#ff0000");
    await wait(300);
    tick();
    check("works with controllers created later", controller().getAttribute("raycaster").objects === `${CLICKABLE}, .teleportable, .teleportable *`);
    get("teleport").removeAttribute("controller-teleport");
    check("removing the component leaves the raycaster", controller().getAttribute("raycaster").objects === CLICKABLE);
    await useDevice("controller", () => check("and stops teleporting", !press(floor)));

    get("teleport").setAttribute("controller-teleport", "cameraHeight: 0");
    rig().set(0, 0, 0);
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
