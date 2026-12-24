import AFRAME from "aframe";
import { getSide, isController } from "../utils/trackedDevices.js";
import { isObjectTrulyVisible } from "../utils/utils.js";

const EVENTS = {
  trigger: "triggerdown",
  grip: "gripdown",
  a: "abuttondown",
  b: "bbuttondown",
  x: "xbuttondown",
  y: "ybuttondown",
};

/**
 * Moves the rig to the place on a surface where a controller points. Surfaces have the class
 * `teleportable`. A clickable element in front of a surface blocks it.
 */
AFRAME.registerComponent("controller-teleport", {
  schema: {
    enabled: { type: "boolean", default: true },
    hand: { type: "string", default: "right", oneOf: ["left", "right"] },
    button: { type: "string", default: "trigger", oneOf: ["trigger", "grip", "a", "b", "x", "y"] },
    // Added to the height of the surface. The height of the user is already in the pose of the headset, unless
    // the scene uses the reference space `local`.
    cameraHeight: { type: "number", default: 0 },
    interactionClass: { type: "string", default: "teleportable" },
  },

  init() {
    this.onButtonDown = this.onButtonDown.bind(this);
    this.controllerEl = null;
    // What was added to `objects` of the raycaster of the controller
    this.addedSelectors = [];
  },

  update(oldData) {
    const { sceneEl } = this.el;
    if (oldData.button) sceneEl.removeEventListener(EVENTS[oldData.button], this.onButtonDown);
    sceneEl.addEventListener(EVENTS[this.data.button], this.onButtonDown);
    this.releaseController();
  },

  // Controllers are created later than this component, and again when their options change
  tick() {
    if (this.controllerEl?.isConnected || !this.data.enabled) return;
    this.controllerEl = null;
    for (const el of this.el.sceneEl.querySelectorAll("[raycaster]")) {
      if (isController(el) && getSide(el) === this.data.hand) {
        this.useController(el);
        return;
      }
    }
  },

  // Lets the ray of the controller, and so its cursor, end at the surfaces
  useController(el) {
    this.controllerEl = el;
    this.addedSelectors = [];
    const { objects } = el.components.raycaster.data;
    // Without `objects` the raycaster checks everything
    if (!objects) return;
    const selectors = splitSelectors(objects);
    const surface = `.${this.data.interactionClass}`;
    this.addedSelectors = [surface, `${surface} *`].filter((selector) => !selectors.includes(selector));
    el.setAttribute("raycaster", "objects", [...selectors, ...this.addedSelectors].join(", "));
  },

  releaseController() {
    const el = this.controllerEl;
    this.controllerEl = null;
    if (!el?.components?.raycaster || !this.addedSelectors.length) return;
    const rest = splitSelectors(el.components.raycaster.data.objects).filter((selector) => !this.addedSelectors.includes(selector));
    el.setAttribute("raycaster", "objects", rest.join(", "));
  },

  onButtonDown(event) {
    const el = event.target;
    if (!this.data.enabled || !isController(el) || getSide(el) !== this.data.hand) return;
    const intersection = el.components.raycaster.intersections.find(({ object }) => isObjectTrulyVisible(object));
    if (intersection?.object.el?.closest(`.${this.data.interactionClass}`)) this.teleport(intersection);
  },

  teleport(intersection) {
    const rig = this.el.sceneEl.querySelector("#rig") ?? this.el.sceneEl.camera?.el.parentElement;
    if (!rig?.object3D || rig === this.el.sceneEl) return;

    const { position, parent } = rig.object3D;
    const from = position.clone();
    const to = intersection.point.clone();
    to.y += this.data.cameraHeight;
    parent.updateWorldMatrix(true, false);
    position.copy(parent.worldToLocal(to));
    this.el.emit("teleported", { from, to: position.clone(), intersection });
  },

  remove() {
    this.el.sceneEl.removeEventListener(EVENTS[this.data.button], this.onButtonDown);
    this.releaseController();
  },
});

function splitSelectors(objects) {
  return objects.split(",").map((selector) => selector.trim());
}
