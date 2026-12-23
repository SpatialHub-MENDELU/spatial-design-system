import AFRAME from "aframe";
import { jointIndices } from "./hands-utils.js";
import { appendTo } from "../../utils/utils.js";

AFRAME.registerComponent("hands", {
  schema: {
    leftEnabled: { type: "boolean", default: true },
    rightEnabled: { type: "boolean", default: true },
    leftHandColor: { type: "color", default: "#edccb6" },
    rightHandColor: { type: "color", default: "#edccb6" },
  },

  init() {
    this.handsEls = [];

    // Store pointing state to avoid unnecessary attribute updates
    this.pointingStateByHand = new Map();


    this.el.sceneEl.addEventListener("loaded", () => {
      this.setupHands();
    });
  },

  tick() {
    this.detectTipTap();
  },

  setupHands() {
    // Get the rig element - rig is important in XR mode, because it is the parent of the hands
    const rig = this.el.sceneEl.querySelector("#rig");

    if (this.data.leftEnabled) {
      const leftHand = this.createHand("left", this.data.leftHandColor);
      this.handsEls.push(leftHand);
      appendTo(leftHand, rig);
    }
    if (this.data.rightEnabled) {
      const rightHand = this.createHand("right", this.data.rightHandColor);
      this.handsEls.push(rightHand);
      appendTo(rightHand, rig);
    }
  },

  createHand(hand, color) {
    const handEl = document.createElement("a-entity");
    handEl.setAttribute("id", `${hand}`);
    handEl.setAttribute(
      "hand-tracking-controls",
      `hand: ${hand}; modelColor: ${color};`
    );
    handEl.setAttribute("pointing", false);

    return handEl;
  },

  // To make the click work, we need to check, whether the tip is pointing at the object and if the position is within the object's bounds
  detectTipTap: (function () {
    const tempMatrix = new THREE.Matrix4();
    const tempPosition = new THREE.Vector3();

    const EXTENDED_FINGER_THRESHOLD = 0.08; // 8cm - this is the distance between the index finger tip and the index finger metacarpal
    const CURLED_FINGER_THRESHOLD = 0.05; // 5cm - this is the distance between the other fingers tips and the metacarpals

    // Helper to get joint position from the jointPoses array.
    function getJointPosition(jointPoses, jointName) {
      const jointIndex = jointIndices[jointName];
      if (jointIndex === undefined) return null;

      // This matrixOffset is the offset in the jointPoses array to get the position of the joint, each joint has 16 values in the array.
      const matrixOffset = jointIndex * 16;
      tempMatrix.fromArray(jointPoses, matrixOffset);
      return tempPosition.setFromMatrixPosition(tempMatrix).clone();
    }

    return function () {
      this.handsEls.forEach((handEl) => {
        const handTrackingControls =
          handEl.components["hand-tracking-controls"];
        if (
          !handTrackingControls ||
          !handTrackingControls.hasPoses ||
          !handTrackingControls.jointPoses
        ) {
          // If tracking is lost, skip processing for this hand
          return;
        }

        const jointPoses = handTrackingControls.jointPoses;

        // Gesture detection using individual joint data
        const indexTipPos = getJointPosition(jointPoses, "index-finger-tip");
        const indexMetacarpalPos = getJointPosition(
          jointPoses,
          "index-finger-metacarpal"
        );
        const middleTipPos = getJointPosition(jointPoses, "middle-finger-tip");
        const middleMetacarpalPos = getJointPosition(
          jointPoses,
          "middle-finger-metacarpal"
        );
        const ringTipPos = getJointPosition(jointPoses, "ring-finger-tip");
        const ringMetacarpalPos = getJointPosition(
          jointPoses,
          "ring-finger-metacarpal"
        );
        const pinkyTipPos = getJointPosition(jointPoses, "pinky-finger-tip");
        const pinkyMetacarpalPos = getJointPosition(
          jointPoses,
          "pinky-finger-metacarpal"
        );

        if (!indexTipPos || !indexMetacarpalPos) {
          return;
        }

        const indexDist = indexTipPos.distanceTo(indexMetacarpalPos);

        // Calculate distances for other fingers, defaulting to 0 if positions unavailable
        const middleDist =
          middleTipPos && middleMetacarpalPos
            ? middleTipPos.distanceTo(middleMetacarpalPos)
            : 0;
        const ringDist =
          ringTipPos && ringMetacarpalPos
            ? ringTipPos.distanceTo(ringMetacarpalPos)
            : 0;
        const pinkyDist =
          pinkyTipPos && pinkyMetacarpalPos
            ? pinkyTipPos.distanceTo(pinkyMetacarpalPos)
            : 0;

        const isPointing =
          indexDist > EXTENDED_FINGER_THRESHOLD &&
          (middleDist < CURLED_FINGER_THRESHOLD ||
            ringDist < CURLED_FINGER_THRESHOLD ||
            pinkyDist < CURLED_FINGER_THRESHOLD);

        // Only update attribute if pointing state has changed
        const currentPointingState =
          this.pointingStateByHand.get(handEl) || false;
        if (currentPointingState !== isPointing) {
          this.pointingStateByHand.set(handEl, isPointing);
          handEl.setAttribute("pointing", isPointing);
        }
      });
    };
  })(),

  update(oldData) {
    if (this.needsHandRecreation(oldData)) {
      this.remove();
      this.setupHands();
    }
  },

  needsHandRecreation(oldData) {
    return (
      (oldData.leftEnabled !== undefined &&
        oldData.leftEnabled !== this.data.leftEnabled) ||
      (oldData.rightEnabled !== undefined &&
        oldData.rightEnabled !== this.data.rightEnabled) ||
      (oldData.leftHandColor !== undefined &&
        oldData.leftHandColor !== this.data.leftHandColor) ||
      (oldData.rightHandColor !== undefined &&
        oldData.rightHandColor !== this.data.rightHandColor)
    );
  },

  remove() {
    this.handsEls.forEach((handEl) => handEl.remove());
    this.handsEls = [];
    if (this.pointingStateByHand) {
      this.pointingStateByHand.clear();
    }
  },
});
