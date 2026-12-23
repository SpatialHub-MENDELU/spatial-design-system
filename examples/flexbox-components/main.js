// Test page for issue #20: how does flexbox behave when its direct children are
// SDS components and A-Frame's text, image, video and model primitives?
//
// The page documents the CURRENT behaviour. A failed check is a known problem
// of flexbox (or of the component used in it), not of this page.
//
// Positions are measured from the rendered meshes, never from the values flexbox
// itself computed, so a wrong size inside flexbox shows up as a wrong gap. Fully
// transparent meshes count too: they are the touch area of a component.
import "aframe";
import * as AFRAME from "aframe";
import "aframe-troika-text";

import "../../components/flexbox/flexbox.js";
import "../../primitives/ar-alert.js";
import "../../primitives/ar-avatar.js";
import "../../primitives/ar-button.js";
import "../../primitives/ar-button-toggle.js";
import "../../primitives/ar-card.js";
import "../../primitives/ar-carousel.js";
import "../../primitives/ar-checkbox.js";
import "../../primitives/ar-chip.js";
import "../../primitives/ar-divider.js";
import "../../primitives/ar-list.js";
import "../../primitives/ar-menu.js";
import "../../primitives/ar-progressbar.js";
import "../../primitives/ar-ratings.js";
import "../../primitives/ar-switch.js";
import "../../primitives/ar-table.js";
import "../../primitives/ar-tabs.js";
import "../../primitives/ar-textbox.js";

const { THREE } = AFRAME;
const GAP = 0.2;
const REF = 0.3; // size of the reference boxes around the tested item
const TOLERANCE = 0.03; // metres
const IMAGE = new URL("../hands-interaction/textures/Grass001.jpg", import.meta.url).href;
const MODEL = new URL("../hands-interaction/models/rabbit.glb", import.meta.url).href;

// Every item is tested on its own between two reference boxes, once in a row and
// once in a column.
const ITEMS = [
    ["a-box", `<a-box width="0.5" height="0.5" depth="0.05" color="#888"></a-box>`],
    ["a-ar-button", `<a-ar-button content="Button"></a-ar-button>`],
    ["a-ar-button with icon", `<a-ar-button content="Button" icon="${IMAGE}"></a-ar-button>`],
    ["a-ar-button textonly", `<a-ar-button content="Button" textonly="true"></a-ar-button>`],
    ["a-ar-checkbox", `<a-ar-checkbox value="true"></a-ar-checkbox>`],
    ["a-ar-switch", `<a-ar-switch value="true"></a-ar-switch>`],
    ["a-ar-chip", `<a-ar-chip label="Chip"></a-ar-chip>`],
    ["a-ar-avatar", `<a-ar-avatar initial="SD"></a-ar-avatar>`],
    ["a-ar-ratings", `<a-ar-ratings value="3"></a-ar-ratings>`],
    ["a-ar-textbox", `<a-ar-textbox label="Label"></a-ar-textbox>`],
    ["a-ar-progressbar", `<a-ar-progressbar value="60"></a-ar-progressbar>`],
    ["a-ar-divider", `<a-ar-divider></a-ar-divider>`],
    ["a-ar-buttontoggle", `<a-ar-buttontoggle buttons="One,Two,Three"></a-ar-buttontoggle>`],
    ["a-ar-tabs", `<a-ar-tabs tabitems="One,Two,Three"></a-ar-tabs>`],
    ["a-ar-list", `<a-ar-list items="One,Two"></a-ar-list>`],
    ["a-ar-table", `<a-ar-table header="Name, Age" rows="[['Ann','30'],['Bob','25']]"></a-ar-table>`],
    ["a-ar-alert", `<a-ar-alert title="Alert" content="Something happened."></a-ar-alert>`],
    ["a-ar-card", `<a-ar-card title="Card" content="Card content"></a-ar-card>`],
    ["a-ar-carousel", `<a-ar-carousel images="${IMAGE}"></a-ar-carousel>`],
    ["a-ar-menu", `<a-ar-menu items="[{'icon':'${IMAGE}','title':'One'},{'icon':'${IMAGE}','title':'Two'}]"></a-ar-menu>`],
    ["a-text", `<a-text value="Hello text" color="black"></a-text>`],
    ["a-text centered", `<a-text value="Hello text" color="black" align="center"></a-text>`],
    ["a-troika-text", `<a-troika-text value="Hello text" font-size="0.2" color="black"></a-troika-text>`],
    ["a-image", `<a-image src="${IMAGE}" width="0.8" height="0.5"></a-image>`],
    ["a-video", `<a-video src="#test-video" width="0.8" height="0.45"></a-video>`],
    ["a-gltf-model", `<a-gltf-model src="${MODEL}" scale="0.003 0.003 0.003"></a-gltf-model>`],
];

