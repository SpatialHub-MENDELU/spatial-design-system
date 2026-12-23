import AFRAME from "aframe";
import { findNearestStretchableCorner } from "./stretchable-utils.js";
import "../components/vrinteractive.js";

const { THREE } = AFRAME;

AFRAME.registerComponent("stretchable", {
  schema: {
    mode: {
      type: "string",
      default: "dimensions",
      oneOf: ["scale", "dimensions"],
    },
    dimensionAxes: {
      type: "array",
      default: ["x", "y", "z"],
    },
    maxSize: { type: "number", default: 1.5 },
    minSize: { type: "number", default: 0.5 },
    maxBoxTouchDistance: { type: "number", default: 0.03 },
    maxCornerSelectDistance: { type: "number", default: 0.06 },
    // Note: maxCornerSelectDistance is larger than maxBoxTouchDistance because:
    // 1. First we check if you're close to the box surface (strict: 3cm)
    // 2. Then we check if you're close to any corner of that box (looser: 6cm)
    // This allows corner selection even when the corner extends beyond the surface threshold
  },
  init() {
    this.el.setAttribute("obb-collider", "");
    this.el.classList.add("interactable", "interactive", "clickable");

    // Store the original scale for scaling bounds calculation
    this.originalScale = this.el.object3D.scale.clone();

    // Pinch state for this stretchable object
    this.pinchState = null;
    this.isActive = false;

    // Bind event handlers
    this.onStretchStart = this.onStretchStart.bind(this);
    this.onStretchMove = this.onStretchMove.bind(this);
    this.onStretchEnd = this.onStretchEnd.bind(this);

    // Listen for generic hand events
    document.addEventListener("hand-pinch-started", this.onStretchStart);
    document.addEventListener("hand-pinch-moved", this.onStretchMove);
    document.addEventListener("hand-pinch-ended", this.onStretchEnd);

    // Listen for generic controller events
    document.addEventListener("controller-triggerdown", this.onStretchStart);
    document.addEventListener("controller-move", this.onStretchMove);
    document.addEventListener("controller-triggerup", this.onStretchEnd);
  },

  onStretchStart(evt) {
    if (this.isActive) return; // Already handling a stretch

    const detail = evt.detail;
    const intersectionPoint =
      detail.pinchPointWorld || detail.intersectionPoint;
    const handOrController = detail.hand || detail.controller;

    if (!intersectionPoint) return;

    // Both scale and dimensions modes require corner interaction for precise control
    // Check if the intersection point is near a corner of this element only
    const best = findNearestStretchableCorner(
      intersectionPoint,
      this.el,
      this.data.maxBoxTouchDistance,
      this.data.maxCornerSelectDistance
    );
    if (!best) return; // Not a corner of this element

    // Both modes use the same corner-based scaling logic
    const centerWorld = best.centerWorld.clone();
    const initialScale = best.initialScale.clone();
    const axes = best.axes;

    // Vector from element center to the intersection point
    const initialVector = new THREE.Vector3()
      .copy(intersectionPoint)
      .sub(centerWorld);

    const initialLocal = new THREE.Vector3(
      axes[0].dot(initialVector),
      axes[1].dot(initialVector),
      axes[2].dot(initialVector)
    );

    const initialLocalAbs = new THREE.Vector3(
      Math.abs(initialLocal.x),
      Math.abs(initialLocal.y),
      Math.abs(initialLocal.z)
    );

    const initialDistanceToCenter = initialVector.length();

    // Avoid zero-distance to prevent division by zero
    if (initialDistanceToCenter < 1e-6) return;

    // Store stretch state
    this.pinchState = {
      handOrController,
      initialScale,
      centerWorld,
      initialDistanceToCenter,
      initialLocalAbs,
      uniform: this.data.mode === "scale",
      axes,
    };

    this.isActive = true;

    this.el.emit("stretch-started", {
      handOrController,
      intersectionPoint,
      pinchState: this.pinchState,
    });
  },

  onStretchMove(evt) {
    if (!this.isActive || !this.pinchState) return;

    const detail = evt.detail;
    const handOrController = detail.hand || detail.controller;

    const handEl = detail.hand;
    if (handEl) {
      // Store original grabEnabled state if not already stored
      if (this.pinchState.originalGrabEnabled === undefined) {
        const grabEnabledAttr = handEl.getAttribute("hand-grabbable-controls");
        this.pinchState.originalGrabEnabled =
          grabEnabledAttr?.grabEnabled ?? true;
      }
      handEl.setAttribute("hand-grabbable-controls", "grabEnabled", false);
    }

    // Only respond if this is the same hand/controller that started the stretch
    if (handOrController !== this.pinchState.handOrController) return;

    const currentPoint = detail.pinchPointWorld || detail.intersectionPoint;

    if (!currentPoint) return;

    const {
      initialScale,
      centerWorld,
      initialDistanceToCenter,
      initialLocalAbs,
      axes,
      uniform,
    } = this.pinchState;

    const currentVector = new THREE.Vector3()
      .copy(currentPoint)
      .sub(centerWorld);

    const currentDistanceToCenter = currentVector.length();
    if (currentDistanceToCenter < 1e-6) return;

    const currentLocal = new THREE.Vector3(
      axes[0].dot(currentVector),
      axes[1].dot(currentVector),
      axes[2].dot(currentVector)
    );
    const currentLocalAbs = new THREE.Vector3(
      Math.abs(currentLocal.x),
      Math.abs(currentLocal.y),
      Math.abs(currentLocal.z)
    );

    // Calculate scale bounds (used by both uniform and non-uniform scaling)
    // Use scale factors applied to the original scale
    const maxX = this.originalScale.x * this.data.maxSize;
    const maxY = this.originalScale.y * this.data.maxSize;
    const maxZ = this.originalScale.z * this.data.maxSize;
    const minX = this.originalScale.x * this.data.minSize;
    const minY = this.originalScale.y * this.data.minSize;
    const minZ = this.originalScale.z * this.data.minSize;

    // Uniform vs non-uniform scaling based on stretchable mode
    if (uniform) {
      const f =
        currentDistanceToCenter / Math.max(initialDistanceToCenter, 1e-6);
      const nx = Math.min(maxX, Math.max(minX, initialScale.x * f));
      const ny = Math.min(maxY, Math.max(minY, initialScale.y * f));
      const nz = Math.min(maxZ, Math.max(minZ, initialScale.z * f));
      this.el.object3D.scale.set(nx, ny, nz);
    } else {
      const EPS = 1e-4;
      const sx =
        initialLocalAbs.x > EPS
          ? currentLocalAbs.x / initialLocalAbs.x
          : currentDistanceToCenter / initialDistanceToCenter;
      const sy =
        initialLocalAbs.y > EPS
          ? currentLocalAbs.y / initialLocalAbs.y
          : currentDistanceToCenter / initialDistanceToCenter;
      const sz =
        initialLocalAbs.z > EPS
          ? currentLocalAbs.z / initialLocalAbs.z
          : currentDistanceToCenter / initialDistanceToCenter;

      // Apply dimensionAxes restrictions for dimensions mode only
      const allowedAxes = this.data.dimensionAxes || ["x", "y", "z"];

      const newScaleX = allowedAxes.includes("x")
        ? Math.min(maxX, Math.max(minX, initialScale.x * sx))
        : initialScale.x;

      const newScaleY = allowedAxes.includes("y")
        ? Math.min(maxY, Math.max(minY, initialScale.y * sy))
        : initialScale.y;

      const newScaleZ = allowedAxes.includes("z")
        ? Math.min(maxZ, Math.max(minZ, initialScale.z * sz))
        : initialScale.z;

      this.el.object3D.scale.set(newScaleX, newScaleY, newScaleZ);
    }

    this.el.emit("stretch-moved", {
      handOrController,
      currentPoint,
      newScale: this.el.object3D.scale.clone(),
      pinchState: this.pinchState,
    });
  },

  onStretchEnd(evt) {
    if (!this.isActive || !this.pinchState) return;

    const detail = evt.detail;
    const handOrController = detail.hand || detail.controller;

    // Only respond if this is the same hand/controller that started the stretch
    if (handOrController !== this.pinchState.handOrController) return;

    this.el.emit("stretch-ended", {
      handOrController,
      finalScale: this.el.object3D.scale.clone(),
      pinchState: this.pinchState,
    });

    const handEl = detail.hand;
    if (handEl && this.pinchState.originalGrabEnabled !== undefined) {
      handEl.setAttribute(
        "hand-grabbable-controls",
        "grabEnabled",
        this.pinchState.originalGrabEnabled
      );
    }

    this.pinchState = null;
    this.isActive = false;
  },

  remove() {
    // Remove generic hand event listeners
    document.removeEventListener("hand-pinch-started", this.onStretchStart);
    document.removeEventListener("hand-pinch-moved", this.onStretchMove);
    document.removeEventListener("hand-pinch-ended", this.onStretchEnd);

    // Remove generic controller event listeners
    document.removeEventListener("controller-triggerdown", this.onStretchStart);
    document.removeEventListener("controller-move", this.onStretchMove);
    document.removeEventListener("controller-triggerup", this.onStretchEnd);
  },
});
