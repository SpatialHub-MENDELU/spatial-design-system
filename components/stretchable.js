import AFRAME from "aframe";
import { findNearestStretchableCorner } from "./stretchable-utils.js";
import { addInteractionTarget, removeInteractionTarget } from "../utils/interactionTarget.js";

const { THREE } = AFRAME;

/**
 * Lets the element be resized by its corners, by a pinch or by the trigger of a controller. The
 * component `interaction` decides when, and emits `stretch-started`, `stretch-moved` and
 * `stretch-ended` on the element.
 */
AFRAME.registerComponent("stretchable", {
  schema: {
    enabled: { type: "boolean", default: true },
    // Buttons of a controller that stretch: trigger, grip, a, b, x, y, menu, trackpad, thumbstick
    buttons: { type: "array", default: ["trigger"] },
    mode: { type: "string", default: "dimensions", oneOf: ["scale", "dimensions"] },
    // Used by the mode `dimensions`
    dimensionAxes: { type: "array", default: ["x", "y", "z"] },
    // Multiples of the original scale
    maxSize: { type: "number", default: 1.5 },
    minSize: { type: "number", default: 0.5 },
    // The point has to be close to the surface and, less strictly, to one of the corners (in metres)
    maxBoxTouchDistance: { type: "number", default: 0.03 },
    maxCornerSelectDistance: { type: "number", default: 0.06 },
  },

  init() {
    this.originalScale = this.el.object3D.scale.clone();
    this.point = new THREE.Vector3();
    this.position = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    addInteractionTarget(this.el, "stretchable");
  },

  // Distance of the nearest corner that the point can take, or null
  getCornerDistance(point) {
    if (!this.data.enabled) return null;
    const corner = this.findCorner(point);
    return corner ? corner.closestCornerWorld.distanceTo(point) : null;
  },

  findCorner(point) {
    this.el.object3D.updateWorldMatrix(true, false);
    return findNearestStretchableCorner(point, this.el, this.data.maxBoxTouchDistance, this.data.maxCornerSelectDistance);
  },

  startStretch(point) {
    const { centerWorld } = this.findCorner(point);
    // The centre is kept relative to the element, which the other hand can drag in the meantime
    this.center = this.toElement(centerWorld).clone();
    this.startScale = this.el.object3D.scale.clone();
    this.startPoint = this.toElement(point).sub(this.center).clone();
  },

  // Position relative to the element and rotated with it, but not scaled
  toElement(point) {
    const { object3D } = this.el;
    object3D.updateWorldMatrix(true, false);
    object3D.getWorldPosition(this.position);
    object3D.getWorldQuaternion(this.rotation).invert();
    return this.point.copy(point).sub(this.position).applyQuaternion(this.rotation);
  },

  // Resizes the element so that its corner follows the point. Returns whether the size has changed.
  stretchTo(worldPoint) {
    const { scale } = this.el.object3D;
    const { mode, dimensionAxes, minSize, maxSize } = this.data;
    const point = this.toElement(worldPoint).sub(this.center);
    const wholeRatio = point.length() / Math.max(this.startPoint.length(), 1e-6);
    const previous = scale.clone();

    ["x", "y", "z"].forEach((axis) => {
      if (mode === "dimensions" && !dimensionAxes.includes(axis)) return;
      const start = Math.abs(this.startPoint[axis]);
      // An element without a depth has no ratio in it
      const ratio = mode === "scale" || start < 1e-4 ? wholeRatio : Math.abs(point[axis]) / start;
      const original = this.originalScale[axis];
      scale[axis] = Math.min(original * maxSize, Math.max(original * minSize, this.startScale[axis] * ratio));
    });
    return !scale.equals(previous);
  },

  remove() {
    removeInteractionTarget(this.el, "stretchable");
  },
});
