import AFRAME from "aframe";
import "aframe-troika-text";
import "./position.js";
import { VARIANT_DARK_COLOR, VARIANT_LIGHT_COLOR } from "../utils/colors.js";
import { createRoundedRectShape } from "../utils/utils.js";

const { THREE } = AFRAME;

const LETTERS = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["CPS", "a", "s", "d", "f", "g", "h", "j", "k", "l"],
  ["^", "z", "x", "c", "v", "b", "n", "m", "DEL"],
  ["123", "SPACE", "<", ">"],
];
const SYMBOLS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["-", "/", ":", ";", "(", ")", "$", "&", "@", '"'],
  [".", ",", "?", "!", "'", "#", "+", "%", "DEL"],
  ["ABC", "SPACE", "<", ">"],
];

const KEY_SIZE = 0.2;
const KEY_DISTANCE = 0.225;
const SPACE_KEYS = 7; // Width of the space bar in keys
const WIDTH = 10 * KEY_DISTANCE;
const HEIGHT = 4 * KEY_DISTANCE;

// Placement in front of the user
const DISTANCE = 0.3; // Within reach of a finger
// Controllers are held in front of the body. They would be behind a closer keyboard and could not point at it.
const CONTROLLER_DISTANCE = 0.6;
const VIEW_ANGLE = THREE.MathUtils.degToRad(45); // How wide the user sees the keyboard
const HEADSET_PITCH = THREE.MathUtils.degToRad(30); // Below the horizon, as if held in hands
const MAX_SCREEN_WIDTH = 0.95;
const MAX_SCREEN_HEIGHT = 0.45;
const SCREEN_MARGIN = 0.03;
// In a headset, the keyboard waits until the user really turns or moves away
const FOLLOW_ANGLE = THREE.MathUtils.degToRad(35);
const FOLLOW_DISTANCE = 0.2;
const FOLLOW_SPEED = 5;

const position = new THREE.Vector3();
const direction = new THREE.Vector3();
const scale = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, "YXZ");
const matrix = new THREE.Matrix4();
const parentInverse = new THREE.Matrix4();