/* ---------- scene ---------- */

const PANEL = { w: 5.5, h: 2.4 };
const COLUMNS = 4;
let panels = 0;

function panel(name, flexbox, children, wrapperAttributes = "") {
    const i = panels++;
    const x = (i % COLUMNS - (COLUMNS - 1) / 2) * (PANEL.w + 0.5);
    const y = -Math.floor(i / COLUMNS) * (PANEL.h + 1);
    return `
      <a-entity position="${x} ${y} 0">
        <a-troika-text value="${name}" position="0 ${PANEL.h / 2 + 0.25} 0" font-size="0.25" color="white"></a-troika-text>
        <a-entity ${wrapperAttributes}>
          <a-plane data-test="${name}" width="${PANEL.w}" height="${PANEL.h}" color="#cfe8e1"
                   flexbox="${flexbox}">${children}</a-plane>
        </a-entity>
      </a-entity>`;
}

const ref = `<a-box class="ref" width="${REF}" height="${REF}" depth="0.05" color="#ED7046"></a-box>`;
const between = item => `${ref}${item}${ref}`;
const button = (id, text = "Button") => `<a-ar-button data-id="${id}" content="${text}"></a-ar-button>`;
const box = (id, w = 0.5, h = 0.5) =>
    `<a-box data-id="${id}" width="${w}" height="${h}" depth="0.05" color="#018A6C"></a-box>`;
const form = `${button("a")}<a-ar-chip label="Chip"></a-ar-chip><a-ar-checkbox></a-ar-checkbox>`;
const gap = `gap: ${GAP} ${GAP}`;

const html = [
    ...ITEMS.flatMap(([name, item]) => [
        panel(`${name} / row`, `direction: row; items: center; ${gap}`, between(item)),
        panel(`${name} / column`, `direction: column; items: center; ${gap}`, between(item)),
    ]),
    ...["start", "center", "end", "between", "around"].map(justify =>
        panel(`justify ${justify}`, `justify: ${justify}; ${gap}`, form)),
    ...["start", "center", "end"].map(items =>
        panel(`items ${items}`, `items: ${items}; ${gap}`, form)),
    ...["center", "end"].map(items =>
        panel(`wrap items ${items}`, `wrap: true; items: ${items}; gap: ${GAP} 0.5`,
            Array.from({ length: 6 }, (_, i) => box(`w${i}`, 1.5, 0.5)).join(""))),
    panel("text change", gap, `${button("a")}${box("b")}`),
    panel("size change", gap, `<a-ar-avatar data-id="a" initial="SD" size="small"></a-ar-avatar>${box("b")}`),
    panel("add and remove", gap, `${button("a")}${box("b")}`),
    panel("grow", gap, `<a-ar-button data-id="a" content="Button" flex-grow></a-ar-button>${box("b")}`),
    panel("rotated", gap, `${button("a")}${button("b")}`, `rotation="0 60 0"`),
    panel("scaled parent", gap, `${button("a")}${button("b")}`, `scale="0.5 0.5 0.5"`),
    panel("model then change", gap,
        `${box("a")}<a-gltf-model src="${MODEL}" scale="0.003 0.003 0.003"></a-gltf-model>${box("b")}`),
    panel("model fails to load", gap, `${box("a")}${box("b")}<a-gltf-model src="./missing.glb"></a-gltf-model>`),
];

// A generated video keeps binary files out of the repository.
const canvas = Object.assign(document.createElement("canvas"), { width: 160, height: 90 });
const context = canvas.getContext("2d");
setInterval(() => {
    context.fillStyle = `hsl(${(performance.now() / 20) % 360} 70% 50%)`;
    context.fillRect(0, 0, 160, 90);
}, 100);
const video = Object.assign(document.createElement("video"), {
    id: "test-video", muted: true, autoplay: true, playsInline: true,
});
video.srcObject = canvas.captureStream(10);
video.style.display = "none";
document.body.appendChild(video);
video.play().catch(() => {});

const rows = Math.ceil(panels / COLUMNS);
const scene = document.createElement("a-scene");
scene.setAttribute("background", "color: #333");
scene.innerHTML = `
  <a-entity position="0 ${-(rows - 1) * (PANEL.h + 1) / 2} 0">
    <a-camera id="camera" position="0 ${(rows - 1) * (PANEL.h + 1) / 2} 13" look-controls="enabled: false"
              wasd-controls="acceleration: 300; adAxis: x; wsAxis: y; wsInverted: true; fly: true"></a-camera>
  </a-entity>
  ${html.join("")}`;
