// Selection modes of the menu component (issues #141 and #154):
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/141
// https://github.com/SpatialHub-MENDELU/spatial-design-system/issues/154
//
//   basic    - a clicked item is highlighted only briefly, emits `select`
//   single   - one selected item at a time; `deselect` when it is unselected
//              (by clicking it again or by selecting another item)
//   multiple - any number of selected items; `deselect` when unselecting
//   mixed single   - a `single` menu with action items (`selectable: false`)
//                    that only flash and keep the selected tool highlighted
//   mixed multiple - a `multiple` menu with toggles and action items (#154)
//
// Programmatic selection: emit `select-item` / `deselect-item` on the menu
// with `{ index }` (position in `items`) or `{ title }` (#154).
//
// The menus can be clicked with the mouse. On load, the page also runs
// automated checks (simulated clicks) and reports OK/FAIL in the overlay.
import "../../primitives/ar-menu.js";

const app = document.getElementById("app");
const report = document.getElementById("report");
const scene = document.createElement("a-scene");

const items = `[
    {'color':'#FF3333','title':'Home','textColor':'white'},
    {'color':'#efbf30','title':'About','textColor':'white'},
    {'color':'#33658A','title':'Profile','textColor':'white'},
    {'color':'#9966CC','title':'Contact','textColor':'white'}
]`;

const mixedItems = `[
    {'color':'#FF3333','title':'Area','textColor':'white'},
    {'color':'#efbf30','title':'Distance','textColor':'white'},
    {'color':'#33658A','title':'Previous','textColor':'white','selectable':false},
    {'color':'#9966CC','title':'Next','textColor':'white','selectable':false}
]`;

const mixedMultipleItems = `[
    {'color':'#FF3333','title':'Grid','textColor':'white'},
    {'color':'#efbf30','title':'Labels','textColor':'white'},
    {'color':'#33658A','title':'Undo','textColor':'white','selectable':false},
    {'color':'#9966CC','title':'Reset','textColor':'white','selectable':false}
]`;

const ACTIVE = "#00FF00";

scene.innerHTML = `
  <a-entity id="mouseRaycaster"
            raycaster="objects: .clickable"
            cursor="rayOrigin: mouse; fuse: false;"></a-entity>

  <a-entity camera look-controls position="0 1.6 1.2"></a-entity>
  <a-entity laser-controls="hand: right" raycaster="objects: .clickable"></a-entity>
  <a-entity laser-controls="hand: left" raycaster="objects: .clickable"></a-entity>
  

  <a-text value="basic" align="center" width="2" color="black" position="-1.6 2.15 -1"></a-text>
  <a-text value="single" align="center" width="2" color="black" position="-0.8 2.15 -1"></a-text>
  <a-text value="multiple" align="center" width="2" color="black" position="0 2.15 -1"></a-text>
  <a-text value="mixed (single)" align="center" width="2" color="black" position="0.8 2.15 -1"></a-text>
  <a-text value="mixed (multiple)" align="center" width="2" color="black" position="1.6 2.15 -1"></a-text>

  <sds-menu id="basic" position="-1.6 1.6 -1" color="#ECECEC" activecolor="${ACTIVE}"
             selectionmode="basic" items="${items}"></sds-menu>
  <sds-menu id="single" position="-0.8 1.6 -1" color="#ECECEC" activecolor="${ACTIVE}"
             selectionmode="single" items="${items}"></sds-menu>
  <sds-menu id="multiple" position="0 1.6 -1" color="#ECECEC" activecolor="${ACTIVE}"
             selectionmode="multiple" items="${items}"></sds-menu>
  <sds-menu id="mixed-single" position="0.8 1.6 -1" color="#ECECEC" activecolor="${ACTIVE}"
             selectionmode="single" items="${mixedItems}"></sds-menu>
  <sds-menu id="mixed-multiple" position="1.6 1.6 -1" color="#ECECEC" activecolor="${ACTIVE}"
             selectionmode="multiple" items="${mixedMultipleItems}"></sds-menu>

  <a-sky color="#dde3ea"></a-sky>
`;

app.appendChild(scene);