// Keyboard of a textbox, opened while the textbox is activated
AFRAME.registerComponent("virtualKeyboard", {
  dependencies: ["textbox"],

  schema: {
    // user = in front of the user, textbox = below the textbox
    placement: { type: "string", default: "user", oneOf: ["user", "textbox"] },
    // From the user in metres, only for the placement `user`. 0 = by the device.
    distance: { type: "number", default: 0, min: 0 },
    // From the textbox, only for the placement `textbox`
    position: { type: "vec3", default: { x: 0, y: -0.8, z: 0 } },
    isCaps: { type: "boolean", default: false },
    isShift: { type: "boolean", default: false },
  },

  init() {
    this.keyboard = null;
    this.isSymbols = false;
    this.userPosition = new THREE.Vector3();
    this.yaw = 0;
    this.isPlaced = false;
    this.isFollowing = false;

    this.onActivated = this.onActivated.bind(this);
    this.el.addEventListener("is-textbox-activated", this.onActivated);
    if (this.el.components.textbox?.isActive) this.open();
  },

  update(oldData) {
    if (!this.keyboard) return;
    if (this.data.placement !== oldData.placement) {
      this.open();
    } else if (this.data.isCaps !== oldData.isCaps || this.data.isShift !== oldData.isShift) {
      this.updateLetters();
    }
  },

  remove() {
    this.el.removeEventListener("is-textbox-activated", this.onActivated);
    this.close();
  },

  onActivated(event) {
    if (event.target !== this.el) return;
    if (event.detail.isActivated && !this.el.components.textbox.usesSystemKeyboard()) {
      this.isSymbols = false;
      this.open();
    } else this.close();
  },

  close() {
    this.keyboard?.remove();
    this.keyboard = null;
  },

  /* ---------- keys ---------- */

  open() {
    this.close();
    this.isPlaced = false;

    this.keyboard = document.createElement("a-entity");
    // A click between the keys must not get to the textbox, which would close the keyboard
    this.keyboard.classList.add("sds-keyboard", "clickable");
    this.panel = document.createElement("a-entity");
    this.keyboard.appendChild(this.panel);

    if (this.data.placement === "textbox") {
      this.keyboard.setAttribute("billboard", "");
      this.keyboard.setAttribute("auto-scale", "");
      this.panel.object3D.position.copy(this.data.position);
    } else {
      this.keyboard.object3D.visible = false; // Until it is placed
    }

    // Invisible, for the clicks between the keys
    const background = document.createElement("a-entity");
    background.classList.add("clickable");
    background.setObject3D("mesh", new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, HEIGHT),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    ));
    background.object3D.position.z = -0.01;
    this.panel.appendChild(background);

    this.createKeys();
    this.el.appendChild(this.keyboard);
    this.updatePlacement(0);
  },

  createKeys() {
    this.panel.querySelectorAll(".sds-key").forEach((key) => key.remove());
    (this.isSymbols ? SYMBOLS : LETTERS).forEach((row, rowIndex) => {
      const getWidth = (key) => (key === "SPACE" ? SPACE_KEYS : 1) * KEY_DISTANCE;
      const y = HEIGHT / 2 - (rowIndex + 0.5) * KEY_DISTANCE;
      let x = -row.reduce((sum, key) => sum + getWidth(key), 0) / 2;
      row.forEach((key) => {
        this.panel.appendChild(this.createKey(key, x + getWidth(key) / 2, y, getWidth(key) - KEY_DISTANCE + KEY_SIZE));
        x += getWidth(key);
      });
    });
    this.updateLetters();
  },

  createKey(key, x, y, width) {
    const isDark = this.isDark();
    const keyEl = document.createElement("a-entity");
    keyEl.classList.add("sds-key", "clickable");
    keyEl.dataset.key = key;
    keyEl.object3D.position.set(x, y, 0);

    const geometry = new THREE.ShapeGeometry(createRoundedRectShape(width, KEY_SIZE, 0.04));
    keyEl.setObject3D("mesh", new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
    const shadow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: isDark ? VARIANT_DARK_COLOR : VARIANT_LIGHT_COLOR, opacity: 0.5, transparent: true,
    }));
    shadow.position.set(KEY_SIZE / 14, -KEY_SIZE / 14, -0.005);
    keyEl.setObject3D("shadow", shadow);

    if (key !== "SPACE") {
      const textEl = document.createElement("a-troika-text");
      textEl.setAttribute("troika-text", { value: key, color: isDark ? "white" : "black", fontSize: key.length > 1 ? 0.075 : 0.1 });
      textEl.object3D.position.z = 0.003;
      keyEl.appendChild(textEl);
    }
    keyEl.addEventListener("click", () => this.pressKey(key));
    return keyEl;
  },

  isDark() {
    return this.el.components.textbox?.data.variant === "dark";
  },

  isUpperCase() {
    return this.data.isCaps !== this.data.isShift;
  },

  // Shows the letters as they will be written, and which modifiers are on
  updateLetters() {
    const isDark = this.isDark();
    const color = isDark ? VARIANT_DARK_COLOR : "white";
    const activeColor = isDark ? "#8A8A8A" : "#C4C4C4";
    this.panel.querySelectorAll(".sds-key").forEach((keyEl) => {
      const { key } = keyEl.dataset;
      const isOn = (key === "CPS" && this.data.isCaps) || (key === "^" && this.data.isShift);
      keyEl.getObject3D("mesh").material.color.set(isOn ? activeColor : color);
      if (key.length === 1) {
        keyEl.querySelector("a-troika-text").setAttribute("troika-text", "value", this.isUpperCase() ? key.toUpperCase() : key);
      }
    });
  },

  pressKey(key) {
    const { textbox } = this.el.components;
    this.el.emit("key-pressed", { value: key });
    switch (key) {
      case "<":
        textbox.moveCursor(-1);
        break;
      case ">":
        textbox.moveCursor(1);
        break;
      case "DEL":
        textbox.deleteCharacter();
        break;
      case "CPS":
        this.el.setAttribute("virtualKeyboard", "isCaps", !this.data.isCaps);
        break;
      case "^":
        this.el.setAttribute("virtualKeyboard", "isShift", !this.data.isShift);
        break;
      case "123":
      case "ABC":
        this.isSymbols = key === "123";
        this.createKeys();
        break;
      default:
        textbox.insertText(key === "SPACE" ? " " : this.isUpperCase() ? key.toUpperCase() : key);
        if (this.data.isShift) this.el.setAttribute("virtualKeyboard", "isShift", false);
    }
  },

  /* ---------- placement in front of the user ---------- */

  tick(time, delta) {
    this.updatePlacement(Math.min(delta, 100) / 1000);
  },

  updatePlacement(seconds) {
    const camera = this.el.sceneEl.camera;
    if (!this.keyboard || this.data.placement !== "user" || !camera) return;

    camera.updateWorldMatrix(true, false);
    if (this.isHeadset()) this.placeForHeadset(camera, seconds);
    else this.placeForScreen(camera);

    // The keyboard is in the textbox, which has its own position, rotation and scale
    const { object3D } = this.keyboard;
    this.el.object3D.updateWorldMatrix(true, false);
    parentInverse.copy(this.el.object3D.matrixWorld).invert();
    matrix.compose(position, quaternion, scale).premultiply(parentInverse).decompose(object3D.position, object3D.quaternion, object3D.scale);
    object3D.visible = true;
    this.isPlaced = true;
  },

  isHeadset() {
    const session = this.el.sceneEl.xrSession;
    return !!session && session.interactionMode !== "screen-space";
  },

  getDistance() {
    if (this.data.distance > 0) return this.data.distance;
    const sources = this.isHeadset() ? [...this.el.sceneEl.xrSession.inputSources] : [];
    const hasControllers = sources.some(({ hand, gripSpace }) => !hand && gripSpace);
    return hasControllers ? CONTROLLER_DISTANCE : DISTANCE;
  },

  getWidthInView() {
    return 2 * this.getDistance() * Math.tan(VIEW_ANGLE / 2);
  },

  // On a phone or a computer, the keyboard is at the bottom of the screen without any delay
  placeForScreen(camera) {
    const distance = this.getDistance();
    const { elements } = camera.projectionMatrix;
    const screenWidth = (2 * distance) / elements[0];
    const screenHeight = (2 * distance) / elements[5];
    const size = Math.min(
      this.getWidthInView() / WIDTH,
      (screenWidth * MAX_SCREEN_WIDTH) / WIDTH,
      (screenHeight * MAX_SCREEN_HEIGHT) / HEIGHT
    );
    camera.matrixWorld.decompose(position, quaternion, scale);
    const y = -screenHeight * (0.5 - SCREEN_MARGIN) + (HEIGHT * size) / 2;
    position.add(direction.set(0, y, -distance).applyQuaternion(quaternion));
    scale.setScalar(size);
  },

  // In a headset, the keyboard stays still, so that keys can be hit while the head slightly moves
  placeForHeadset(camera, seconds) {
    camera.matrixWorld.decompose(position, quaternion, scale);
    const yaw = euler.setFromQuaternion(quaternion).y;
    const angle = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));

    if (!this.isPlaced) {
      this.yaw = yaw;
      this.userPosition.copy(position);
      this.isFollowing = false;
    } else {
      const moved = position.distanceTo(this.userPosition);
      if (Math.abs(angle) > FOLLOW_ANGLE || moved > FOLLOW_DISTANCE) this.isFollowing = true;
      if (this.isFollowing) {
        const part = 1 - Math.exp(-FOLLOW_SPEED * seconds);
        this.yaw += angle * part;
        this.userPosition.lerp(position, part);
        if (Math.abs(angle) < 0.02 && moved < 0.01) this.isFollowing = false;
      }
    }

    quaternion.setFromEuler(euler.set(-HEADSET_PITCH, this.yaw, 0));
    position.copy(this.userPosition).add(direction.set(0, 0, -this.getDistance()).applyQuaternion(quaternion));
    scale.setScalar(this.getWidthInView() / WIDTH);
  },
});
