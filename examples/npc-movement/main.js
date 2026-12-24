// NPC movement without gravity (issue #115) and random movement with a minimal
// distance between points (issue #112):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/115
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/112
//
// The page watches the NPCs for a while and then reports OK/FAIL in the overlay.
import "../../components/game/setup.js"
import "../../components/game/npcWalk.js";

const app = document.getElementById("app");
const report = document.getElementById("report");

const body = `ammo-body="type: dynamic; angularFactor: 0 0 0; mass: 20; activationState: disableDeactivation"`;
const box = (color) => `<a-box color="${color}" width="0.6" height="0.6" depth="0.6"></a-box>`;

app.innerHTML = `
  <a-scene physics="driver: ammo">
    <a-entity camera position="0 6 14" rotation="-15 0 0"></a-entity>
    <a-sky color="#dde3ea"></a-sky>
    <a-box ammo-body="type: static" ammo-shape="type: box" position="0 -0.5 0" width="40" height="1" depth="40" color="#5b8c5a"></a-box>

    <!-- #115: starts slightly inside the ground, so the physics pushes it up -->
    <a-entity id="floating" ${body} position="-6 0.1 0"
              npc-walk="points: -6 2 0, -2 5 0; allowGravity: false; speed: 5">${box("#e63946")}</a-entity>
    <!-- #115: gets an upward push while it waits at a point -->
    <a-entity id="waiting" ${body} position="-6 2 -4"
              npc-walk="points: -6 2 -4, -2 2 -4; allowGravity: false; speed: 5; pauseAtPoints: 2">${box("#f4a261")}</a-entity>
    <!-- altitude still has to work without gravity -->
    <a-entity id="flying" ${body} position="0 2 -4"
              npc-walk="points: 0 4 -4, 2 2 -4; altitude: true; allowGravity: false; speed: 5">${box("#457b9d")}</a-entity>
    <!-- gravity still has to work -->
    <a-entity id="falling" ${body} position="0 3 3"
              npc-walk="points: 0 0 3, 2 0 3; speed: 2">${box("#6d597a")}</a-entity>
    <!-- #112 -->
    <a-entity id="random" ${body} position="6 2 0"
              npc-walk="type: randomMoving; xMin: 4; xMax: 8; zMin: -2; zMax: 2; allowGravity: false; speed: 6; minDistanceForRandomMovement: 2">${box("#2a9d8f")}</a-entity>
  </a-scene>
`;

const scene = document.querySelector("a-scene");
const get = (id) => document.getElementById(id);
const npc = (id) => get(id).components["npc-walk"];
const y = (id) => get(id).object3D.position.y;
const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Shortest distance between consecutive random targets
function shortestStep(settings, altitude, count = 3000) {
    const el = get("random");
    const component = npc("random");
    const original = { ...component.data };
    const position = el.object3D.position.clone();
    el.setAttribute("npc-walk", { ...settings, altitude });
    let shortest = Infinity;
    let inside = true;
    for (let i = 0; i < count; i++) {
        const p = component.generateRandomPosition();
        const d = p.clone().sub(el.object3D.position);
        if (!altitude) d.y = 0;
        shortest = Math.min(shortest, d.length());
        const data = component.data;
        inside = inside && p.x >= data.xMin && p.x <= data.xMax && p.z >= data.zMin && p.z <= data.zMax &&
            (!altitude || (p.y >= data.yMin && p.y <= data.yMax));
        el.object3D.position.copy(p);
    }
    el.object3D.position.copy(position);
    el.setAttribute("npc-walk", original);
    return { shortest, inside };
}

async function runChecks() {
    const visited = { floating: 0, flying: 0, falling: 0 };
    Object.keys(visited).forEach(id => get(id).addEventListener("npc-point-reached", () => visited[id]++));
    const steps = [];
    let last = null;
    get("random").addEventListener("npc-point-reached", (e) => {
        const p = e.detail.position;
        if (last) steps.push(Math.hypot(p.x - last.x, p.z - last.z));
        last = p;
    });
    const heights = { flying: [] };
    const watch = setInterval(() => heights.flying.push(y("flying")), 50);

    await wait(1500);
    const start = y("floating");
    // Kick both NPCs upwards, as a collision would do
    const kick = () => {
        ["floating", "waiting"].forEach(id => {
            const v = get(id).body.getLinearVelocity();
            get(id).body.setLinearVelocity(new Ammo.btVector3(v.x(), 1, v.z()));
        });
    };
    const waitingStart = y("waiting");
    kick();
    await wait(6000);
    clearInterval(watch);

    check(`#115 NPC keeps its height without gravity (${start.toFixed(2)} -> ${y("floating").toFixed(2)})`, Math.abs(y("floating") - start) < 0.1);
    check(`#115 also when it waits at points (${waitingStart.toFixed(2)} -> ${y("waiting").toFixed(2)})`, Math.abs(y("waiting") - waitingStart) < 0.1);
    check(`#115 it still visits its points (${visited.floating})`, visited.floating >= 3);
    check("altitude: true still changes the height", Math.max(...heights.flying) > 3.7 && Math.min(...heights.flying.slice(-60)) < 2.3 && visited.flying >= 3);
    check(`gravity still pulls the NPC to the ground (${y("falling").toFixed(2)})`, y("falling") > 0.2 && y("falling") < 0.5 && visited.falling >= 1);

    // The steps are measured between targets, but the next target is chosen from the
    // current position of the NPC: up to horizontalPointTolerance (0.1) from the last
    // target, and up to a frame further (0.3 at 20 fps). Exact distances are checked below.
    check(`#112 walked steps are not shorter than about 2 (${steps.length} steps, min ${Math.min(...steps).toFixed(2)})`,
        steps.length >= 3 && Math.min(...steps) >= 2 - 0.4);
    let r = shortestStep({ minDistanceForRandomMovement: 2 }, false);
    check(`#112 3000 random points, min distance ${r.shortest.toFixed(2)}`, r.shortest >= 2 && r.inside);
    r = shortestStep({ minDistanceForRandomMovement: 2.8 }, false);
    check(`#112 barely reachable distance 2.8 (half diagonal is 2.83), min ${r.shortest.toFixed(2)}`, r.shortest >= 2.8 && r.inside);
    r = shortestStep({ minDistanceForRandomMovement: 3 }, true);
    check(`#112 with altitude, min 3D distance ${r.shortest.toFixed(2)}`, r.shortest >= 3 && r.inside);
    r = shortestStep({ minDistanceForRandomMovement: 100 }, false, 200);
    check("#112 distance larger than the area falls back to the farthest corner", r.inside && r.shortest >= 2.8);
    r = shortestStep({ minDistanceForRandomMovement: 0 }, false);
    check(`#112 0 (default) does not restrict the points, min ${r.shortest.toFixed(2)}`, r.shortest < 0.5 && r.inside);

    const failed = results.filter(r => !r.ok).length;
    report.innerHTML =
        `<b class="${failed ? "fail" : "ok"}">${failed ? `FAIL (${failed}/${results.length})` : `OK (${results.length} checks)`}</b>\n` +
        results.map(r => `<span class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"}</span> ${r.label}`).join("\n");
    window.__result = { failed, results };
}

const start = () => {
    if (get("random").body) runChecks();
    else setTimeout(start, 100);
};
const addShapes = () => {
    // A shape can find the body of its parent only after the parent is initialized
    document.querySelectorAll("[npc-walk] > a-box").forEach(el => el.setAttribute("ammo-shape", "type: box"));
    start();
};
if (scene.hasLoaded) addShapes();
else scene.addEventListener("loaded", addShapes);