// Log events of all menus (also for manual testing with the mouse)
const events = [];
["basic", "single", "multiple", "mixed-single", "mixed-multiple"].forEach((id) => {
    const menu = document.getElementById(id);
    ["select", "deselect"].forEach((name) => {
        menu.addEventListener(name, (e) => {
            events.push({ menu: id, name, title: e.detail.item.title, selected: e.detail.selectedItems.map(i => i.title) });
            console.log(`[${id}] ${name}`, e.detail.item.title, e.detail.selectedItems.map(i => i.title));
        });
    });
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const check = (label, condition) => results.push({ label, ok: !!condition });

const isHighlighted = (menuId, index) => {
    const item = document.getElementById(menuId).components.menu.itemEls[index];
    return item.getAttribute("material").color.toUpperCase() === ACTIVE;
};
const highlighted = (menuId) =>
    document.getElementById(menuId).components.menu.itemEls.map((_, i) => isHighlighted(menuId, i));
const click = (menuId, index) => document.getElementById(menuId).components.menu.itemEls[index].emit("click");
const take = () => events.splice(0, events.length);
// The menu reorders its items for the layout, so look them up by title
const indexOf = (menuId, title) =>
    document.getElementById(menuId).components.menu.items.findIndex(i => i.title === title);
const isOn = (menuId, title) => isHighlighted(menuId, indexOf(menuId, title));
const clickTitle = (menuId, title) => click(menuId, indexOf(menuId, title));

async function runChecks() {
    // --- basic ---
    take();
    click("basic", 0);
    let ev = take();
    check("basic: click emits one select", ev.length === 1 && ev[0].name === "select");
    check("basic: item highlighted right after click", isHighlighted("basic", 0));
    await wait(500);
    check("basic: highlight is gone after a moment", !highlighted("basic").some(Boolean));
    click("basic", 0);
    ev = take();
    check("basic: second click emits select again (no deselect)", ev.length === 1 && ev[0].name === "select");
    await wait(500);

    // --- single ---
    click("single", 0);
    ev = take();
    check("single: click emits select", ev.length === 1 && ev[0].name === "select");
    check("single: item stays highlighted", (await wait(500), isHighlighted("single", 0)));
    click("single", 1);
    ev = take();
    check("single: selecting another item deselects the previous one first",
        ev.length === 2 && ev[0].name === "deselect" && ev[0].title !== ev[1].title && ev[1].name === "select");
    check("single: only one item highlighted", highlighted("single").filter(Boolean).length === 1 && isHighlighted("single", 1));
    check("single: selectedItems has one item", ev[1].selected.length === 1);
    click("single", 1);
    ev = take();
    check("single: clicking the selected item emits deselect", ev.length === 1 && ev[0].name === "deselect");
    check("single: nothing highlighted", !highlighted("single").some(Boolean));

    // --- multiple ---
    click("multiple", 0);
    click("multiple", 2);
    ev = take();
    check("multiple: two selects", ev.length === 2 && ev.every(e => e.name === "select"));
    check("multiple: both items highlighted", isHighlighted("multiple", 0) && isHighlighted("multiple", 2));
    check("multiple: selectedItems has two items", ev[1].selected.length === 2);
    click("multiple", 0);
    ev = take();
    check("multiple: clicking a selected item emits deselect", ev.length === 1 && ev[0].name === "deselect");
    check("multiple: the other item stays highlighted", !isHighlighted("multiple", 0) && isHighlighted("multiple", 2));

    // --- reset-selection and showselection=false ---
    document.getElementById("multiple").emit("reset-selection");
    check("reset-selection clears highlights", !highlighted("multiple").some(Boolean));
    // Primitive attributes are mapped to the component asynchronously
    document.getElementById("multiple").setAttribute("showselection", false);
    await wait(50);
    click("multiple", 1);
    ev = take();
    check("showselection=false: still emits select, no highlight", ev.length === 1 && ev[0].name === "select" && !isHighlighted("multiple", 1));
    document.getElementById("multiple").setAttribute("showselection", true);

    // --- switching mode at runtime resets the selection ---
    click("single", 3);
    take();
    document.getElementById("single").setAttribute("selectionmode", "multiple");
    await wait(50);
    check("changing selectionmode resets the selection", !highlighted("single").some(Boolean));
    document.getElementById("single").setAttribute("selectionmode", "single");
    await wait(50);
    take();

    // --- mixed: selectable:false items in a single menu (#154) ---
    clickTitle("mixed-single", "Area");
    take();
    clickTitle("mixed-single", "Next");
    ev = take();
    check("mixed single: action item emits only select (no deselect of the tool)",
        ev.length === 1 && ev[0].name === "select" && ev[0].title === "Next");
    check("mixed single: selectedItems still contains the tool", ev[0]?.selected.join() === "Area");
    check("mixed single: action item flashes", isOn("mixed-single", "Next"));
    await wait(500);
    check("mixed single: action item highlight is gone, tool stays highlighted",
        !isOn("mixed-single", "Next") && isOn("mixed-single", "Area"));
    clickTitle("mixed-single", "Distance");
    ev = take();
    check("mixed single: selecting another tool deselects the previous one",
        ev.length === 2 && ev[0].name === "deselect" && ev[0].title === "Area" && ev[1].title === "Distance");

    // --- mixed: selectable:false items in a multiple menu (#154) ---
    clickTitle("mixed-multiple", "Grid");
    clickTitle("mixed-multiple", "Labels");
    take();
    clickTitle("mixed-multiple", "Undo");
    ev = take();
    check("mixed multiple: action item emits only select, toggles stay selected",
        ev.length === 1 && ev[0].name === "select" && ev[0].title === "Undo" && ev[0].selected.join() === "Grid,Labels");
    check("mixed multiple: action item flashes", isOn("mixed-multiple", "Undo"));
    await wait(500);
    check("mixed multiple: action highlight is gone, both toggles stay highlighted",
        !isOn("mixed-multiple", "Undo") && isOn("mixed-multiple", "Grid") && isOn("mixed-multiple", "Labels"));
    clickTitle("mixed-multiple", "Undo");
    ev = take();
    check("mixed multiple: clicking an action item again emits select again (no deselect)",
        ev.length === 1 && ev[0].name === "select");
    clickTitle("mixed-multiple", "Grid");
    ev = take();
    check("mixed multiple: clicking a toggle again deselects only it",
        ev.length === 1 && ev[0].name === "deselect" && ev[0].title === "Grid" &&
        !isOn("mixed-multiple", "Grid") && isOn("mixed-multiple", "Labels"));
    // An app can e.g. reset the toggles from the "Reset" action
    const mixedMultiple = document.getElementById("mixed-multiple");
    mixedMultiple.addEventListener("select", (e) => {
        if (e.detail.item.title === "Reset") {
            e.detail.selectedItems.forEach((item) => mixedMultiple.emit("deselect-item", { title: item.title }));
        }
    });
    await wait(500);
    clickTitle("mixed-multiple", "Reset");
    ev = take();
    check("mixed multiple: action item can deselect the toggles via deselect-item",
        ev.length === 2 && ev[0].title === "Reset" && ev[1].name === "deselect" && ev[1].title === "Labels" &&
        !isOn("mixed-multiple", "Labels"));
    await wait(500);

    // --- programmatic selection: select-item / deselect-item (#154) ---
    const mixed = document.getElementById("mixed-single");
    mixed.emit("select-item", { title: "Area" });
    ev = take();
    check("select-item by title selects it and unselects the other tool (single)",
        isOn("mixed-single", "Area") && !isOn("mixed-single", "Distance"));
    check("select-item emits deselect of the previous tool and select, like a click",
        ev.length === 2 && ev[0].name === "deselect" && ev[0].title === "Distance" &&
        ev[1].name === "select" && ev[1].title === "Area" && ev[1].selected.join() === "Area");
    mixed.emit("select-item", { title: "Area" });
    check("select-item on an already selected item does nothing", isOn("mixed-single", "Area") && take().length === 0);
    mixed.emit("deselect-item", { title: "Area" });
    ev = take();
    check("deselect-item by title unselects it and emits deselect",
        !isOn("mixed-single", "Area") && ev.length === 1 && ev[0].name === "deselect" && ev[0].title === "Area");
    // index refers to the order of the items prop (not the internal order)
    mixed.emit("select-item", { index: 1 });
    ev = take();
    check("select-item by index uses the order of the items prop",
        isOn("mixed-single", "Distance") && ev.length === 1 && ev[0].title === "Distance");
    mixed.emit("select-item", { index: 3 });
    ev = take();
    check("select-item on an action item flashes it and emits select",
        isOn("mixed-single", "Next") && isOn("mixed-single", "Distance") &&
        ev.length === 1 && ev[0].name === "select" && ev[0].title === "Next" &&
        mixed.components.menu._getSelectedItems().length === 1);
    await wait(500);
    check("…and the flash goes away", !isOn("mixed-single", "Next"));
    document.getElementById("multiple").emit("select-item", { index: 0 });
    document.getElementById("multiple").emit("select-item", { index: 3 });
    check("select-item in multiple mode keeps other items selected",
        isOn("multiple", "Home") && isOn("multiple", "Contact"));
    document.getElementById("multiple").emit("reset-selection");
    take();

    const failed = results.filter(r => !r.ok).length;
    report.innerHTML =
        `<b class="${failed ? "fail" : "ok"}">${failed ? `FAIL (${failed}/${results.length})` : `OK (${results.length} checks)`}</b>\n` +
        results.map(r => `<span class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"}</span> ${r.label}`).join("\n") +
        "\n\nClick the items to try the modes (events in the console).";
    window.__menuSelectionResult = { failed, results };
}

scene.addEventListener("loaded", () => setTimeout(runChecks, 500));
