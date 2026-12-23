import AFRAME from "aframe";
import { isObjectTrulyVisible } from "../utils/utils.js";
import { TARGET_CLASS, findNearestComponent } from "../utils/interactionTarget.js";
import { computeElementBoundingBox } from "./stretchable-utils.js";

const { THREE } = AFRAME;

const BUTTONS = {
  trigger: "trigger",
  grip: "grip",
  abutton: "a",
  bbutton: "b",
  xbutton: "x",
  ybutton: "y",
  menu: "menu",
  trackpad: "trackpad",
  thumbstick: "thumbstick",
};
// The other buttons of a controller emit only press-started and press-ended, unless `clickable` adds them
const DEFAULT_CLICK_BUTTON = "trigger";

// How often (ms) things that rarely change are refreshed
const MOUSE_REFRESH = 100;
const BOX_REFRESH = 500;
// Longest movement (px) of a mouse or a touch that still counts as a click beside all elements
const MAX_CLICK_DRAG = 10;
// How long (ms) a hand can disappear without ending what it does. Tracking often drops for a few frames.
const TRACKING_TIMEOUT = 500;

/**
 * One interaction for all devices. Set it on the scene; every element with the class `clickable` then
 * receives the same events from mouse, touchscreen, controllers (`controllers`, `laser-controls`)
 * and hands (`hands`):
 *
 *   hover-started, hover-ended, press-started, press-ended, click
 *
 * with the detail { source, side, sourceEl, point, button, intersection }.
 *
 * A click is emitted when a press ends on the element where it started. Fingers click on contact.
 * Options of single elements are in the component `clickable`, a highlight is in `hoverable`.
 * A click beside all elements emits `click-nothing` on the scene.
 */
