import AFRAME from "aframe";
import { getSide, isConnectedController, isHand, isTrackedHand } from "../utils/trackedDevices.js";

const { THREE } = AFRAME;

// How long (ms) a hand can disappear before the element is hidden. Tracking often drops for a few frames.
const TRACKING_TIMEOUT = 500;

/**
 * Keeps the element at a controller or at the wrist of a hand, whichever is tracked on the given side.
 */
AFRAME.registerComponent("attach-to", {
  // So that the element does not lag behind the hand
  after: ["tracked-controls", "hand-tracking-controls"],

  schema: {
    side: { type: "string", default: "right", oneOf: ["left", "right"] },
    // What it can be attached to. If both are tracked, the first one is used.
    sources: { type: "array", default: ["controller", "hand"] },
    // In metres, relative to the controller or the wrist
    offset: { type: "vec3" },
    // In degrees
    rotation: { type: "vec3" },
    faceCamera: { type: "boolean", default: false },
    // Without it the element stays at the last position when nothing is tracked
    hideUntracked: { type: "boolean", default: true },
  },

  init() {
    this.time = 0;
    this.trackedAt = -Infinity;
    this.isHidden = false;
    this.matrix = new THREE.Matrix4();
    this.position = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.scale = new THREE.Vector3();
    this.parentRotation = new THREE.Quaternion();
    this.cameraPosition = new THREE.Vector3();
    this.extraRotation = new THREE.Quaternion();
    this.updateVisibility();
  },

  update() {
    const { x, y, z } = this.data.rotation;
    const { degToRad } = THREE.MathUtils;
    this.extraRotation.setFromEuler(new THREE.Euler(degToRad(x), degToRad(y), degToRad(z), "YXZ"));
  },

  tick(time) {
    this.time = time;
    const el = this.findTracked();
    if (el) {
      this.trackedAt = time;
      this.follow(el);
    }
    this.updateVisibility();
  },

  findTracked() {
    // Hands keep their last state when a session ends
    if (!this.el.sceneEl.xrSession) return null;
    for (const source of this.data.sources) {
      const isTracked = source === "hand" ? isTrackedHand : isConnectedController;
      const selector = source === "hand" ? "[hand-tracking-controls]" : "[tracked-controls]";
      for (const el of this.el.sceneEl.querySelectorAll(selector)) {
        if (isTracked(el) && getSide(el) === this.data.side) return el;
      }
    }
    return null;
  },

  follow(el) {
    el.object3D.updateWorldMatrix(true, false);
    this.matrix.copy(el.object3D.matrixWorld);
    // The entity of a hand stays at the origin of the rig, its first joint is the wrist
    if (isHand(el)) {
      this.matrix.multiply(new THREE.Matrix4().fromArray(el.components["hand-tracking-controls"].jointPoses, 0));
    }
    this.matrix.decompose(this.position, this.rotation, this.scale);

    const { object3D } = this.el;
    const { offset } = this.data;
    object3D.parent.updateWorldMatrix(true, false);
    object3D.position.set(offset.x, offset.y, offset.z).applyQuaternion(this.rotation).add(this.position);
    object3D.parent.worldToLocal(object3D.position);

    const camera = this.el.sceneEl.camera?.el;
    if (this.data.faceCamera && camera) {
      object3D.lookAt(camera.object3D.getWorldPosition(this.cameraPosition));
    } else {
      object3D.parent.getWorldQuaternion(this.parentRotation);
      object3D.quaternion.copy(this.parentRotation.invert()).multiply(this.rotation);
    }
    object3D.quaternion.multiply(this.extraRotation);
  },

  updateVisibility() {
    const isHidden = this.data.hideUntracked && this.time - this.trackedAt > TRACKING_TIMEOUT;
    // The attribute `visible` can hide the element too. It is not changed here, only its effect.
    if (isHidden) this.el.object3D.visible = false;
    else if (this.isHidden) this.showAgain();
    this.isHidden = isHidden;
  },

  showAgain() {
    this.el.object3D.visible = this.el.components.visible?.data ?? true;
  },

  remove() {
    if (this.isHidden) this.showAgain();
  },
});
