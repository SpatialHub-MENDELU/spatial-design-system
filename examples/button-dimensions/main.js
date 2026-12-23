// Manual dimensions of buttons (issue #14):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/14
//
// `width` and `height` (in metres) resize only the background of the button, the
// content keeps its size and stays centered. Without them, the background is
// calculated from the content.
import "../../primitives/ar-button.js";
import "../../components/flexbox/flexbox.js";

const app = document.getElementById("app");
const report = document.getElementById("report");
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'%3E%3Ccircle cx='16' cy='16' r='12' fill='black'/%3E%3C/svg%3E";

const scene = document.createElement("a-scene");
scene.innerHTML = `
  <a-entity camera look-controls position="0 1.6 0"></a-entity>
  <a-entity raycaster="objects: .clickable" cursor="rayOrigin: mouse; fuse: false;"></a-entity>
  <a-sky color="#dde3ea"></a-sky>

  <a-ar-button id="auto" content="Button" position="-0.9 2.2 -1.8"></a-ar-button>
  <a-ar-button id="wide" content="Button" width="0.8" position="0 2.2 -1.8"></a-ar-button>
  <a-ar-button id="both" content="Button" width="0.6" height="0.4" position="0.9 2.2 -1.8"></a-ar-button>
  <a-ar-button id="icon-auto" content="Button" icon="${icon}" position="-0.9 1.8 -1.8"></a-ar-button>
  <a-ar-button id="icon" content="Button" icon="${icon}" width="0.8" position="0 1.8 -1.8"></a-ar-button>
  <a-ar-button id="outlined" content="Button" outlined="true" width="0.6" height="0.3" position="0.9 1.8 -1.8"></a-ar-button>
  <a-ar-button id="rounded" content="B" rounded="true" size="small" width="0.6" height="0.1" position="-0.9 1.5 -1.8"></a-ar-button>
  <a-ar-button id="dark" content="Button" mode="dark" position="0 1.5 -1.8"></a-ar-button>

  <a-plane flexbox="gap: 0.1 0; items: center" id="flexbox" width="1.6" height="0.3" color="white" position="0.4 1.15 -1.8">
    <a-ar-button id="flex-1" content="One" width="0.6"></a-ar-button>
    <a-ar-button id="flex-2" content="Two" width="0.4"></a-ar-button>
  </a-plane>
`;
app.appendChild(scene);

const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const get = (id) => document.getElementById(id);
const near = (a, b) => Math.abs(a - b) < 1e-4;

const size = (id) => {
    const geometry = get(id).components.button.buttonMesh.geometry;
    geometry.computeBoundingBox();
    return geometry.boundingBox.getSize(new THREE.Vector3());
};
const x = (id, selector) => get(id).querySelector(selector).object3D.position.x;
const fontSize = (id) => get(id).querySelector("a-troika-text").getAttribute("font-size");

async function runChecks() {
    const auto = size("auto");
    check("without dimensions, the size is given by the content", near(auto.x, 0.2 + 6 * 0.55 * 0.075) && near(auto.y, 0.175));
    check("width: only the width changes", near(size("wide").x, 0.8) && near(size("wide").y, auto.y));
    check("width and height", near(size("both").x, 0.6) && near(size("both").y, 0.4));
    check("the text keeps its size and stays in the center",
        fontSize("both") === fontSize("auto") && x("both", "a-troika-text") === 0);
    check("icon and text keep their positions around the center",
        near(x("icon", "a-image"), x("icon-auto", "a-image")) && near(x("icon", "a-troika-text"), x("icon-auto", "a-troika-text")));
    const rounded = size("rounded");
    check("rounded corners fit in a low button", near(rounded.x, 0.6) && near(rounded.y, 0.1));

    // Changes at runtime
    let clicks = 0;
    get("dark").addEventListener("button-clicked", () => clicks++);
    const darkColor = get("dark").components.button.buttonMesh.material.color.getHexString();
    get("dark").setAttribute("width", 0.7);
    get("dark").setAttribute("height", 0.2);
    await wait(50);
    check("dimensions can be changed at runtime", near(size("dark").x, 0.7) && near(size("dark").y, 0.2));
    check("...and the button keeps its color", get("dark").components.button.buttonMesh.material.color.getHexString() === darkColor);
    get("dark").setAttribute("content", "Changed");
    await wait(50);
    get("dark").emit("click");
    check(`button-clicked is emitted once per click, also after changes (${clicks})`, clicks === 1);
    get("dark").setAttribute("content", "Button");
    get("dark").setAttribute("width", 0);
    get("dark").setAttribute("height", 0);
    await wait(50);
    check("0 returns to the size given by the content", near(size("dark").x, auto.x) && near(size("dark").y, auto.y));

    const edges = (id) => {
        const position = get(id).object3D.position.x;
        const width = size(id).x * get(id).object3D.scale.x;
        return [position - width / 2, position + width / 2];
    };
    const space = edges("flex-2")[0] - edges("flex-1")[1];
    check(`flexbox places buttons next to each other with the gap of 0.1 (${space.toFixed(3)})`, // the shadow is a part of the button
        space > 0.09 && space < 0.14 && edges("flex-1")[0] > -0.81 && edges("flex-2")[1] < 0.81);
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
