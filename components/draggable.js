import AFRAME from "aframe";
import { addInteractionTarget, removeInteractionTarget } from "../utils/interactionTarget.js";

/**
 * Lets the element be moved and rotated by a pinch inside of it or by the grip of a controller, also
 * at a distance. A pinch or a grip on a part of the element, e.g. on a button in a panel, drags the
 * whole element. The dragging itself is in the component `interaction`, which emits `drag-started`,
 * `drag-moved` and `drag-ended` on the element.
 */
AFRAME.registerComponent("draggable", {
  // More properties, not a single value, so that A-Frame accepts also the HTML form `draggable="true"`
  schema: {
    enabled: { type: "boolean", default: true },
    // Buttons of a controller that drag: trigger, grip, a, b, x, y, menu, trackpad, thumbstick
    buttons: { type: "array", default: ["grip"] },
  },

  init() {
    addInteractionTarget(this.el, "draggable");
  },

  remove() {
    removeInteractionTarget(this.el, "draggable");
  },
});
