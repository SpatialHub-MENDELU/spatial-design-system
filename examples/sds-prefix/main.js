// New prefix of primitives (issue #9):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/9
//
// Left: <sds-button> etc., right: the former <a-ar-button> etc. Both must be the same.
import "../../primitives/ar-alert.js";
import "../../primitives/ar-avatar.js";
import "../../primitives/ar-button.js";
import "../../primitives/ar-button-toggle.js";
import "../../primitives/ar-card.js";
import "../../primitives/ar-carousel.js";
import "../../primitives/ar-checkbox.js";
import "../../primitives/ar-chip.js";
import "../../primitives/ar-dialog.js";
import "../../primitives/ar-divider.js";
import "../../primitives/ar-infowindow.js";
import "../../primitives/ar-list.js";
import "../../primitives/ar-menu.js";
import "../../primitives/ar-progressbar.js";
import "../../primitives/ar-ratings.js";
import "../../primitives/ar-switch.js";
import "../../primitives/ar-table.js";
import "../../primitives/ar-tabs.js";
import "../../primitives/ar-textbox.js";
import "../../primitives/bottom-sheet-menu.js";

const app = document.getElementById("app");
const report = document.getElementById("report");
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'%3E%3Ccircle cx='16' cy='16' r='12' fill='white'/%3E%3C/svg%3E";

// Attributes of each primitive, and its scale in the grid
const primitives = {
    "alert": [`title="Alert" content="Text" state="success"`, 0.3],
    "avatar": [`initial="AB" color="#33658A"`, 0.8],
    "button": [`content="Button" color="#33658A" size="small"`, 0.8],
    "buttontoggle": [`buttons='[{"icon": "${icon.replaceAll("'", "%27")}"}, {"icon": "${icon.replaceAll("'", "%27")}"}]' color="#33658A"`, 0.4],
    "card": [`title="Card" content="Text" color="#33658A"`, 0.3],
    "carousel": [`items='[{"text": "One"}, {"text": "Two"}]'`, 0.2],
    "checkbox": [`checked="true" color="#33658A"`, 0.4],
    "chip": [`label="Chip" color="#33658A"`, 0.4],
    "column": [`width="0.5" height="0.3" color="#33658A" opacity="0.7"`, 0.5],
    "dialog": [`title="Dialog" content="Text" color="#33658A"`, 0.15],
    "divider": [`color="#33658A"`, 0.2],
    "infowindow": [`title="Info" content="Text"`, 0.3],
    "list": [`items="One,Two" type="card" color="#33658A"`, 0.25],
    "menu": [`items='[{"icon": "${icon.replaceAll("'", "%27")}", "title": "One"}]'`, 0.4],
    "progressbar": [`value="60" color="#33658A"`, 0.2],
    "ratings": [`value="3" color="#efbf30"`, 0.3],
    "row": [`width="0.5" height="0.3" color="#33658A" opacity="0.7"`, 0.5],
    "switch": [`color="#33658A"`, 0.4],
    "table": [`header="A,B" rows='[["1", "2"]]'`, 0.2],
    "tabs": [`items="One,Two"`, 0.2],
    "textbox": [`label="Text"`, 0.2],
    "bottom-sheet-menu": [`items='[]' title="Menu"`, 0.2],
};
const former = (name) => name === "bottom-sheet-menu" ? "a-bottom-sheet-menu" : `a-ar-${name}`;

const scene = document.createElement("a-scene");
let html = `<a-entity camera look-controls position="0 1.6 0"></a-entity><a-sky color="#7d8894"></a-sky>`;
Object.entries(primitives).forEach(([name, [attributes, scale]], i) => {
    [`sds-${name}`, former(name)].forEach((tag, side) => {
        html += `<${tag} id="${tag}" ${attributes} scale="${scale} ${scale} ${scale}"
            position="${(i % 4 - 1.5) * 0.95 + side * 0.42 - 0.21} ${2.8 - Math.floor(i / 4) * 0.35} -2.2"></${tag}>`;
    });
});
// The bottom sheet is shown in HTML
document.body.insertAdjacentHTML("beforeend", `<div id="bottom-sheet" hidden><span id="bottom-sheet-title"></span><button id="bottom-sheet-close"></button><div id="bottom-sheet-content"></div></div>`);
scene.innerHTML = html;
app.appendChild(scene);

const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const get = (id) => document.getElementById(id);

// Data of all components of an element except its position, and of its descendants
function describe(el) {
    const components = Object.entries(el.components ?? {})
        .filter(([name]) => name !== "position")
        .map(([name, component]) => [name, JSON.stringify(component.data, (key, value) => value instanceof Node ? "node" : value)]);
    let meshes = 0;
    el.object3D?.traverse((object) => { if (object.isMesh) meshes++; });
    return JSON.stringify([components.sort(), meshes, [...el.children].map(describe)]);
}

async function runChecks() {
    Object.keys(primitives).forEach((name) => {
        const el = get(`sds-${name}`);
        const formerEl = get(former(name));
        check(`sds-${name} is the same as ${former(name)}`,
            el.isEntity && el.hasLoaded && el.object3D.children.length + el.children.length > 0 && describe(el) === describe(formerEl));
    });

    check("texts of a card list are not changed by the grid of the menu",
        [...get("sds-list").querySelectorAll("a-troika-text")].length === 2 && !get("sds-list").querySelector("a-troika-text[geometry]")
        && [...get("sds-list").querySelectorAll("a-troika-text")].every((el) => !el.components.geometry));

    // Attributes are mapped also at runtime, and for elements created from JavaScript
    const button = document.createElement("sds-button");
    button.setAttribute("content", "New");
    const loaded = new Promise((resolve) => button.addEventListener("loaded", resolve, { once: true }));
    scene.appendChild(button);
    await loaded;
    button.setAttribute("size", "large");
    await new Promise((resolve) => setTimeout(resolve, 50)); // A-Frame maps the attributes asynchronously
    check("an element created from JavaScript", button.getAttribute("button").text === "New" && button.getAttribute("button").size === "large");
    button.remove();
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
