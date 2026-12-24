import {isPositiveNumber, isTypingText, isValidGameKey, isValidValue} from "../../utils/gameUtils";
import {MOVE_COMPONENTS} from "./gameConstants";

AFRAME.registerComponent("game-view", {
    schema: {
        target: {type: "selector"},
        height: {type: "number", default: 5},
        distance: {type: "number", default: 5},
        tilt: {type: "number", default: -20},
        type: {type: "string", default: "thirdPersonFixed"}, // "quarterTurn", "thirdPersonFixed", "thirdPersonFollow", "fixed"
        cameraOffsetAngle: {type: "string", default: "auto"},

        zoom: {type: "boolean", default: false},
        zoomSpeed: {type: "number", default: 0.3},
        minDistance: {type: "number", default: 2},
        maxDistance: {type: "number", default: 15},
        minHeight: {type: "number", default: 2},
        maxHeight: {type: "number", default: 15},
        // Optional tilt interpolation across the zoom range. Defaults to NaN
        // (disabled) so scenes that only set a fixed `tilt` keep their behavior.
        // When both are set, tilt is interpolated like height: minTilt applies
        // when zoomed in (minDistance), maxTilt when zoomed out (maxDistance).
        minTilt: {type: "number", default: NaN},
        maxTilt: {type: "number", default: NaN},

        // only for quarter-turn
        rotationSpeed: {type: "number", default: 5},
        keyTurnLeft: {type: "string", default: "q"},
        keyTurnRight: {type: "string", default: "e"},

        // fixed
        position: {type: "vec3", default: {x: 0, y: 10, z: 0}},
        rotation: {type: "vec3", default: {x: -20, y: 0, z: 0}},
    },

    init() {
        this.targetNeededTypes = ['thirdPersonFollow', 'thirdPersonFixed', 'quarterTurn'];
        this.isTargetNeeded = this.targetNeededTypes.includes(this.data.type);

        this.zoom = this.data.zoom;
        this.minDistance = this.data.minDistance;
        this.maxDistance = this.data.maxDistance;
        this.minHeight = this.data.minHeight;
        this.maxHeight = this.data.maxHeight;
        this.minTilt = this.data.minTilt;
        this.maxTilt = this.data.maxTilt;
        this.cameraOffsetAngle = this.data.cameraOffsetAngle;

        // types of cameras
        this.thirdPersonFixed = false;
        this.thirdPersonFollow = false;
        this.quarterTurn = false;
        this.fixed = false;
        this.target = false;

        this.wrongInput = false;
        this.checkInputs();
        if (this.wrongInput) return;

        this.type = this.data.type;
        this.setType();

        this.cameraPosition = new THREE.Vector3(this.data.position.x, this.data.position.y, this.data.position.z);
        this.cameraRotation = new THREE.Euler(
            THREE.MathUtils.degToRad(this.data.rotation.x),
            THREE.MathUtils.degToRad(this.data.rotation.y),
            THREE.MathUtils.degToRad(this.data.rotation.z)
        );

        if (this.isTargetNeeded) this.target = this.data.target?.object3D;

        this.previousTargetPosition = new THREE.Vector3();

        // quarter turn
        this.rotationSpeed = this.data.rotationSpeed;
        const initialQuarterAngle = this.getInitialQuarterAngle();
        this.angle = initialQuarterAngle;
        this.targetAngle = initialQuarterAngle;
        this.keyTurnLeft = this.data.keyTurnLeft.toLowerCase();
        this.keyTurnRight = this.data.keyTurnRight.toLowerCase();

        this.bindKeyEvents();

        if (this.zoom && this.isTargetNeeded) {
            this.enforceZoomConstraints();
        }
        this.updateOffsetPosition();
    },

    ///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
    // GENERAL METHODS

    tick() {
        if (this.isTargetNeeded && !this.target) return;

        if (this.thirdPersonFollow) this.trackTargetRotation();
        if (this.quarterTurn) this.animateRotationStep();
        if (this.thirdPersonFixed) this.followTargetIfMoved();
    },

    bindKeyEvents() {
        this.onKeyDown = (e) => {
            if (this.quarterTurn && !isTypingText(e)) this.handleQuarterTurnInput(e);
        };
        this.onWheel = (e) => {
            if (!this.zoom || !this.isTargetNeeded || !this.isOverScene(e)) return;
            e.preventDefault(); // do not scroll the page at the same time
            this.handleZoom(e);
        };
        document.addEventListener("keydown", this.onKeyDown);
        document.addEventListener("wheel", this.onWheel, { passive: false });
    },

    remove() {
        document.removeEventListener("keydown", this.onKeyDown);
        document.removeEventListener("wheel", this.onWheel);
    },

    // By the position, because the scene can be covered by the user interface of the game
    isOverScene({ clientX, clientY }) {
        const { left, right, top, bottom } = this.el.sceneEl.canvas.getBoundingClientRect();
        return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
    },

    handleQuarterTurnInput(e) {
        const key = e.key.toLowerCase();
        if (key !== this.keyTurnLeft && key !== this.keyTurnRight) return;

        if (key === this.keyTurnLeft) this.targetAngle -= 90;
        if (key === this.keyTurnRight) this.targetAngle += 90;
        this.targetAngle = (this.targetAngle + 360) % 360;
        this.updateOffsetPosition();

        // Notify listeners that the view orientation changed
        this.el.emit("view-rotated", { angle: this.targetAngle });
    },

    handleZoom(e) {
        const delta = Math.sign(e.deltaY) * this.data.zoomSpeed;
        this.handleTargetZoom(delta);
    },

    handleTargetZoom(delta) {
        let newDistance = this.data.distance + delta;

        newDistance = Math.min(Math.max(newDistance, this.data.minDistance), this.data.maxDistance);
        if (newDistance === this.data.distance) return;
        this.data.distance = newDistance;

        const rangeDistance = this.data.maxDistance - this.data.minDistance;

        const tiltInterpolated = !isNaN(this.data.minTilt) && !isNaN(this.data.maxTilt);

        if (rangeDistance !== 0) {
            const progress = (newDistance - this.data.minDistance) / rangeDistance;
            const rangeHeight = this.data.maxHeight - this.data.minHeight;
            this.data.height = this.data.minHeight + (progress * rangeHeight);

            if (tiltInterpolated) {
                const rangeTilt = this.data.maxTilt - this.data.minTilt;
                this.data.tilt = this.data.minTilt + (progress * rangeTilt);
            }
        } else {
            this.data.height = this.data.minHeight;
            if (tiltInterpolated) this.data.tilt = this.data.minTilt;
        }

        if (tiltInterpolated) this.tilt = this.data.tilt;

        if (!this.thirdPersonFollow) {
            this.updateOffsetPosition();
        }

        // Notify listeners that the camera zoom (distance/height/tilt) changed
        this.el.emit("zoom-changed", { distance: this.data.distance, height: this.data.height, tilt: this.data.tilt });
    },

    enforceZoomConstraints() {
        this.handleTargetZoom(0);
    },

    ///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
    // CHECK INPUTS & UPDATE

    checkInputs() {
        if (!isPositiveNumber(this.data.height, 'height')) this.wrongInput = true;
        if (!isPositiveNumber(this.data.rotationSpeed, 'rotationSpeed')) this.wrongInput = true;
        if (!isValidValue(this.data.type, "type", ['thirdPersonFollow', 'thirdPersonFixed', 'quarterTurn', 'fixed'])) this.wrongInput = true;
        if (!isValidGameKey(this.data.keyTurnLeft)) this.wrongInput = true;
        if (!isValidGameKey(this.data.keyTurnRight)) this.wrongInput = true;
        if (this.isTargetNeeded && !this.data.target?.object3D) {
            console.error("Target is missing or invalid.");
            this.wrongInput = true;
        }
    },

    update(oldData) {
        this.wrongInput = false;
        this.checkInputs();
        if (this.wrongInput) return;

        if (oldData.type !== this.data.type) {
            this.setType();
            this.type = this.data.type;
            this.isTargetNeeded = this.targetNeededTypes.includes(this.data.type);

            if (this.quarterTurn) {
                const updatedAngle = this.getInitialQuarterAngle();
                this.angle = updatedAngle;
                this.targetAngle = updatedAngle;
            }

            this.updateOffsetPosition();
        }

        if (oldData.target !== this.data.target) {
            if (this.isTargetNeeded) {
                const newTarget = this.data.target ? this.data.target.object3D : undefined;
                if (!newTarget) {
                    this.target = this.data.target
                }
            }
        }
        if (oldData.height !== this.data.height) this.height = this.data.height;
        if (oldData.distance !== this.data.distance) this.distance = this.data.distance;
        if (oldData.tilt !== this.data.tilt) this.tilt = this.data.tilt;
        if (oldData.rotationSpeed !== this.data.rotationSpeed) this.rotationSpeed = this.data.rotationSpeed;
        if (oldData.keyTurnLeft !== this.data.keyTurnLeft) this.keyTurnLeft = this.data.keyTurnLeft.toLowerCase();
        if (oldData.keyTurnRight !== this.data.keyTurnRight) this.keyTurnRight = this.data.keyTurnRight.toLowerCase();
        if (oldData.zoom !== this.data.zoom) this.zoom = this.data.zoom;
        if (oldData.cameraOffsetAngle !== this.data.cameraOffsetAngle) {
            this.cameraOffsetAngle = this.data.cameraOffsetAngle;
            if (this.quarterTurn && this.data.cameraOffsetAngle !== "auto") {
                const updatedAngle = parseFloat(this.data.cameraOffsetAngle) || 0;
                this.angle = updatedAngle;
                this.targetAngle = updatedAngle;
            }
        }

        if (oldData.position !== this.data.position) {
            this.cameraPosition.set(this.data.position.x, this.data.position.y, this.data.position.z);
            if (this.fixed) {
                this.updateOffsetPosition();
            } else {
                this.setCameraPositionAndRotation();
            }
        }

        if (oldData.rotation !== this.data.rotation) {
            this.cameraRotation.set(
                THREE.MathUtils.degToRad(this.data.rotation.x),
                THREE.MathUtils.degToRad(this.data.rotation.y),
                THREE.MathUtils.degToRad(this.data.rotation.z)
            );
            if (this.fixed) {
                this.updateOffsetPosition();
            } else {
                this.setCameraPositionAndRotation();
            }
        }

        if (this.isTargetNeeded && (
            oldData.minDistance !== this.data.minDistance ||
            oldData.maxDistance !== this.data.maxDistance ||
            oldData.minHeight !== this.data.minHeight ||
            oldData.maxHeight !== this.data.maxHeight ||
            oldData.minTilt !== this.data.minTilt ||
            oldData.maxTilt !== this.data.maxTilt
        )) {
            if (oldData.minDistance !== this.data.minDistance) this.minDistance = this.data.minDistance;
            if (oldData.maxDistance !== this.data.maxDistance) this.maxDistance = this.data.maxDistance;
            if (oldData.minHeight !== this.data.minHeight) this.minHeight = this.data.minHeight;
            if (oldData.maxHeight !== this.data.maxHeight) this.maxHeight = this.data.maxHeight;
            if (oldData.minTilt !== this.data.minTilt) this.minTilt = this.data.minTilt;
            if (oldData.maxTilt !== this.data.maxTilt) this.maxTilt = this.data.maxTilt;

            this.enforceZoomConstraints();
            this.updateOffsetPosition();
        }
    },

    ///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
    // SET METHODS

    setType() {
        this.thirdPersonFixed = false;
        this.quarterTurn = false;
        this.thirdPersonFollow = false;
        this.fixed = false;

        switch (this.data.type) {
            case 'thirdPersonFixed':
                this.thirdPersonFixed = true;
                break;
            case 'quarterTurn':
                this.quarterTurn = true;
                break;
            case 'thirdPersonFollow':
                this.thirdPersonFollow = true;
                break;
            case 'fixed':
                this.fixed = true;
                break;
            default:
                this.thirdPersonFixed = true;
                break;
        }
    },

    applyTransform(x, y, z, rotX, rotY, rotZ) {
        this.el.object3D.position.set(x, y, z);
        this.el.object3D.rotation.set(rotX, rotY, rotZ);
    },

    setCameraPositionAndRotation() {
        this.applyTransform(
            this.cameraPosition.x,
            this.cameraPosition.y,
            this.cameraPosition.z,
            this.cameraRotation.x,
            this.cameraRotation.y,
            this.cameraRotation.z
        );
    },

    ///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
    // CAMERA TYPES METHODS

    updateOffsetPosition() {
        if (this.thirdPersonFollow) return;

        if (this.fixed) {
            this.updateCameraFixed();
            return;
        }

        if (this.target) {
            const {x, y, z} = this.target.position;
            const {height, distance, tilt} = this.data;

            if (this.thirdPersonFixed) this.updateCameraThirdPersonFixed(x, y, z, height, distance, tilt);
            if (this.quarterTurn) this.updateCameraQuarterTurn(x, y, z, height, distance, tilt);
        }
    },

    followTargetIfMoved() {
        const currentPosition = this.target.position;
        if (!this.previousTargetPosition.equals(currentPosition)) {
            this.updateOffsetPosition();
            this.previousTargetPosition.copy(currentPosition);
        }
    },

    getAutoOffsetAngle() {
        if (this.data.cameraOffsetAngle !== "auto") {
            return parseFloat(this.data.cameraOffsetAngle) || 0;
        }

        if (this.data.target) {
            const targetEl = this.data.target;
            const movementComps = Object.values(MOVE_COMPONENTS);

            for (const compName of movementComps) {
                if (targetEl.components[compName] && targetEl.components[compName].data.forwardOffsetAngle !== undefined) {
                    return targetEl.components[compName].data.forwardOffsetAngle;
                }
            }
        }

        return 0;
    },

    getInitialQuarterAngle() {
        if (this.data.cameraOffsetAngle !== "auto") {
            return parseFloat(this.data.cameraOffsetAngle) || 0;
        }
        if (this.target) {
            const offsetDeg = this.getAutoOffsetAngle();
            const targetRotationY = THREE.MathUtils.radToDeg(this.target.rotation.y);
            return targetRotationY - offsetDeg;
        }
        return 0;
    },

    // fixed
    updateCameraFixed() {
        const pivot = this.cameraPosition;
        const {height, distance} = this.data;

        const rotY = this.cameraRotation.y;
        const rotX = this.cameraRotation.x;

        const offsetX = Math.sin(rotY) * distance;
        const offsetZ = Math.cos(rotY) * distance;

        this.applyTransform(
            pivot.x + offsetX,
            pivot.y + height,
            pivot.z + offsetZ,
            rotX,
            rotY,
            this.cameraRotation.z
        );
    },

    // third-person-fixed
    updateCameraThirdPersonFixed(x, y, z, height, distance, tilt) {
        const offsetRad = THREE.MathUtils.degToRad(this.getAutoOffsetAngle());
        const rotationFlippedY = -offsetRad + Math.PI;

        const offsetX = Math.sin(rotationFlippedY) * distance;
        const offsetZ = Math.cos(rotationFlippedY) * distance;

        this.applyTransform(
            x + offsetX,
            y + height,
            z + offsetZ,
            THREE.MathUtils.degToRad(tilt),
            rotationFlippedY,
            0
        );
    },

    // third-person-follow
    trackTargetRotation() {
        const {x, y, z} = this.target.position;
        let targetRotationY = this.target.rotation.y;

        const offsetDeg = this.getAutoOffsetAngle();
        targetRotationY -= THREE.MathUtils.degToRad(offsetDeg);

        const rotationFlippedY = targetRotationY + Math.PI;

        const offsetX = Math.sin(rotationFlippedY) * this.data.distance;
        const offsetZ = Math.cos(rotationFlippedY) * this.data.distance;

        const tiltRad = THREE.MathUtils.degToRad(this.data.tilt);

        this.applyTransform(
            x + offsetX,
            y + this.data.height,
            z + offsetZ,
            tiltRad,
            rotationFlippedY,
            0
        );
    },

    // quarter turn
    animateRotationStep() {
        let diff = this.targetAngle - this.angle;

        diff = ((diff + 540) % 360) - 180;

        if (Math.abs(diff) > 0.1) {
            const step = Math.sign(diff) * Math.min(Math.abs(diff), this.rotationSpeed);
            this.angle = (this.angle + step + 360) % 360;
            this.updateOffsetPosition();
        }

        this.followTargetIfMoved();
    },

    updateCameraQuarterTurn(x, y, z, height, distance, tilt) {
        const radiansY = THREE.MathUtils.degToRad(this.angle);
        const radiansTilt = THREE.MathUtils.degToRad(tilt);

        const offsetX = Math.sin(radiansY) * distance;
        const offsetZ = Math.cos(radiansY) * distance;

        this.applyTransform(
            x + offsetX,
            y + height,
            z + offsetZ,
            radiansTilt,
            radiansY,
            0
        );
    }
});