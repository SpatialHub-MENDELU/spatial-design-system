// Text color of components (issues #116 and #81):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/116
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/81
//
//   textcolor is set     - it is always used, even if the contrast is low
//   textcolor is not set - the color is given by the mode/state of the component,
//                          or it is black/white depending on the contrast
import "../../primitives/ar-alert.js";
import "../../primitives/ar-avatar.js";
import "../../primitives/ar-button.js";
import "../../primitives/ar-card.js";
import "../../primitives/ar-chip.js";
import "../../primitives/ar-dialog.js";
import "../../primitives/ar-list.js";
import "../../primitives/ar-progressbar.js";

const app = document.getElementById("app");
const report = document.getElementById("report");
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'%3E%3Ccircle cx='16' cy='16' r='12' fill='white'/%3E%3C/svg%3E";

// Attributes of the components, and a scale to fit them in the grid
const components = {
    "a-ar-button": [`content="Button" icon="${icon}"`, 0.9],
    "a-ar-chip": [`label="Chip" icon="${icon}"`, 0.5],
    "a-ar-avatar": [`initial="AB"`, 1],
    "a-ar-card": [`title="Card" content="Text" buttons='[{"label": "OK", "action": "ok"}]'`, 0.35],
    "a-ar-alert": [`title="Alert" content="Text"`, 0.35],
    "a-ar-dialog": [`title="Dialog" content="Text"`, 0.17],
    "a-ar-progressbar": [`value="60" textvisibility="true"`, 0.22],
    "a-ar-list": [`type="card" items="One,Two"`, 0.35],
};
const DARK = "#101040";
const LIGHT = "#f4f4d0";
const variants = {
    "auto on dark": `color="${DARK}"`,
    "auto on light": `color="${LIGHT}"`,
    "low contrast": `color="${DARK}" textcolor="#202060"`,
    "in light mode": `mode="light" textcolor="#ff0000"`,
    "in dark mode": `mode="dark" textcolor="#ff0000"`,
};

const scene = document.createElement("a-scene");
let html = `<a-entity camera look-controls position="0 1.6 0"></a-entity><a-sky color="#7d8894"></a-sky>`;
const id = (tag, variant) => `${tag}-${variant.replaceAll(" ", "-")}`;
Object.entries(components).forEach(([tag, [attributes, scale]], row) => {
    Object.entries(variants).forEach(([variant, variantAttributes], column) => {
        html += `<${tag} id="${id(tag, variant)}" ${attributes} ${variantAttributes}
            position="${(column - 2) * 0.75} ${2.85 - row * 0.35} -2.2" scale="${scale} ${scale} ${scale}"></${tag}>`;
    });
});
// The chip from issue #81
html += `<a-ar-chip id="issue81" position="0 0 -2.2" scale="0.5 0.5 0.5" color="white" textcolor="white" outlined="true" opacity="0.2" icon="${icon}"></a-ar-chip>`;
scene.innerHTML = html;
app.appendChild(scene);

const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Colors of all texts in the component, including nested components
const textColors = (elId) =>
    [...document.getElementById(elId).querySelectorAll("a-troika-text, a-text")]
        .map(el => new THREE.Color(el.getAttribute("color") ?? "white").getHexString());
const allAre = (elId, color) => {
    const colors = textColors(elId);
    return colors.length > 0 && colors.every(c => c === new THREE.Color(color).getHexString());
};

async function runChecks() {
    for (const tag of Object.keys(components)) {
        check(`${tag}: white on dark, black on light background`,
            allAre(id(tag, "auto on dark"), "white") && allAre(id(tag, "auto on light"), "black"));
        check(`${tag}: textcolor is used even with a low contrast`, allAre(id(tag, "low contrast"), "#202060"));
        check(`${tag}: textcolor has priority over the mode`,
            allAre(id(tag, "in light mode"), "#ff0000") && allAre(id(tag, "in dark mode"), "#ff0000"));

        // Changes at runtime
        const el = document.getElementById(id(tag, "auto on dark"));
        el.setAttribute("textcolor", "#202060");
        await wait(30);
        const isSet = allAre(el.id, "#202060");
        el.setAttribute("color", LIGHT);
        await wait(30);
        const isKept = allAre(el.id, "#202060");
        el.setAttribute("textcolor", "");
        await wait(30);
        const isAutoLight = allAre(el.id, "black");
        el.setAttribute("color", DARK);
        await wait(30);
        check(`${tag}: set, keep and unset textcolor at runtime`, isSet && isKept && isAutoLight && allAre(el.id, "white"));
    }
    check("#81: white text on an outlined translucent white chip", allAre("issue81", "white"));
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