AFRAME.registerComponent("interaction", {
  schema: {
    // Any of: mouse, touch, controller, hand
    sources: { type: "array", default: ["mouse", "touch", "controller", "hand"] },
    // Reach (in metres) of the mouse, touch and hand ray. Controllers use their own raycaster.
    far: { type: "number", default: 100 },
    // How far (in metres) from an element a fingertip still touches it. UI is flat, so without it
    // nothing would ever contain the fingertip.
    touchTolerance: { type: "number", default: 0.02 },
  },

  init() {
    // Key: id of a pointer event, XRInputSource, or an entity of a controller or a hand
    this.pointers = new Map();
    // Controllers and hands that are stretching or dragging something, so they must not click
    this.busyEls = new Set();
    this.boxes = new WeakMap();
    this.targets = this.el.getElementsByClassName(TARGET_CLASS);
    this.time = 0;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.origin = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.matrix = new THREE.Matrix4();
    this.tip = new THREE.Vector3();
    this.localPoint = new THREE.Vector3();
    this.worldScale = new THREE.Vector3();
    this.box = new THREE.Box3();
    this.pressRay = new THREE.Ray();
    this.sphere = new THREE.Sphere();

    [
      "onPointerMove", "onPointerDown", "onPointerUp", "onPointerCancel", "onSelectStart", "onSelectEnd",
      "onEnterXR", "onExitXR", "onButtonDown", "onButtonUp", "onControllerDisconnected",
      "onPinchStart", "onPinchEnd", "onBusy", "onFree", "addCanvasListeners",
    ].forEach((name) => { this[name] = this[name].bind(this); });

    this.sceneListeners = {
      "enter-vr": this.onEnterXR,
      "exit-vr": this.onExitXR,
      controllerdisconnected: this.onControllerDisconnected,
      pinchstarted: this.onPinchStart,
      pinchended: this.onPinchEnd,
      "stretch-started": this.onBusy,
      "stretch-ended": this.onFree,
      grabstarted: this.onBusy,
      grabended: this.onFree,
    };
    Object.keys(BUTTONS).forEach((button) => {
      this.sceneListeners[`${button}down`] = this.onButtonDown;
      this.sceneListeners[`${button}up`] = this.onButtonUp;
    });
    Object.entries(this.sceneListeners).forEach(([name, listener]) => this.el.addEventListener(name, listener));

    if (this.el.canvas) this.addCanvasListeners();
    else this.el.addEventListener("render-target-loaded", this.addCanvasListeners, { once: true });
    if (this.el.xrSession) this.onEnterXR();
  },

  update() {
    this.pointers.forEach((pointer, key) => {
      if (!this.isEnabled(pointer.source)) this.removePointer(key);
    });
  },

  tick(time) {
    this.time = time;
    this.pointers.forEach((pointer, key) => {
      if (pointer.event) this.updateScreenPointer(pointer);
      if (pointer.inputSource) this.updateScreenTouch(pointer);
      if (pointer.sourceEl && !pointer.sourceEl.isConnected) this.removePointer(key);
    });
    this.updateControllers();
    this.updateHands();
  },

  isEnabled(source) {
    // Controllers and hands keep their last state when a session ends
    if ((source === "controller" || source === "hand") && !this.session) return false;
    return this.data.sources.includes(source);
  },

  /* ---------- state shared by all devices ---------- */

  getPointer(key, source, sourceEl = null) {
    let pointer = this.pointers.get(key);
    if (!pointer) {
      pointer = { source, sourceEl, side: sourceEl && this.getSide(sourceEl), targetEl: null, hit: null, presses: new Map() };
      this.pointers.set(key, pointer);
    }
    return pointer;
  },

  // Ends everything the pointer does, without a click
  removePointer(key) {
    const pointer = this.pointers.get(key);
    if (!pointer) return;
    this.cancelPresses(pointer);
    this.setTarget(pointer, null);
    this.pointers.delete(key);
  },

  // `hit` is { el, point, intersection } or null
  setTarget(pointer, hit) {
    const el = hit?.el ?? null;
    const previousEl = pointer.targetEl;
    // The events of leaving an element get the last position on it
    if (el !== previousEl && previousEl) this.emitHover(pointer, previousEl, "hover-ended");
    pointer.targetEl = el;
    if (hit) pointer.hit = hit;
    if (el !== previousEl && el) this.emitHover(pointer, el, "hover-started");
  },

  emitHover(pointer, el, name) {
    // A finger on a touchscreen does not hover
    if (pointer.source !== "touch") this.emit(pointer, el, name, null);
  },

  press(pointer, button) {
    if (pointer.presses.has(button)) return;
    if (pointer.sourceEl && this.busyEls.has(pointer.sourceEl)) return;
    if (this.isDisabled(pointer.targetEl)) return;
    // Without a target it can still become a `click-nothing`
    pointer.presses.set(button, pointer.targetEl);
    if (pointer.targetEl) this.emit(pointer, pointer.targetEl, "press-started", button);
  },

  release(pointer, button) {
    if (!pointer.presses.has(button)) return;
    const el = pointer.presses.get(button);
    pointer.presses.delete(button);
    if (el) this.emit(pointer, el, "press-ended", button);
    if (el !== pointer.targetEl || !this.isClickButton(button, el)) return;
    if (el) this.emit(pointer, el, "click", button);
    else if (!this.isDragged(pointer)) this.emit(pointer, this.el, "click-nothing", button);
  },

  isDisabled(el) {
    return !!el && findNearestComponent(el, "clickable")?.data.enabled === false;
  },

  isClickButton(button, el) {
    // Only controllers have buttons
    if (button === null) return true;
    const clickable = el && findNearestComponent(el, "clickable");
    return clickable ? clickable.isClickButton(button) : button === DEFAULT_CLICK_BUTTON;
  },

  cancelPresses(pointer) {
    const presses = [...pointer.presses];
    pointer.presses.clear();
    presses.forEach(([button, el]) => el && this.emit(pointer, el, "press-ended", button));
  },

  // Dragging beside elements turns the camera (`look-controls`)
  isDragged({ event, downEvent }) {
    return !!downEvent && Math.hypot(event.clientX - downEvent.clientX, event.clientY - downEvent.clientY) > MAX_CLICK_DRAG;
  },

  emit(pointer, el, name, button) {
    const hit = el === this.el ? null : pointer.hit;
    el.emit(name, {
      source: pointer.source,
      side: pointer.side,
      sourceEl: pointer.sourceEl,
      point: hit?.point.clone() ?? null,
      button,
      intersection: hit?.intersection ?? null,
    });
  },

  // Side of a controller or a hand, from the A-Frame component that tracks it
  getSide(el) {
    const tracked = Object.entries(el.components).find(([name, component]) => name.endsWith("-controls") && component.data?.hand);
    return tracked?.[1].data.hand ?? null;
  },

  /* ---------- finding the target ---------- */

  toHit(intersection) {
    if (!isObjectTrulyVisible(intersection.object)) return null;
    let object = intersection.object;
    while (object && !object.el) object = object.parent;
    // The innermost mesh is often only a part of a control, e.g. its icon or label
    const el = object?.el.closest?.(`.${TARGET_CLASS}`);
    return el ? { el, point: intersection.point, intersection } : null;
  },

  findFirstHit(intersections) {
    for (const intersection of intersections) {
      const hit = this.toHit(intersection);
      if (hit) return hit;
    }
    return null;
  },

  // A pressed element can be smaller because of its animation. A ray near its edge would miss it and
  // the click would be lost, so the original size counts until the release.
  keepPressed(pointer, hit, ray) {
    for (const el of new Set(pointer.presses.values())) {
      const pressScale = this.getPressScale(el);
      if (!el?.isConnected || el === hit?.el || pressScale === 1) continue;
      const box = this.getBox(el);
      if (!box) continue;

      el.object3D.updateWorldMatrix(true, false);
      this.pressRay.copy(ray).applyMatrix4(this.matrix.copy(el.object3D.matrixWorld).invert());
      this.box.copy(box);
      this.enlarge(this.box, pressScale);
      const point = this.pressRay.intersectBox(this.box, new THREE.Vector3())?.applyMatrix4(el.object3D.matrixWorld);
      // Something else can be in front of it
      if (point && !(hit?.intersection.distance < ray.origin.distanceTo(point))) return { el, point, intersection: null };
    }
    return hit;
  },

  getPressScale(el) {
    return (el && findNearestComponent(el, "clickable")?.getPressScale(el)) || 1;
  },

  // To the size before the press animation
  enlarge(box, pressScale) {
    if (pressScale >= 1) return;
    box.min.divideScalar(pressScale);
    box.max.divideScalar(pressScale);
  },

  // Uses the ray already set in `this.raycaster`
  raycast(pointer) {
    this.raycaster.far = this.data.far;
    this.raycaster.camera = this.el.camera;
    const objects = [];
    for (const el of this.targets) {
      // Nested targets are found through the outer one
      if (el.object3D && !el.parentElement.closest(`.${TARGET_CLASS}`)) objects.push(el.object3D);
    }
    return this.keepPressed(pointer, this.findFirstHit(this.raycaster.intersectObjects(objects, true)), this.raycaster.ray);
  },

  raycastFromScreen(pointer) {
    const { event } = pointer;
    if (!this.el.camera) return null;
    const bounds = this.el.canvas.getBoundingClientRect();
    this.ndc.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1
    );
    this.el.camera.updateWorldMatrix(true, false);
    this.raycaster.setFromCamera(this.ndc, this.el.camera);
    return this.raycast(pointer);
  },

  // `object3D` is the space the WebXR poses are in, i.e. the rig. Returns undefined without a pose.
  raycastFromInputSource(pointer, inputSource, object3D, frame = this.el.frame) {
    const referenceSpace = this.el.renderer.xr.getReferenceSpace();
    if (!frame || !referenceSpace || !inputSource?.targetRaySpace) return undefined;
    const pose = frame.getPose(inputSource.targetRaySpace, referenceSpace);
    if (!pose) return undefined;

    this.quaternion.copy(pose.transform.orientation);
    this.origin.copy(pose.transform.position);
    this.direction.set(0, 0, -1).applyQuaternion(this.quaternion);
    if (object3D) {
      object3D.updateWorldMatrix(true, false);
      this.origin.applyMatrix4(object3D.matrixWorld);
      this.direction.transformDirection(object3D.matrixWorld);
    }
    this.raycaster.set(this.origin, this.direction);
    return this.raycast(pointer);
  },

  /* ---------- mouse and touchscreen in a page ---------- */

  addCanvasListeners() {
    this.canvas = this.el.canvas;
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointerleave", this.onPointerCancel);
    // The button can be released outside of the canvas
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerCancel);
  },

  getScreenPointer(event) {
    // The page is not visible in an immersive session. Taps in AR come from onSelectStart.
    if (this.el.renderer?.xr.isPresenting) return null;
    const source = event.pointerType === "touch" ? "touch" : "mouse";
    if (!this.isEnabled(source)) return null;
    const pointer = this.getPointer(event.pointerId, source);
    pointer.event = event;
    return pointer;
  },

  onPointerMove(event) {
    const pointer = this.getScreenPointer(event);
    if (pointer) pointer.isMoved = true;
  },

  onPointerDown(event) {
    if (event.button !== 0) return;
    const pointer = this.getScreenPointer(event);
    if (!pointer) return;
    pointer.downEvent = event;
    this.updateScreenPointer(pointer, true);
    this.press(pointer, null);
  },

  onPointerUp(event) {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer || event.button !== 0) return;
    pointer.event = event;
    if (event.target === this.canvas) this.updateScreenPointer(pointer, true);
    else this.setTarget(pointer, null);
    this.release(pointer, null);
    if (pointer.source === "touch") this.removePointer(event.pointerId);
  },

  onPointerCancel(event) {
    this.removePointer(event.pointerId);
  },

  // The scene can move under a mouse that does not, so it is checked also without a move
  updateScreenPointer(pointer, isForced = false) {
    if (!isForced && !pointer.isMoved && this.time - (pointer.checkedAt ?? 0) < MOUSE_REFRESH) return;
    pointer.isMoved = false;
    pointer.checkedAt = this.time;
    this.setTarget(pointer, this.raycastFromScreen(pointer));
  },

  /* ---------- touchscreen in an AR session ---------- */

  onEnterXR() {
    // Pointers of the page would stay as they were
    this.pointers.forEach((pointer, key) => { if (pointer.event) this.removePointer(key); });
    if (!this.el.xrSession || this.session === this.el.xrSession) return;
    this.onExitXR();
    this.session = this.el.xrSession;
    this.session.addEventListener("selectstart", this.onSelectStart);
    this.session.addEventListener("selectend", this.onSelectEnd);
  },

  onExitXR() {
    if (!this.session) return;
    this.session.removeEventListener("selectstart", this.onSelectStart);
    this.session.removeEventListener("selectend", this.onSelectEnd);
    this.session = null;
    this.pointers.forEach((pointer, key) => { if (!pointer.event) this.removePointer(key); });
    this.busyEls.clear();
  },

  getRig() {
    return this.el.camera?.el?.object3D.parent ?? null;
  },

  onSelectStart(event) {
    // Controllers and hands have their own events
    if (event.inputSource.targetRayMode !== "screen" || !this.isEnabled("touch")) return;
    const pointer = this.getPointer(event.inputSource, "touch");
    pointer.inputSource = event.inputSource;
    this.setTarget(pointer, this.raycastFromInputSource(pointer, event.inputSource, this.getRig(), event.frame) ?? null);
    this.press(pointer, null);
  },

  updateScreenTouch(pointer) {
    const hit = this.raycastFromInputSource(pointer, pointer.inputSource, this.getRig());
    if (hit !== undefined) this.setTarget(pointer, hit);
  },

  onSelectEnd(event) {
    const pointer = this.pointers.get(event.inputSource);
    if (!pointer) return;
    // After the finger is lifted there may be no pose, then the last target is used
    const hit = this.raycastFromInputSource(pointer, event.inputSource, this.getRig(), event.frame);
    if (hit !== undefined) this.setTarget(pointer, hit);
    this.release(pointer, null);
    this.removePointer(event.inputSource);
  },

  /* ---------- controllers ---------- */

  // `controllers` forwards the buttons also to the element hit by the ray. Those are not controllers.
  isController(el) {
    return !!el.components?.raycaster && !el.components["hand-tracking-controls"] && this.getSide(el) !== null;
  },

  updateControllers() {
    if (!this.isEnabled("controller")) return;
    this.el.querySelectorAll("[raycaster]").forEach((el) => {
      if (!this.isController(el)) return;
      // Entities of controllers that are not connected exist too, they lie at the origin
      const isConnected = Object.values(el.components).some((component) => component.controllerPresent);
      if (isConnected || this.pointers.has(el)) this.updateController(this.getPointer(el, "controller", el));
    });
  },

  updateController(pointer) {
    const { raycaster } = pointer.sourceEl.components;
    const isBusy = this.busyEls.has(pointer.sourceEl);
    const hit = isBusy ? null : this.findFirstHit(raycaster.intersections);
    this.setTarget(pointer, this.keepPressed(pointer, hit, raycaster.raycaster.ray));
  },

  onButtonDown(event) {
    if (!this.isEnabled("controller") || !this.isController(event.target)) return;
    const pointer = this.getPointer(event.target, "controller", event.target);
    this.updateController(pointer);
    this.press(pointer, BUTTONS[event.type.replace(/down$/, "")]);
  },

  onButtonUp(event) {
    const pointer = this.pointers.get(event.target);
    if (!pointer) return;
    this.updateController(pointer);
    this.release(pointer, BUTTONS[event.type.replace(/up$/, "")]);
  },

  onControllerDisconnected(event) {
    this.removePointer(event.target);
    this.busyEls.delete(event.target);
  },

  // Stretching and dragging use the same buttons and gestures as a click
  onBusy(event) {
    const el = event.detail.handOrController ?? event.target;
    this.busyEls.add(el);
    const pointer = this.pointers.get(el);
    if (!pointer) return;
    this.cancelPresses(pointer);
    this.setTarget(pointer, null);
  },

  onFree(event) {
    this.busyEls.delete(event.detail.handOrController ?? event.target);
  },

  /* ---------- hands ---------- */

  updateHands() {
    if (!this.isEnabled("hand")) return;
    this.el.querySelectorAll("[hand-tracking-controls]").forEach((el) => {
      const hand = el.components["hand-tracking-controls"];
      if (!hand?.hasPoses) {
        const pointer = this.pointers.get(el);
        if (pointer && this.time - pointer.trackedAt > TRACKING_TIMEOUT) this.removePointer(el);
        return;
      }
      const pointer = this.getPointer(el, "hand", el);
      pointer.trackedAt = this.time;
      this.updateHand(pointer, hand);
    });
  },

  updateHand(pointer, hand) {
    const { sourceEl } = pointer;
    if (this.busyEls.has(sourceEl)) return;

    sourceEl.object3D.updateWorldMatrix(true, false);
    sourceEl.object3D.localToWorld(this.tip.copy(hand.indexTipPosition));
    let touchedEl = this.findTouched(this.tip);
    // A finger resting on the edge of the tolerance would touch the element again and again
    if (!touchedEl && pointer.touchedEl && this.distanceInside(pointer.touchedEl, this.tip, 1.5) !== null) {
      touchedEl = pointer.touchedEl;
    }

    if (touchedEl) {
      if (touchedEl === pointer.touchedEl) {
        pointer.hit.point.copy(this.tip);
        return;
      }
      this.endTouch(pointer);
      // A pinch at a distance ends when the hand touches something
      this.cancelPresses(pointer);
      pointer.touchedEl = touchedEl;
      this.setTarget(pointer, { el: touchedEl, point: this.tip.clone(), intersection: null });
      // Only a pointing finger that comes from outside clicks. A hand reaching for something else
      // or a finger sliding over a list does not.
      if (pointer.isOutside && sourceEl.getAttribute("pointing") === "true" && !this.isDisabled(touchedEl)) {
        pointer.isTouchPressed = true;
        this.press(pointer, null);
        this.emit(pointer, touchedEl, "click", null);
      }
      pointer.isOutside = false;
      return;
    }

    this.endTouch(pointer);
    pointer.isOutside = true;
    const inputSource = sourceEl.components["tracked-controls"]?.controller;
    this.setTarget(pointer, this.raycastFromInputSource(pointer, inputSource, sourceEl.object3D) ?? null);
  },

  endTouch(pointer) {
    pointer.touchedEl = null;
    if (!pointer.isTouchPressed) return;
    pointer.isTouchPressed = false;
    // The click was already emitted on contact
    this.cancelPresses(pointer);
  },

  onPinchStart(event) {
    const pointer = this.pointers.get(event.target);
    // A pinch inside of an element is for grabbing it, a pinch at a distance is a click
    if (!pointer || pointer.source !== "hand" || pointer.touchedEl) return;
    this.press(pointer, null);
  },

  onPinchEnd(event) {
    const pointer = this.pointers.get(event.target);
    if (pointer?.source === "hand" && !pointer.isTouchPressed) this.release(pointer, null);
  },

  // The innermost target that contains the point. From more of them a much smaller one (a key of
  // a keyboard, not its row), otherwise the one with the closest centre.
  findTouched(point) {
    let best = null;
    for (const el of this.targets) {
      const distance = this.distanceInside(el, point);
      if (distance === null) continue;
      let depth = 0;
      for (let node = el; node !== this.el; node = node.parentElement) depth++;
      const { radius } = this.sphere;
      if (best) {
        if (depth < best.depth) continue;
        if (depth === best.depth) {
          const ratio = radius / best.radius;
          if (ratio > 1.5 || (ratio > 1 / 1.5 && distance >= best.distance)) continue;
        }
      }
      best = { el, depth, distance, radius };
    }
    return best?.el ?? null;
  },

  // Box of the element in its local space, or null if it has no geometry
  getBox(el) {
    let cached = this.boxes.get(el);
    if (!cached || this.time - cached.time > BOX_REFRESH) {
      const box = computeElementBoundingBox(el);
      cached = { box: box && !box.isEmpty() ? box.clone() : null, time: this.time };
      this.boxes.set(el, cached);
    }
    return cached.box;
  },

  // Distance of the point to the centre of the element, or null if it does not touch it.
  // Leaves the bounding sphere of the element in `this.sphere`.
  distanceInside(el, point, toleranceRatio = 1) {
    if (!el.isConnected || !el.object3D) return null;
    const box = this.getBox(el);
    if (!box) return null;

    const { matrixWorld } = el.object3D;
    const ownTolerance = findNearestComponent(el, "clickable")?.data.touchTolerance ?? -1;
    const tolerance = (ownTolerance >= 0 ? ownTolerance : this.data.touchTolerance) * toleranceRatio;
    this.box.copy(box);
    this.enlarge(this.box, this.getPressScale(el));
    this.box.getBoundingSphere(this.sphere).applyMatrix4(matrixWorld);
    if (this.sphere.center.distanceTo(point) > this.sphere.radius + tolerance * 2) return null;

    this.localPoint.copy(point).applyMatrix4(this.matrix.copy(matrixWorld).invert());
    // The box is in the local space of the element, so the tolerance has to be too
    this.worldScale.setFromMatrixScale(matrixWorld);
    ["x", "y", "z"].forEach((axis) => {
      this.box.min[axis] -= tolerance / (this.worldScale[axis] || 1);
      this.box.max[axis] += tolerance / (this.worldScale[axis] || 1);
    });
    if (!this.box.containsPoint(this.localPoint) || !isObjectTrulyVisible(el.object3D)) return null;
    return this.sphere.center.distanceTo(point);
  },

  remove() {
    [...this.pointers.keys()].forEach((key) => this.removePointer(key));
    this.onExitXR();
    Object.entries(this.sceneListeners).forEach(([name, listener]) => this.el.removeEventListener(name, listener));
    this.el.removeEventListener("render-target-loaded", this.addCanvasListeners);
    this.canvas?.removeEventListener("pointermove", this.onPointerMove);
    this.canvas?.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas?.removeEventListener("pointerleave", this.onPointerCancel);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerCancel);
  },
});
