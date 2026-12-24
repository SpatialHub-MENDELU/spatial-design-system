import AFRAME from "aframe";

const { THREE } = AFRAME;
const UP = new THREE.Vector3(0, 1, 0);

AFRAME.registerComponent("controller-movement", {
  schema: {
    speed: { type: "number", default: 2 },
    rotationSpeed: { type: "number", default: 60 },
    mainHand: { type: "string", default: "left", oneOf: ["left", "right"] },
    mode: { type: "string", default: "controller", oneOf: ["head", "controller"] },
    smoothing: { type: "number", default: 0.1, min: 0, max: 1 },
    deadzone: { type: "number", default: 0.2, min: 0, max: 1 },
    // Up and down by the thumbstick of the other hand, which also rotates
    fly: { type: "boolean", default: false },
    // Metres per second, 0 uses `speed`
    flySpeed: { type: "number", default: 0, min: 0 }
  },

  init() {
    this.cameraRigEl = null;
    this.cameraEl = null;
    // Thumbsticks, without the dead zone. In the tick they are turned to velocities, because the
    // direction can change also while a thumbstick is held.
    this.mainAxis = new THREE.Vector2();
    this.offAxis = new THREE.Vector2();
    this.currentVelocity = new THREE.Vector3();
    this.targetVelocity = new THREE.Vector3();
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.currentRotationVelocity = 0;
    this.targetRotationVelocity = 0;

    this.offHand = this.data.mainHand === "left" ? "right" : "left";

    this.mainController = null;
    this.offController = null;
    this.controllersReady = false;

    this.findCameraRig = this.findCameraRig.bind(this);
    this.setupControllerListeners = this.setupControllerListeners.bind(this);
    this.onMainAxisMove = this.onMainAxisMove.bind(this);
    this.onOffAxisMove = this.onOffAxisMove.bind(this);
    this.onControllersReady = this.onControllersReady.bind(this);
    this.onDisconnected = this.onDisconnected.bind(this);

    this.el.addEventListener('controllers-ready', this.onControllersReady);

    if (this.el.sceneEl.hasLoaded) {
      this.findCameraRig();
    } else {
      this.el.sceneEl.addEventListener('loaded', this.findCameraRig);
    }
  },

  findCameraRig() {
    this.cameraRigEl = this.el.sceneEl.querySelector("#rig") || 
                       this.el.sceneEl.querySelector("[camera-rig]") || 
                       this.el.sceneEl.querySelector("a-camera").parentNode;

    this.cameraEl = this.el.sceneEl.querySelector("a-camera") || 
                    this.el.sceneEl.camera.el;
  },
  
  onControllersReady(evt) {
    this.removeControllerListeners();
    this.mainController = evt.detail.mainController;
    this.offController = evt.detail.offController;
    this.controllersReady = true;
    
    this.setupControllerListeners();
  },
  
  setupControllerListeners() {
    if (this.mainController) {
      this.mainController.addEventListener('axismove', this.onMainAxisMove);
      this.mainController.addEventListener('controllerdisconnected', this.onDisconnected);
    } else {
      console.warn(`Main controller (${this.data.mainHand}) not available for movement.`);
    }

    if (this.offController) {
      this.offController.addEventListener('axismove', this.onOffAxisMove);
      this.offController.addEventListener('controllerdisconnected', this.onDisconnected);
    } else {
      console.warn(`Off controller (${this.offHand}) not available for rotation.`);
    }
  },

  removeControllerListeners() {
    this.mainController?.removeEventListener('axismove', this.onMainAxisMove);
    this.mainController?.removeEventListener('controllerdisconnected', this.onDisconnected);
    this.offController?.removeEventListener('axismove', this.onOffAxisMove);
    this.offController?.removeEventListener('controllerdisconnected', this.onDisconnected);
  },

  onMainAxisMove(evt) {
    this.readAxis(evt, this.mainAxis);
  },

  onOffAxisMove(evt) {
    this.readAxis(evt, this.offAxis);
  },

  // A thumbstick that is held when its controller disconnects would move the user forever
  onDisconnected(evt) {
    (evt.target === this.mainController ? this.mainAxis : this.offAxis).set(0, 0);
  },

  readAxis(evt, target) {
    const { axis } = evt.detail;
    target.set(axis[2] || axis[0] || 0, axis[3] || axis[1] || 0);
  },

  applyDeadzone(value) {
    return Math.abs(value) < this.data.deadzone ? 0 : value;
  },

  updateTargets() {
    const { speed, flySpeed, rotationSpeed, mode, fly } = this.data;
    this.targetVelocity.set(0, 0, 0);

    const x = this.applyDeadzone(this.mainAxis.x);
    const y = this.applyDeadzone(this.mainAxis.y);
    const directionEl = mode === "head" ? this.cameraEl : this.mainController;
    if ((x || y) && directionEl?.object3D) {
      // Objects look along -z, a thumbstick pushed forward is -1. Walking stays horizontal.
      directionEl.object3D.getWorldDirection(this.forward).negate().setY(0).normalize();
      this.right.crossVectors(this.forward, UP);
      this.targetVelocity.addScaledVector(this.forward, -y * speed).addScaledVector(this.right, x * speed);
    }

    let rotation = this.applyDeadzone(this.offAxis.x);
    if (fly) {
      // One thumbstick does two things, so only its stronger direction counts
      const isVertical = Math.abs(this.offAxis.y) > Math.abs(this.offAxis.x);
      if (isVertical) {
        rotation = 0;
        this.targetVelocity.y = -this.applyDeadzone(this.offAxis.y) * (flySpeed || speed);
      }
    }
    this.targetRotationVelocity = -rotation * rotationSpeed;
  },

  tick(time, delta) {
    if (!this.cameraRigEl) return;
    
    // Controllers are created again when their options change
    if (!this.controllersReady || !this.mainController.isConnected || !this.offController.isConnected) {
      const mainSelector = `#${this.data.mainHand}Hand`;
      const offSelector = `#${this.offHand}Hand`;
      
      const mainController = document.querySelector(mainSelector);
      const offController = document.querySelector(offSelector);
      
      if (mainController && offController) {
        this.el.emit('controllers-ready', {
          mainController: mainController,
          offController: offController
        });
      }
      
    }
    
    this.updateTargets();
    const isMoving = this.targetVelocity.lengthSq() > 0;
    const dt = delta / 1000;
    
    const smoothing = Math.max(0.001, Math.min(1, this.data.smoothing));
    
    const dampingFactor = isMoving
    ? smoothing 
    : Math.min(1, 1 - Math.pow(1 - smoothing, 0.5));
    
    this.currentVelocity.lerp(this.targetVelocity, dampingFactor);
    
    if (this.currentVelocity.lengthSq() > 0.00001) {
      const movement = this.currentVelocity.clone().multiplyScalar(dt);
      this.cameraRigEl.object3D.position.add(movement);
    }
    
    this.currentRotationVelocity = this.currentRotationVelocity * (1 - dampingFactor) + this.targetRotationVelocity * dampingFactor;
    
    if (Math.abs(this.currentRotationVelocity) > 0.01) {
      const rotationAmount = this.currentRotationVelocity * dt;
      this.cameraRigEl.object3D.rotation.y += THREE.MathUtils.degToRad(rotationAmount);
    }
  },

  remove() {
    this.removeControllerListeners();
    this.el.removeEventListener('controllers-ready', this.onControllersReady);

    if (this.el.sceneEl) {
      this.el.sceneEl.removeEventListener('loaded', this.findCameraRig);
    }
  }
});