document.getElementById("app").appendChild(scene);
// Scroll the wall of panels with the mouse wheel, or move with W, A, S, D.
window.addEventListener("wheel", e => {
    document.getElementById("camera").object3D.position.y -= e.deltaY / 100;
});

/* ---------- measuring ---------- */

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const container = name => scene.querySelector(`[data-test="${name}"]`);
const byId = (name, id) => container(name).querySelector(`[data-id="${id}"]`);

// Bounds of everything rendered in `el`, in the local space of the flexbox.
function visibleBounds(flexEl, el) {
    flexEl.object3D.updateWorldMatrix(true, true);
    const toLocal = flexEl.object3D.matrixWorld.clone().invert();
    const bounds = new THREE.Box3();
    const corner = new THREE.Vector3();

    el.object3D.traverseVisible(node => {
        const material = [node.material].flat()[0];
        if (!node.isMesh || !node.geometry || !material) return;
        if (material.visible === false) return;

        node.geometry.computeBoundingBox();
        const b = node.geometry.boundingBox;
        if (!b || b.isEmpty() || !Number.isFinite(b.min.x + b.max.x)) return;
        for (let i = 0; i < 8; i++) {
            corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
            bounds.expandByPoint(corner.applyMatrix4(node.matrixWorld).applyMatrix4(toLocal));
        }
    });
    return bounds;
}

const cm = metres => `${Math.round(metres * 100)} cm`;
const near = (a, b, tolerance = TOLERANCE) => Math.abs(a - b) <= tolerance;
const bounds = (name, id) => visibleBounds(container(name), byId(name, id));

const results = [];
const check = (label, ok, detail = "") => results.push({ label: detail && !ok ? `${label}: ${detail}` : label, ok: !!ok });

function checkItem(name, direction, suffix = "") {
    const flexEl = container(`${name} / ${direction}`);
    const [first, item, last] = [...flexEl.children].map(el => visibleBounds(flexEl, el));
    const problems = [];

    if (item.isEmpty()) {
        check(`${name} in a ${direction}${suffix}`, false, "nothing visible to measure");
        return;
    }

    const row = direction === "row";
    const before = row ? item.min.x - first.max.x : first.min.y - item.max.y;
    const after = row ? last.min.x - item.max.x : item.min.y - last.max.y;
    if (!near(before, GAP)) problems.push(`gap before ${cm(before)}`);
    if (!near(after, GAP)) problems.push(`gap after ${cm(after)}`);

    // `items: center`: the item and the boxes share the container's centre line.
    const center = item.getCenter(new THREE.Vector3());
    const offset = row ? center.y : center.x;
    if (!near(offset, 0)) problems.push(`${cm(offset)} off centre`);
    if (item.min.z < -0.005) problems.push(`${cm(-item.min.z)} behind the container`);

    const size = item.getSize(new THREE.Vector3());
    check(`${name} in a ${direction}${suffix}`, problems.length === 0,
        `${problems.join(", ")} (expected gap ${cm(GAP)}, item ${cm(size.x)} x ${cm(size.y)})`);
}

function checkJustify(justify) {
    const flexEl = container(`justify ${justify}`);
    const items = [...flexEl.children].map(el => visibleBounds(flexEl, el));
    const start = items[0].min.x + PANEL.w / 2;
    const end = PANEL.w / 2 - items.at(-1).max.x;
    const gaps = items.slice(1).map((b, i) => b.min.x - items[i].max.x);
    const ok = {
        start: near(start, 0),
        end: near(end, 0),
        center: near(start, end),
        between: near(start, 0) && near(end, 0),
        // half of the free space per item at both ends, the full share in between
        around: near(start, end) && near((gaps[0] - GAP) / 2, start, 0.05),
    }[justify] && near(Math.min(...gaps), Math.max(...gaps));
    check(`justify: ${justify} with button, chip, checkbox`, ok,
        `start ${cm(start)}, gaps ${gaps.map(cm).join(" / ")}, end ${cm(end)}`);
}

function checkAlign(items) {
    const flexEl = container(`items ${items}`);
    const all = [...flexEl.children].map(el => visibleBounds(flexEl, el));
    const values = all.map(b => ({
        start: PANEL.h / 2 - b.max.y,
        center: (b.max.y + b.min.y) / 2,
        end: b.min.y + PANEL.h / 2,
    }[items]));
    check(`items: ${items} with button, chip, checkbox`, values.every(v => near(v, 0)),
        `offsets ${values.map(cm).join(" / ")}`);
}

