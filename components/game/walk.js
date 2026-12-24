import {doesGLTFAnimationExist, isPositiveNumber, isTypingText, isValidGameKey, isValidValue} from "../../utils/gameUtils";

AFRAME.registerComponent("walk", {
    schema: {
        walkClipName: {type: "string", default: "Walk"}, // Name of the animation clip used when the character is walking.
        idleClipName: {type: "string", default: "Idle"}, // Name of the animation clip used when the character is idle.
        sprintClipName: {type: "string", default: "Gallop"}, // Name of the animation clip used when the character is sprinting.

        keyUp: {type: "string", default: "w"}, // Key used to move the character forward.
        keyDown: {type: "string", default: "s"}, // Key used to move the character backward.
        keyLeft: {type: "string", default: "a"}, // Key used to move the character left.
        keyRight: {type: "string", default: "d"}, // Key used to move the character right.

        speed: {type: "number", default: 3}, // Defines the player's base walking speed.
        rotationSpeed: {type: "number", default: 90}, // Defines the turning speed. NOTE: For stepTurnCardinal and stepTurnDiagonal, set a higher value (p.e. 600). For target walk as well (p.e. 450)

        sprint: {type: "boolean", default: false}, // If true, the player can sprint when holding the sprintKey, increasing their speed to sprintSpeed.
        keySprint: {type: "string", default: "shift"}, // Key used to sprint with the character.
        sprintSpeed: {type: "number", default: 6}, // Defines the sprinting speed when the sprint mode is active.

        turnType: {type: "string", default: "smoothTurn"}, // smoothTurn, stepTurnDiagonal, stepTurnCardinal. Defines the walking mode and how the player turns and moves.
        autoWalk: {type: "boolean", default: false}, // If true, the player will automatically start walking forward without input.
        targetWalk: {type: "boolean", default: false}, // If true, enables point-and-click movement: the character walks toward the location where the player clicks.

        startMovingDirection: {type: "string", default: "down"}, // down, up, left, right,
        forwardOffsetAngle: {type: "number", default: 0}, // The angular offset (in degrees) that defines how much the model’s logical forward direction differs from its visual or model-space forward axis.
    },

    init() {
        // GENERAL
        this.characterModel = this.el.children[0];
        this.animations = {
            walk: this.data.walkClipName,
            idle: this.data.idleClipName,
            sprint: this.data.sprintClipName
        };

        this.directionName = {
            forward: "forward",
            backward: "backward",
            left: "left",
            right: "right",
            target: 'target'
        }

        this.scene = this.el.sceneEl;

        this.keys = {
            up: this.data.keyUp.toLowerCase(),
            down: this.data.keyDown.toLowerCase(),
            left: this.data.keyLeft.toLowerCase(),
            right: this.data.keyRight.toLowerCase(),
            sprint: this.data.keySprint.toLowerCase(),
        };

        this.speed = this.data.speed;
        this.sprintEnabled = this.data.sprint;
        this.sprintSpeed = this.data.sprintSpeed
        this.isSprinting = false;

        this.crossFadeDuration = 0.2
        this.currentAnimation = null
        this.currentTimeScale = null

        this.forwardOffsetAngle = this.data.forwardOffsetAngle

        this.autoWalk = this.data.autoWalk;
        this.targetWalk = this.data.targetWalk

        this.smoothTurn = false;
        this.stepTurnDiagonal = false;
        this.stepTurnCardinal = false;

        // SMOOTH WALKING
        this.turnDirection = null;
        this.movingForward = false;
        this.movingBackward = false;
        this.rotationSpeed = this.data.rotationSpeed;
        const initialRotationY = this.el.getAttribute('rotation').y
        this.currentRotation = initialRotationY

        // STEP TURN DIAGONAL && STEP TURN HORIZONTAL
        this.rotationY = 0;
        this.movingDirection = this.data.startMovingDirection
        this.newDirection = this.data.startMovingDirection
        this.movingLeft = false;
        this.movingRight = false;
        this.targetRotation = initialRotationY;

        // TARGET WALK
        this.reachTarget = true;
        this.targetPosition = this.el.object3D.position
        this.rotationToTarget = null

        // Check inputs
        this.wrongInput = false;
        this.checkInputs()

        if (this.wrongInput) return;

        this.validateAnimations();

        if (this.el.body) {
            this.instantSyncRotation();
        } else {
            this.el.addEventListener('body-loaded', () => {
                setTimeout(() => this.instantSyncRotation(), 0);
            }, { once: true });
        }

        this.setAnimation(this.animations.idle);
        this.bindEvents();
        this.setTurnType()
    },

    update(oldData) {
        this.wrongInput = false
        this.checkInputs()
        if (this.wrongInput) return

        // animations
        let animationChanged = false;
        if (oldData.walkClipName !== this.data.walkClipName) {
            this.animations.walk = this.data.walkClipName;
            animationChanged = true;
        }
        if (oldData.idleClipName !== this.data.idleClipName) {
            this.animations.idle = this.data.idleClipName;
            animationChanged = true;
        }
        if (oldData.sprintClipName !== this.data.sprintClipName) {
            this.animations.sprint = this.data.sprintClipName;
            animationChanged = true;
        }

        if (animationChanged) {
            this.validateAnimations();
        }

        // keys
        if (oldData.keyUp !== this.data.keyUp.toLowerCase()) this.keys.up = this.data.keyUp.toLowerCase()
        if (oldData.keyDown !== this.data.keyDown.toLowerCase()) this.keys.down = this.data.keyDown.toLowerCase()
        if (oldData.keyLeft !== this.data.keyLeft.toLowerCase()) this.keys.left = this.data.keyLeft.toLowerCase()
        if (oldData.keyRight !== this.data.keyRight.toLowerCase()) this.keys.right = this.data.keyRight.toLowerCase()
        if (oldData.keySprint !== this.data.keySprint.toLowerCase()) this.keys.sprint = this.data.keySprint.toLowerCase()

        // movement
        if (oldData.speed !== this.data.speed) this.speed = this.data.speed
        if (oldData.rotationSpeed !== this.data.rotationSpeed) this.rotationSpeed = this.data.rotationSpeed
        if (oldData.sprint !== this.data.sprint) this.sprintEnabled = this.data.sprint
        if (oldData.sprintSpeed !== this.data.sprintSpeed) this.sprintSpeed = this.data.sprintSpeed
        if (oldData.turnType !== this.data.turnType) {
            this.setTurnType();
        }
        if (oldData.autoWalk !== this.data.autoWalk) this.autoWalk = this.data.autoWalk
        if (oldData.targetWalk !== this.data.targetWalk) {
            this.targetWalk = this.data.targetWalk
            this.setTurnType();
            this.reachTarget = true; // until the next click
        }

        // rotation offset
        if (oldData.forwardOffsetAngle !== this.data.forwardOffsetAngle) {
            this.forwardOffsetAngle = this.data.forwardOffsetAngle;
            if (this.el.body) {
                this.instantSyncRotation();
            }
        }
    },

    checkInputs() {
        if (!isPositiveNumber(this.data.speed, "speed")) this.wrongInput = true
        if (!isPositiveNumber(this.data.rotationSpeed, "rotationSpeed")) this.wrongInput = true
        if (this.sprintEnabled && !isPositiveNumber(this.data.sprintSpeed, "sprintSpeed")) this.wrongInput = true

        if (!isValidValue(this.data.turnType, "turnType", ['smoothTurn', 'stepTurnDiagonal', 'stepTurnCardinal'])) this.wrongInput = true

        if (!isValidGameKey(this.data.keyUp)) this.wrongInput = true
        if (!isValidGameKey(this.data.keyDown)) this.wrongInput = true
        if (!isValidGameKey(this.data.keyLeft)) this.wrongInput = true
        if (!isValidGameKey(this.data.keyRight)) this.wrongInput = true
        if (this.sprintEnabled && !isValidGameKey(this.data.keySprint)) this.wrongInput = true
    },

    setTurnType() {
        this.smoothTurn = false;
        this.stepTurnDiagonal = false;
        this.stepTurnCardinal = false
        if (this.targetWalk) return

        switch (this.data.turnType) {
            case 'smoothTurn':
                this.smoothTurn = true;
                break;
            case "stepTurnDiagonal":
                this.stepTurnDiagonal = true;
                break;
            case "stepTurnCardinal":
                this.stepTurnCardinal = true;
                break;
            default:
                this.smoothTurn = true;
                break;
        }
    },

    bindEvents() {
        this.onKeyDown = this.onKeyDown.bind(this);
        this.onKeyUp = this.onKeyUp.bind(this);
        this.onClick = this.onClick.bind(this);
        document.addEventListener("keydown", this.onKeyDown);
        document.addEventListener("keyup", this.onKeyUp);
        document.addEventListener("click", this.onClick);
    },

    remove() {
        document.removeEventListener("keydown", this.onKeyDown);
        document.removeEventListener("keyup", this.onKeyUp);
        document.removeEventListener("click", this.onClick);
    },

    setSprinting(isSprinting) {
        if (this.isSprinting === isSprinting) return;
        this.isSprinting = isSprinting;
        if (isSprinting) this.el.emit("walk-sprint-start", {speed: this.sprintSpeed});
        else this.el.emit("walk-sprint-stop");
    },

    onKeyDown(e) {
        if (isTypingText(e)) return;
        const key = e.key.toLowerCase();
        if (key === this.keys.left && !this.movingLeft) {
            this.turnDirection = 'left';
            this.movingLeft = true
            this.el.emit("walk-move-start", {direction: this.directionName.left, speed: this.speed,rotationSpeed: this.rotationSpeed});
        }
        if (key === this.keys.right && !this.movingRight) {
            this.movingRight = true
            this.turnDirection = 'right';
            this.el.emit("walk-move-start", {direction: this.directionName.right, speed: this.speed, rotationSpeed: this.rotationSpeed});
        }
        if (key === this.keys.up && !this.movingForward) {
            this.movingForward = true;
            this.el.emit("walk-move-start", {direction: this.directionName.forward, speed: this.speed});
        }
        if (key === this.keys.down && !this.movingBackward) {
            this.movingBackward = true;
            this.el.emit("walk-move-start", {direction: this.directionName.backward, speed: this.speed});
        }
        if (this.sprintEnabled && key === this.keys.sprint) {
            if (this.smoothTurn && this.movingForward) {
                this.setSprinting(true);
            }
            if (this.stepTurnDiagonal || this.stepTurnCardinal) {
                if (this.movingForward || this.movingBackward || this.movingLeft || this.movingRight) this.setSprinting(true);
            }
        }
    },

    onKeyUp(e) {
        const key = e.key.toLowerCase();
        if (key === this.keys.left && this.movingLeft) {
            this.movingLeft = false;
            if (this.turnDirection === 'left') this.turnDirection = null;
            this.el.emit("walk-move-stop", {direction: this.directionName.left});
        }
        if (key === this.keys.right && this.movingRight) {
            this.movingRight = false
            if (this.turnDirection === 'right') this.turnDirection = null;
            this.el.emit("walk-move-stop", {direction: this.directionName.right});
        }
        if (key === this.keys.up && this.movingForward) {
            this.movingForward = false;
            this.el.emit("walk-move-stop", {direction: this.directionName.forward});
        }
        if (key === this.keys.down && this.movingBackward) {
            this.movingBackward = false;
            this.el.emit("walk-move-stop", {direction: this.directionName.backward});
        }

        if (this.sprintEnabled) {
            if (key === this.keys.sprint) this.setSprinting(false);
            if (this.smoothTurn && !this.movingForward) this.setSprinting(false);
        }

    },

    onClick(e) {
        if (this.targetWalk && e.target === this.scene.canvas && this.setTargetPosition(e)) {
            this.el.emit("walk-move-start", {direction: this.directionName.target, speed: this.speed, targetPosition: this.targetPosition, rotationSpeed: this.rotationSpeed});
        }
    },

    setAnimation(name, reverse = false) {
        if (!this.characterModel) return;
        if (this.currentAnimation === name && this.currentTimeScale) return;

        this.currentAnimation = name;
        this.currentTimeScale = reverse ? -0.99 : 0.99;

        // The jump component plays its own animation and sets this one after the landing
        if (this.el.components.jump?.isAnimating) return;

        this.characterModel.setAttribute('animation-mixer', {
            clip: name,
            crossFadeDuration: this.crossFadeDuration,
            timeScale: this.currentTimeScale,
        });
    },
    instantSyncRotation() {
        if (!this.el.body) return;

        const angleRad = THREE.MathUtils.degToRad(this.currentRotation);
        const offsetRad = THREE.MathUtils.degToRad(this.data.forwardOffsetAngle);
        const finalRotationRad = angleRad + offsetRad;

        const quaternion = new Ammo.btQuaternion();
        quaternion.setRotation(new Ammo.btVector3(0, 1, 0), finalRotationRad);

        const transform = this.el.body.getWorldTransform();
        const origin = transform.getOrigin();

        const newTransform = new Ammo.btTransform();
        newTransform.setIdentity();
        newTransform.setOrigin(origin);
        newTransform.setRotation(quaternion);

        this.el.body.setWorldTransform(newTransform);

        this.el.body.activate();

        if (this.characterModel) {
            this.characterModel.setAttribute('rotation', {x: 0, y: 0, z: 0});
        }
    },

    tick(time, deltaTime) {
        if (!this.el.body) return;
        const deltaSec = deltaTime / 1000;

        if (this.smoothTurn) this.setSmoothTurnMoving(deltaSec)
        if (this.stepTurnDiagonal || this.stepTurnCardinal) {
            this.updateDirection();
            this.applyStepRotation(deltaSec);
            this.setSmoothStepTurn();
        }
        if (this.autoWalk) {
            this.move()
        }
        if (this.targetWalk) {
            this.checkReachedTarget()
            if (!this.reachTarget) {
                this.rotateToTarget(deltaSec)
                this.moveToTarget()
            }
            if (this.reachTarget) this.stopMovement()
        }

    },

    getModel() {
        return new Promise((resolve) => {
            const mesh = this.el.getObject3D('mesh');
            if (mesh) {
                resolve(mesh);
                return;
            }

            this.el.addEventListener('model-loaded', (e) => {
                resolve(e.detail.model);
            }, { once: true });
        });
    },

    async validateAnimations() {
        try {
            const model = await this.getModel();

            if (!model) return;
            doesGLTFAnimationExist(model, this.data.walkClipName, "[Walk Component]:")
            doesGLTFAnimationExist(model, this.data.idleClipName, "[Walk Component]:")
            if (this.sprintEnabled) doesGLTFAnimationExist(model, this.data.sprintClipName, "[Walk Component]:")

        } catch (err) {
            console.error("[Walk Component]: Error validating animations:", err);
        }
    },

    stopMovement() {
        const currentVelocity = this.el.body.getLinearVelocity();
        const zeroVelocity = new Ammo.btVector3(0, currentVelocity.y(), 0);
        this.el.body.setLinearVelocity(zeroVelocity);
        this.setAnimation(this.animations.idle);
    },

    move(forward = true) {
        const currentVelocity = this.el.body.getLinearVelocity();
        const speed = this.isSprinting ? this.sprintSpeed : this.speed;

        const angleRad = THREE.MathUtils.degToRad(this.currentRotation);
        const factor = forward ? 1 : -1;

        const x = Math.sin(angleRad) * speed * factor;
        const z = Math.cos(angleRad) * speed * factor;

        const velocity = new Ammo.btVector3(x, currentVelocity.y(), z);
        this.el.body.setLinearVelocity(velocity);
    },

    rotateCharacterSmoothly(angleRad) {
        const offsetRad = THREE.MathUtils.degToRad(this.data.forwardOffsetAngle);
        const finalRotationRad = angleRad + offsetRad;

        const quaternion = new Ammo.btQuaternion();
        quaternion.setRotation(new Ammo.btVector3(0, 1, 0), finalRotationRad);

        const transform = this.el.body.getWorldTransform();
        const origin = transform.getOrigin();

        const newTransform = new Ammo.btTransform();
        newTransform.setIdentity();
        newTransform.setOrigin(origin);
        newTransform.setRotation(quaternion);

        this.el.body.setWorldTransform(newTransform);
        this.el.body.activate();

        if (this.characterModel) {
            this.characterModel.object3D.rotation.set(0, 0, 0);
        }
    },

    // SPRINT
    startSprinting() {
        let sprint = false
        if (this.smoothTurn) if (this.movingForward) sprint = true;
        if (this.stepTurnDiagonal || this.stepTurnCardinal) sprint = true

        if (sprint) {
            this.speed = this.sprintSpeed;
            this.setAnimation(this.animations.sprint);
        }
    },

    stopSprinting() {
        this.speed = this.data.speed;
        if (this.smoothTurn) {
            if (this.movingBackward) this.setAnimation(this.animations.walk, true);
            else if (this.movingForward || this.turnDirection) {
                this.setAnimation(this.animations.walk);
            } else {
                this.setAnimation(this.animations.idle);
            }
        }
        if (this.stepTurnDiagonal || this.stepTurnCardinal) {
            this.setAnimation(
                this.movingLeft || this.movingRight || this.movingForward || this.movingBackward
                    ? this.animations.walk
                    : this.animations.idle
            );
        }
    },

    // STEP TURN DIAGONAL && STEP TURN HORIZONTAL
    setSmoothStepTurn() {
        if (this.autoWalk) this.setAnimation(this.animations.walk);
        if (this.movingLeft || this.movingRight || this.movingBackward || this.movingForward) {
            if (this.sprintEnabled) {
                this.isSprinting ? this.startSprinting() : this.stopSprinting();
            }
            this.move();
            this.setAnimation(this.animations.walk);
        }

        if (!this.movingLeft && !this.movingRight && !this.movingForward && !this.movingBackward) {
            this.stopMovement();
        }
    },

    updateDirection() {
        let newDir = null;
        if (this.stepTurnDiagonal) {
            if (this.movingForward && this.movingRight) newDir = 'upRight';
            else if (this.movingForward && this.movingLeft) newDir = 'upLeft';
            else if (this.movingBackward && this.movingRight) newDir = 'downRight';
            else if (this.movingBackward && this.movingLeft) newDir = 'downLeft';
            else if (this.movingForward) newDir = 'up';
            else if (this.movingBackward) newDir = 'down';
            else if (this.movingRight) newDir = 'right';
            else if (this.movingLeft) newDir = 'left';
        } else {
            if (this.movingForward) newDir = 'up';
            else if (this.movingBackward) newDir = 'down';
            else if (this.movingRight) newDir = 'right';
            else if (this.movingLeft) newDir = 'left';
        }

        if (newDir && newDir !== this.movingDirection) {
            this.newDirection = newDir;
            this.movingDirection = newDir;

            const angles = {
                'down': 0, 'downRight': 45, 'right': 90, 'upRight': 135,
                'up': 180, 'upLeft': 225, 'left': 270, 'downLeft': 315
            };

            this.targetRotation = angles[newDir];
        }
    },

    applyStepRotation(deltaSec) {
        if (this.currentRotation === this.targetRotation) return;

        let diff = (this.targetRotation - this.currentRotation + 540) % 360 - 180;

        const step = this.rotationSpeed * deltaSec;

        if (Math.abs(diff) <= step) {
            this.currentRotation = this.targetRotation;
        } else {
            this.currentRotation += Math.sign(diff) * step;
        }

        this.currentRotation = (this.currentRotation + 360) % 360;

        const angleRad = THREE.MathUtils.degToRad(this.currentRotation);
        this.rotateCharacterSmoothly(angleRad);

    },

    // SMOOTH TURN
    setSmoothTurnMoving(deltaSec) {
        if (this.autoWalk) this.setAnimation(this.animations.walk)

        if (this.sprintEnabled) {
            if (this.turnDirection) {
                if (this.isSprinting && this.movingForward) this.setAnimation(this.animations.sprint)
                if (!this.movingForward) this.setAnimation(this.animations.walk)
            }
            this.isSprinting ? this.startSprinting() : this.stopSprinting();
        }

        if (this.movingForward || this.movingBackward) {
            this.move(this.movingForward)
            if (this.movingForward) this.setAnimation(this.animations.walk);
            if (this.movingBackward) this.setAnimation(this.animations.walk, true);
        }

        if (this.turnDirection) {
            this.turnSmoothly(deltaSec);
            this.setAnimation(this.animations.walk);
        }

        if (!this.movingForward && !this.movingBackward) {
            this.stopMovement();
        }


    },

    turnSmoothly(deltaSec) {
        const dir = this.turnDirection === 'right' ? -1 : 1;
        this.currentRotation = (this.currentRotation + dir * this.rotationSpeed * deltaSec + 360) % 360;

        const angleRad = THREE.MathUtils.degToRad(this.currentRotation);
        this.rotateCharacterSmoothly(angleRad)
    },

    // TARGET WALK

    moveToTarget() {
        if (!this.reachTarget) {
            this.setAnimation(this.animations.walk);

            const currentPos = this.el.object3D.position;
            const direction = new AFRAME.THREE.Vector3(
                this.targetPosition.x - currentPos.x,
                0,
                this.targetPosition.z - currentPos.z
            ).normalize();

            const currentVelocity = this.el.body.getLinearVelocity();

            this.el.body.setLinearVelocity(new Ammo.btVector3(
                direction.x * this.speed,
                currentVelocity.y(),
                direction.z * this.speed
            ));
        }
    },

    checkReachedTarget() {
        const currentPos = this.el.object3D.position;
        const targetPos = this.targetPosition;

        const dx = currentPos.x - targetPos.x;
        const dz = currentPos.z - targetPos.z;

        const distanceXZ = Math.sqrt(dx * dx + dz * dz);

        if (distanceXZ < 0.5) {
            if (!this.reachTarget) {
                this.reachTarget = true;
                this.el.emit("walk-move-stop", {direction: this.directionName.target});
            }
        }
    },

    setTargetPosition(event) {
        const canvas = this.scene.canvas.getBoundingClientRect();
        const mouse = new AFRAME.THREE.Vector2()
        mouse.x = ((event.clientX - canvas.left) / canvas.width) * 2 - 1;
        mouse.y = -((event.clientY - canvas.top) / canvas.height) * 2 + 1;

        const raycaster = new AFRAME.THREE.Raycaster();
        raycaster.setFromCamera(mouse, this.scene.camera);
        // The first thing in that direction. The character itself does not matter.
        const intersection = raycaster
            .intersectObjects(this.scene.object3D.children)
            .find(({object}) => !this.el.contains(object.el));
        // There is no ground in the sky
        if (!intersection || intersection.object.el?.localName === "a-sky") return false;

        this.reachTarget = false
        this.targetPosition = intersection.point
        return true;
    },

    setRotationToTarget() {
        const currentPos = this.el.object3D.position;
        const targetPos = this.targetPosition;

        const dx = targetPos.x - currentPos.x;
        const dz = targetPos.z - currentPos.z;

        const targetAngleRad = Math.atan2(dx, dz);
        const targetAngleDeg = THREE.MathUtils.radToDeg(targetAngleRad);

        this.rotationToTarget = (targetAngleDeg + 360) % 360;
    },

    rotateToTarget(deltaSec) {
        this.setRotationToTarget()
        this.setAnimation(this.animations.walk)

        const current = this.currentRotation;
        const target = this.rotationToTarget;

        let diff = ((target - current + 540) % 360) - 180;

        const maxStep = this.rotationSpeed * deltaSec;

        if (Math.abs(diff) <= maxStep) {
            this.currentRotation = target;
        } else {
            this.currentRotation = (current + Math.sign(diff) * maxStep + 360) % 360;
        }

        const angleRad = THREE.MathUtils.degToRad(this.currentRotation);

        this.rotateCharacterSmoothly(angleRad);
    }

})