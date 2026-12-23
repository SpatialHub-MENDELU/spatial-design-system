import AFRAME from "aframe";
import { addInteractionTarget, findNearestComponent, removeInteractionTarget } from "../utils/interactionTarget.js";
import { isObjectTrulyVisible } from "../utils/utils.js";
import { computeElementBoundingBox } from "./stretchable-utils.js";

const { THREE } = AFRAME;

/**
 * Highlights the element under a mouse, a controller, a hand or a finger with a transparent box. On
 * a compound element (menu, list) it highlights its parts. Needs the `interaction` component.
 */
AFRAME.registerComponent("hoverable", {
  schema: {
    color: { type: "color", default: "#545454" },
    opacity: { type: "number", default: 0.4 },
    // Distance (in metres) of the highlight from the element
    padding: { type: "number", default: 0.005 },
  },

  init() {
    // Hovered element -> { pointers, mesh }
    this.hovered = new Map();
    this.center = new THREE.Vector3();
    this.size = new THREE.Vector3();
    this.worldScale = new THREE.Vector3();
    this.onHoverStarted = this.onHoverStarted.bind(this);
    this.onHoverEnded = this.onHoverEnded.bind(this);

    addInteractionTarget(this.el, "hoverable");
    this.el.addEventListener("hover-started", this.onHoverStarted);
    this.el.addEventListener("hover-ended", this.onHoverEnded);
  },

  update() {
    this.hovered.forEach(({ mesh }) => {
      mesh.material.color.set(this.data.color);
      mesh.material.opacity = this.data.opacity;
    });
  },

  tick() {
    this.hovered.forEach(({ mesh }, el) => this.updateHighlight(el, mesh));
  },

  onHoverStarted(event) {
    const el = event.target;
    if (findNearestComponent(el, "hoverable") !== this) return;

    let hover = this.hovered.get(el);
    if (!hover) {
      hover = { pointers: new Set(), mesh: this.createHighlight() };
      this.hovered.set(el, hover);
      this.updateHighlight(el, hover.mesh);
    }
    hover.pointers.add(event.detail.sourceEl ?? event.detail.source);
  },

  onHoverEnded(event) {
    const hover = this.hovered.get(event.target);
    if (!hover) return;
    hover.pointers.delete(event.detail.sourceEl ?? event.detail.source);
    if (!hover.pointers.size) this.removeHighlight(event.target);
  },

  createHighlight() {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: this.data.color,
        opacity: this.data.opacity,
        transparent: true,
        depthWrite: false,
      })
    );
    mesh.matrixAutoUpdate = false;
    // It must not hide the element from rays
    mesh.raycast = () => {};
    // In the scene, because inside of the element it would change its bounding box
    this.el.sceneEl.object3D.add(mesh);
    return mesh;
  },

  updateHighlight(el, mesh) {
    const box = computeElementBoundingBox(el);
    mesh.visible = !!box && !box.isEmpty() && isObjectTrulyVisible(el.object3D);
    if (!mesh.visible) return;

    el.object3D.updateWorldMatrix(true, false);
    this.worldScale.setFromMatrixScale(el.object3D.matrixWorld);
    box.getCenter(this.center);
    box.getSize(this.size);
    ["x", "y", "z"].forEach((axis) => {
      this.size[axis] += (2 * this.data.padding) / (this.worldScale[axis] || 1);
    });
    mesh.matrix.makeScale(this.size.x, this.size.y, this.size.z).setPosition(this.center);
    mesh.matrix.premultiply(el.object3D.matrixWorld);
    mesh.matrixWorldNeedsUpdate = true;
  },

  removeHighlight(el) {
    const { mesh } = this.hovered.get(el);
    this.hovered.delete(el);
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
  },

  remove() {
    this.el.removeEventListener("hover-started", this.onHoverStarted);
    this.el.removeEventListener("hover-ended", this.onHoverEnded);
    [...this.hovered.keys()].forEach((el) => this.removeHighlight(el));
    removeInteractionTarget(this.el, "hoverable");
  },
});
