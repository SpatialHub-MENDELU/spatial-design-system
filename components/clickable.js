import AFRAME from "aframe";
import { addInteractionTarget, findNearestComponent, removeInteractionTarget } from "../utils/interactionTarget.js";

/**
 * Makes an element clickable by all devices of the `interaction` component and animates presses.
 * UI elements are clickable without it, there it only adds the animation and the options. On
 * a compound element (menu, list) it applies to all its parts, unless they have their own `clickable`.
 */
AFRAME.registerComponent("clickable", {
  schema: {
    enabled: { type: "boolean", default: true },
    // Buttons of a controller that click: trigger, grip, a, b, x, y, menu, trackpad, thumbstick
    buttons: { type: "array", default: ["trigger"] },
    pressAnimation: { type: "boolean", default: true },
    pressScale: { type: "number", default: 0.9 },
    // Overrides `touchTolerance` of `interaction` (in metres), -1 keeps it
    touchTolerance: { type: "number", default: -1 },
  },

  init() {
    // Pressed element -> { pointers, originalScale, pressedScale }
    this.pressed = new Map();
    this.onPressStarted = this.onPressStarted.bind(this);
    this.onPressEnded = this.onPressEnded.bind(this);

    addInteractionTarget(this.el, "clickable");
    this.el.addEventListener("press-started", this.onPressStarted);
    this.el.addEventListener("press-ended", this.onPressEnded);
  },

  isClickButton(button) {
    return this.data.buttons.includes(button);
  },

  // How many times smaller the element is because of the press animation
  getPressScale(el) {
    const press = this.pressed.get(el);
    return press?.pressedScale && el.object3D.scale.equals(press.pressedScale) ? press.scale : 1;
  },

  getPointerKey({ source, sourceEl, button }) {
    return `${source} ${sourceEl?.object3D.id} ${button}`;
  },

  onPressStarted(event) {
    const el = event.target;
    const { button } = event.detail;
    if (findNearestComponent(el, "clickable") !== this) return;
    if (!this.data.pressAnimation) return;
    if (button !== null && !this.isClickButton(button)) return;

    let press = this.pressed.get(el);
    if (!press) {
      const { scale } = el.object3D;
      press = { pointers: new Set(), originalScale: scale.clone(), scale: this.data.pressScale };
      scale.multiplyScalar(press.scale);
      press.pressedScale = scale.clone();
      this.pressed.set(el, press);
    }
    press.pointers.add(this.getPointerKey(event.detail));
  },

  onPressEnded(event) {
    const press = this.pressed.get(event.target);
    if (!press) return;
    press.pointers.delete(this.getPointerKey(event.detail));
    if (!press.pointers.size) this.endPress(event.target);
  },

  endPress(el) {
    const { originalScale, pressedScale } = this.pressed.get(el);
    this.pressed.delete(el);
    // Something else, e.g. an animation, may have changed the scale in the meantime
    if (el.object3D.scale.equals(pressedScale)) el.object3D.scale.copy(originalScale);
  },

  remove() {
    this.el.removeEventListener("press-started", this.onPressStarted);
    this.el.removeEventListener("press-ended", this.onPressEnded);
    [...this.pressed.keys()].forEach((el) => this.endPress(el));
    removeInteractionTarget(this.el, "clickable");
  },
});
