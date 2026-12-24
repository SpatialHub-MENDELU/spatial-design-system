import AFRAME from "aframe";
import "aframe-troika-text";
import { VARIANT_DARK_COLOR, VARIANT_LIGHT_COLOR } from "../utils/colors.js";
import { createRoundedRectShape } from "../utils/utils.js";

const { THREE } = AFRAME;

const SIZE_COEFS = { small: 1, medium: 1.5, large: 2, "extra-large": 2.5 };
const WIDTH = 1;
const HEIGHT = 0.20625;
const RADIUS = 0.03;
const BORDER_WIDTH = 0.008;
// Relative to the height of the textbox, like 16px text in a 40px field on the web
const FONT_SIZE = 0.4;
const PADDING = 0.35;
const CURSOR_WIDTH = 0.02;
const LABEL_OPACITY = 0.6;
const BLINK_INTERVAL = 500; // ms

AFRAME.registerComponent("textbox", {
  schema: {
    // Border and cursor of the activated textbox, "" = by the variant
    primary: { type: "string", default: "" },
    bordercolor: { type: "string", default: "" }, // "" = primary
    textcolor: { type: "string", default: "" }, // "" = by the variant
    size: { type: "string", default: "medium" },
    width: { type: "number", default: 0 }, // 0 = by the size
    label: { type: "string", default: "" },
    font: { type: "string", default: "" }, // URL of a ttf, otf or woff file
    isactivated: { type: "boolean", default: false },
    variant: { type: "string", default: "" },
    usesystemkeyboard: { type: "boolean", default: false },
  },

  init() {
    this.value = "";
    this.cursor = 0; // Index of the character after the cursor
    this.scroll = 0; // How far the text is moved to the left
    this.isActive = false;
    this.blinkStart = 0;

    this.onClick = this.onClick.bind(this);
    this.onClickNothing = this.onClickNothing.bind(this);
    this.onInput = this.onInput.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);
    this.updateTextPosition = this.updateTextPosition.bind(this);

    this.createInput();
    this.createTextElements();

    this.el.classList.add("clickable", "textbox");
    this.el.addEventListener("click", this.onClick);
    // Click anything that is not a component
    this.el.sceneEl.addEventListener("click-nothing", this.onClickNothing);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  },

  update(oldData) {
    const isChanged = (...names) => names.some((name) => this.data[name] !== oldData[name]);

    if (isChanged("size", "width", "variant", "primary", "bordercolor")) this.createBackground();
    if (isChanged("size", "width", "variant", "primary", "bordercolor", "textcolor", "font", "label")) this.updateText();
    if (isChanged("isactivated")) this.setActive(this.data.isactivated);
  },

  tick(time) {
    this.time = time;
    if (!this.isActive) return;
    // The cursor stays visible while typing
    this.cursorEl.object3D.visible = Math.floor((time - this.blinkStart) / BLINK_INTERVAL) % 2 === 0;
  },

  remove() {
    if (this.isActive) this.setActive(false);
    this.el.removeEventListener("click", this.onClick);
    this.el.sceneEl.removeEventListener("click-nothing", this.onClickNothing);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.textEl.object3D.children[0]?.removeEventListener("synccomplete", this.updateTextPosition);
    this.textEl.remove();
    this.cursorEl.remove();
    this.inputElement.remove();
    ["mesh", "border", "shadow"].forEach((name) => this.el.removeObject3D(name));
  },

  /* ---------- appearance ---------- */

  isDark() {
    return this.data.variant === "dark";
  },

  getTextColor() {
    return this.data.textcolor || (this.isDark() ? "white" : "black");
  },

  createBackground() {
    const sizeCoef = SIZE_COEFS[this.data.size] ?? 1;
    this.width = this.data.width > 0 ? this.data.width : WIDTH * sizeCoef;
    this.height = HEIGHT * sizeCoef;

    const color = this.isDark() ? VARIANT_DARK_COLOR : VARIANT_LIGHT_COLOR;
    const defaultBorderColor = this.isDark() ? VARIANT_LIGHT_COLOR : VARIANT_DARK_COLOR;
    const borderColor = this.data.bordercolor || this.data.primary || defaultBorderColor;
    const radius = RADIUS * sizeCoef;

    this.setMesh("mesh", this.width, this.height, radius, color);

    const border = this.setMesh("border", this.width + 2 * BORDER_WIDTH, this.height + 2 * BORDER_WIDTH, radius, borderColor);
    border.position.z = -0.002;
    border.visible = this.isActive;

    const shadow = this.setMesh("shadow", this.width, this.height, radius, color, 0.5);
    const offset = (WIDTH * sizeCoef) / 55;
    shadow.position.set(offset, -offset, -0.005);
  },

  setMesh(name, width, height, radius, color, opacity = 1) {
    const old = this.el.getObject3D(name);
    if (old) {
      old.geometry.dispose();
      old.material.dispose();
    }
    const mesh = new THREE.Mesh(
      new THREE.ShapeGeometry(createRoundedRectShape(width, height, radius)),
      new THREE.MeshBasicMaterial({ color, opacity, transparent: opacity < 1 })
    );
    this.el.setObject3D(name, mesh);
    return mesh;
  },

  createTextElements() {
    this.textEl = document.createElement("a-troika-text");
    this.textEl.setAttribute("anchor", "left");
    this.textEl.setAttribute("white-space", "nowrap");
    this.textEl.addEventListener("object3dset", (event) => {
      // The positions of the characters are known only when the text is laid out
      if (event.target === this.textEl && event.detail.type === "mesh") {
        this.textEl.getObject3D("mesh").addEventListener("synccomplete", this.updateTextPosition);
      }
    });
    this.el.appendChild(this.textEl);

    this.cursorEl = document.createElement("a-entity");
    this.cursorEl.object3D.visible = false;
    this.cursorEl.setObject3D("mesh", new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial()));
    this.el.appendChild(this.cursorEl);
  },

  updateText() {
    const isLabel = this.value === "";
    const fontSize = this.height * FONT_SIZE;
    this.textEl.setAttribute("troika-text", {
      value: isLabel ? this.data.label : this.value,
      color: this.getTextColor(),
      fillOpacity: isLabel ? LABEL_OPACITY : 1,
      font: this.data.font,
      fontSize,
    });

    this.cursorEl.getObject3D("mesh").material.color.set(this.data.primary || this.getTextColor());
    this.updateTextPosition();
  },

  // Moves the cursor to its character, and the text so that the cursor stays inside the textbox
  updateTextPosition() {
    const padding = this.height * PADDING;
    const visibleWidth = this.width - 2 * padding;
    const fontSize = this.height * FONT_SIZE;
    const mesh = this.textEl.getObject3D("mesh");
    const carets = mesh?.textRenderInfo?.caretPositions;

    // Four numbers for each character, the first two are its start and end
    let cursorX = 0;
    let textWidth = 0;
    if (this.value !== "" && carets?.length) {
      const count = carets.length / 4;
      const getEnd = (index) => (index <= 0 ? 0 : carets[(Math.min(index, count) - 1) * 4 + 1]);
      cursorX = getEnd(this.cursor);
      textWidth = getEnd(count);
    }

    // No empty space on the right while there are hidden characters on the left
    this.scroll = Math.min(this.scroll, Math.max(0, textWidth - visibleWidth));
    if (cursorX < this.scroll) this.scroll = cursorX;
    if (cursorX > this.scroll + visibleWidth) this.scroll = cursorX - visibleWidth;

    const left = -this.width / 2 + padding;
    this.textEl.object3D.position.set(left - this.scroll, 0, 0.005);
    if (mesh) {
      // Letters can reach slightly over their width
      const margin = fontSize * 0.1;
      mesh.clipRect = [this.scroll - margin, -this.height / 2, this.scroll + visibleWidth + margin, this.height / 2];
    }

    this.cursorEl.object3D.position.set(left + cursorX - this.scroll, 0, 0.006);
    this.cursorEl.object3D.scale.set(this.height * CURSOR_WIDTH, fontSize * 1.25, 1);
  },

  /* ---------- text ---------- */

  setValue(value, cursor) {
    this.cursor = Math.max(0, Math.min(cursor, value.length));
    this.blinkStart = this.time ?? 0;
    if (value === this.value) {
      this.updateTextPosition();
      return;
    }
    this.value = value;
    if (this.inputElement.value !== value) this.inputElement.value = value;
    this.updateText();
    this.el.emit("text-changed", { value });
  },

  insertText(text) {
    const { value, cursor } = this;
    this.setValue(value.slice(0, cursor) + text + value.slice(cursor), cursor + text.length);
  },

  deleteCharacter() {
    const { value, cursor } = this;
    if (cursor > 0) this.setValue(value.slice(0, cursor - 1) + value.slice(cursor), cursor - 1);
  },

  moveCursor(characters) {
    this.setValue(this.value, this.cursor + characters);
  },

  /* ---------- system keyboard ---------- */

  // The system keyboard writes to a hidden input
  createInput() {
    const input = document.createElement("input");
    input.type = "text";
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    Object.assign(input.style, { position: "absolute", opacity: "0", pointerEvents: "none" });
    input.addEventListener("input", this.onInput);
    document.body.appendChild(input);
    this.inputElement = input;
  },

  onInput() {
    const { value, selectionStart } = this.inputElement;
    this.setValue(value, selectionStart ?? value.length);
  },

  usesSystemKeyboard() {
    return this.data.usesystemkeyboard && !!this.el.sceneEl.xrSession?.isSystemKeyboardSupported;
  },

  // When the page becomes visible again without the focus, the system keyboard was closed
  onVisibilityChange() {
    if (document.visibilityState !== "visible" || !this.isActive || !this.usesSystemKeyboard()) return;
    setTimeout(() => {
      if (document.activeElement !== this.inputElement && this.isActive) this.activate(false);
    }, 100);
  },

  /* ---------- activation ---------- */

  onClick(event) {
    // Not the clicks on the keys, which bubble here
    if (event.target === this.el) this.activate(!this.isActive);
  },

  onClickNothing() {
    if (this.isActive && this.el.object3D.visible) this.activate(false);
  },

  activate(isActivated) {
    this.el.setAttribute("textbox", "isactivated", isActivated);
  },

  setActive(isActive) {
    if (isActive === this.isActive) return;
    this.isActive = isActive;

    if (isActive) {
      document.querySelectorAll(".textbox").forEach((el) => {
        const textbox = el.components?.textbox;
        if (textbox && textbox !== this && textbox.isActive) textbox.activate(false);
      });
    }

    this.blinkStart = this.time ?? 0;
    this.cursorEl.object3D.visible = isActive;
    const border = this.el.getObject3D("border");
    if (border) border.visible = isActive;
    this.toggleCameraMovement(!isActive);

    if (this.usesSystemKeyboard() && isActive) this.inputElement.focus();
    else this.inputElement.blur();

    this.el.emit("is-textbox-activated", { isActivated: isActive, id: this.el.getAttribute("id") });
  },

  // Letters typed on a physical keyboard must not move the camera
  toggleCameraMovement(isEnabled) {
    if (!isEnabled) {
      const cameraEl = this.el.sceneEl.camera?.el;
      if (!cameraEl?.getAttribute("wasd-controls")?.enabled) return;
      this.stoppedCameraEl = cameraEl;
    }
    this.stoppedCameraEl?.setAttribute("wasd-controls", "enabled", isEnabled);
    if (isEnabled) this.stoppedCameraEl = null;
  },
});
