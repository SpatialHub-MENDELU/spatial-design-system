import AFRAME from "aframe";
import "../components/position.js";

const { THREE } = AFRAME;

const origin = new THREE.Vector3();
const direction = new THREE.Vector3();
const quaternion = new THREE.Quaternion();

AFRAME.registerComponent("controllers", {
  schema: {
    leftEnabled: { type: "boolean", default: true },
    rightEnabled: { type: "boolean", default: true },
    leftColor: { type: "color", default: "#cfc7c6" },
    rightColor: { type: "color", default: "#cfc7c6" },
    cursorSize: { type: "number", default: 0.01 },
    raycastLength: { type: "number", default: 10 },
  },

  init() {
    this.controllerEls = [];

    this.el.sceneEl.addEventListener("loaded", () => {
      this.setupControllers();
    });

    if (!AFRAME.components["raycaster-cursor"]) {
      this.registerRaycasterCursor();
    }
  },

  tick() {
    this.controllerEls.forEach((el) => this.updateRay(el));
  },

  // The entity of a controller is placed by its grip, but a device points in another direction, which
  // differs by its type. The ray of the device is also the one that its own menus use.
  updateRay(el) {
    const { frame, xrSession } = this.el.sceneEl;
    const { raycaster } = el.components ?? {};
    if (!frame || !xrSession || !raycaster) return;

    for (const { handedness, hand, gripSpace, targetRaySpace } of xrSession.inputSources) {
      if (hand || !gripSpace || el.id !== `${handedness}Hand`) continue;
      const transform = frame.getPose(targetRaySpace, gripSpace)?.transform;
      if (!transform) return;
      origin.copy(transform.position);
      direction.set(0, 0, -1).applyQuaternion(quaternion.copy(transform.orientation));
      // It is constant for a device, so it is set only once
      const { data } = raycaster;
      if (origin.distanceTo(data.origin) < 0.002 && direction.distanceTo(data.direction) < 0.005) return;
      el.setAttribute("raycaster", { origin: origin.clone(), direction: direction.clone() });
      return;
    }
  },

  setupControllers() {
    const rig = this.el.sceneEl.querySelector("#rig");

    if (this.data.leftEnabled) {
      const leftHand = this.createController("left", this.data.leftColor);
      this.controllerEls.push(leftHand);

      if (rig) {
        rig.appendChild(leftHand);
      } else {
        this.el.sceneEl.appendChild(leftHand);
      }
    }

    if (this.data.rightEnabled) {
      const rightHand = this.createController("right", this.data.rightColor);
      this.controllerEls.push(rightHand);

      if (rig) {
        rig.appendChild(rightHand);
      } else {
        this.el.sceneEl.appendChild(rightHand);
      }
    }
  },

  createController(hand, color) {
    const controller = document.createElement("a-entity");
    controller.setAttribute("id", `${hand}Hand`);
    controller.setAttribute("oculus-touch-controls", `hand: ${hand}`);
    controller.setAttribute("vive-controls", `hand: ${hand}`);
    controller.setAttribute("meta-touch-controls", `hand: ${hand}`);
    controller.setAttribute("windows-motion-controls", `hand: ${hand}`);

    controller.setAttribute("raycaster", {
      showLine: true,
      lineColor: color,
      far: this.data.raycastLength,
      direction: "0 -0.4 -1", // Until the device is known, see `updateRay`
      origin: "0 0 0",
      // The raycaster of A-Frame does not look into child entities by itself
      objects: ".clickable, .clickable *",
    });

    const cursor = document.createElement("a-sphere");
    cursor.setAttribute("radius", this.data.cursorSize);
    cursor.setAttribute("material", {
      color: color,
      shader: "flat",
      transparent: true,
      depthTest: true,
    });
    cursor.setAttribute("position", "0 0 0");
    cursor.setAttribute("raycaster-cursor", "");
    cursor.setAttribute("auto-scale", {
      enabled: true,
      factor: 1.0,
    });
    controller.appendChild(cursor);

    return controller;
  },

  update(oldData) {
    if (this.needsControllerRecreation(oldData)) {
      this.remove();
      this.setupControllers();
    }
  },

  needsControllerRecreation(oldData) {
    return (
      (oldData.leftEnabled !== undefined &&
        oldData.leftEnabled !== this.data.leftEnabled) ||
      (oldData.rightEnabled !== undefined &&
        oldData.rightEnabled !== this.data.rightEnabled) ||
      (oldData.leftColor !== undefined &&
        oldData.leftColor !== this.data.leftColor) ||
      (oldData.rightColor !== undefined &&
        oldData.rightColor !== this.data.rightColor) ||
      (oldData.cursorSize !== undefined &&
        oldData.cursorSize !== this.data.cursorSize)
    );
  },

  remove() {
    this.controllerEls.forEach((controller) => {
      if (controller.parentNode) {
        controller.parentNode.removeChild(controller);
      }
    });

    this.controllerEls = [];
  },

  registerRaycasterCursor() {
    AFRAME.registerComponent("raycaster-cursor", {
      init: function () {
        this.cursorDirection = new THREE.Vector3();
        this.defaultDistance = 0;

        this.onLoaded = this.onLoaded.bind(this);
        this.onIntersection = this.onIntersection.bind(this);
        this.onIntersectionCleared = this.onIntersectionCleared.bind(this);

        this.el.parentNode.addEventListener("loaded", this.onLoaded);
        this.el.parentNode.addEventListener(
          "raycaster-intersection",
          this.onIntersection
        );
        this.el.parentNode.addEventListener(
          "raycaster-intersection-cleared",
          this.onIntersectionCleared
        );
      },

      onLoaded: function () {
        if (this.el.parentNode.components.raycaster) {
          this.raycaster = this.el.parentNode.components.raycaster;
          this.defaultDistance = this.raycaster.data.far;

          this.updateCursorPosition(this.defaultDistance);
        }
      },

      onIntersection: function (evt) {
        const intersection = evt.detail.intersections[0];
        if (intersection && this.raycaster) {
          this.updateCursorPosition(intersection.distance);
        }
      },

      onIntersectionCleared: function () {
        if (this.raycaster) this.updateCursorPosition(this.defaultDistance);
      },

      updateCursorPosition: function (distance) {
        const { origin, direction } = this.raycaster.data;
        this.cursorDirection.copy(direction).normalize();
        this.el.object3D.position.copy(origin).addScaledVector(this.cursorDirection, distance);
      },

      tick: function () {
        if (!this.raycaster) return;

        if (
          this.raycaster.intersections &&
          this.raycaster.intersections.length > 0
        ) {
          const closestIntersection = this.raycaster.intersections[0];
          this.updateCursorPosition(closestIntersection.distance);
        } else {
          this.updateCursorPosition(this.defaultDistance);
        }
      },

      remove: function () {
        this.el.parentNode.removeEventListener("loaded", this.onLoaded);
        this.el.parentNode.removeEventListener(
          "raycaster-intersection",
          this.onIntersection
        );
        this.el.parentNode.removeEventListener(
          "raycaster-intersection-cleared",
          this.onIntersectionCleared
        );
      },
    });
  },
});