function checkWrap(items) {
    const flexEl = container(`wrap items ${items}`);
    const all = [...flexEl.children].map(el => visibleBounds(flexEl, el));
    const top = PANEL.h / 2 - Math.max(...all.map(b => b.max.y));
    const bottom = Math.min(...all.map(b => b.min.y)) + PANEL.h / 2;
    check(`wrap on 2 lines with items: ${items}`, items === "end" ? near(bottom, 0) : near(top, bottom),
        `space above ${cm(top)}, below ${cm(bottom)}`);
}

const gapBetween = name => bounds(name, "b").min.x - bounds(name, "a").max.x;
const checkGap = (name, label) => {
    const value = gapBetween(name);
    check(label, near(value, GAP), `gap ${cm(value)} instead of ${cm(GAP)}`);
};

/* ---------- checks ---------- */

async function runChecks() {
    ITEMS.forEach(([name]) => ["row", "column"].forEach(direction => checkItem(name, direction)));
    ["start", "center", "end", "between", "around"].forEach(checkJustify);
    ["start", "center", "end"].forEach(checkAlign);
    ["center", "end"].forEach(checkWrap);

    // The first layout runs before the parents' matrices are known, so it hides
    // problems that every later layout has.
    checkGap("rotated", "rotated flexbox, first layout");
    checkGap("scaled parent", "flexbox with a scaled parent, first layout");
    for (const name of ["rotated", "scaled parent", "a-troika-text / row"]) {
        container(name).components.flexbox.updateLayout();
    }
    await wait(500);
    checkGap("rotated", "rotated flexbox, next layout");
    checkGap("scaled parent", "flexbox with a scaled parent, next layout");
    checkItem("a-troika-text", "row", ", next layout");

    const grown = bounds("grow", "a").getSize(new THREE.Vector3()).x;
    const expected = PANEL.w - GAP - 0.5;
    check("button with flex-grow fills the free space", near(grown, expected), `${cm(grown)} wide instead of ${cm(expected)}`);

    const widthOf = name => bounds(name, "a").getSize(new THREE.Vector3()).x;
    const before = { text: widthOf("text change"), size: widthOf("size change") };
    byId("text change", "a").setAttribute("content", "A much longer button text");
    byId("size change", "a").setAttribute("size", "large");
    await wait(1000);
    check("the button really got wider", widthOf("text change") > before.text + 0.1);
    check("the avatar really got wider", widthOf("size change") > before.size + 0.05);
    checkGap("text change", "button gets a longer text");
    checkGap("size change", "avatar gets a larger size");

    const list = container("add and remove");
    const added = document.createElement("a-ar-button");
    added.setAttribute("content", "Added later");
    added.dataset.id = "c";
    list.appendChild(added);
    await wait(1000);
    const addedGap = bounds("add and remove", "c").min.x - bounds("add and remove", "b").max.x;
    check("button added at runtime", near(addedGap, GAP), `gap ${cm(addedGap)} instead of ${cm(GAP)}`);
    byId("add and remove", "b").remove();
    await wait(1000);
    const closedGap = bounds("add and remove", "c").min.x - bounds("add and remove", "a").max.x;
    check("item removed at runtime", near(closedGap, GAP), `gap ${cm(closedGap)} instead of ${cm(GAP)}`);

    container("model then change").setAttribute("flexbox", "justify", "end");
    await wait(1000);
    const end = PANEL.w / 2 - bounds("model then change", "b").max.x;
    check("justify changed after a model has loaded", near(end, 0), `last item ${cm(end)} from the end`);

    checkGap("model fails to load", "layout when one model fails to load");
}

function showResults() {
    const failed = results.filter(r => !r.ok).length;
    const line = r => `<span class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"}</span> ${r.label}`;
    document.getElementById("report").innerHTML =
        `<b class="${failed ? "fail" : "ok"}">${failed ? `${failed} of ${results.length} checks show a problem (issue #20)` : `OK (${results.length} checks)`}</b>\n` +
        results.filter(r => !r.ok).map(line).join("\n") +
        `<details><summary>${results.length - failed} passed</summary>${results.filter(r => r.ok).map(line).join("\n")}</details>`;
    window.__result = { failed, results };
}

const start = () => setTimeout(() => runChecks().then(showResults), 4000);
if (scene.hasLoaded) start();
else scene.addEventListener("loaded", start);
