import "../components/textbox.js";
import "../components/virtualKeyboard.js";
import { registerPrimitive } from "../utils/registerPrimitive.js";

registerPrimitive("textbox", {
  defaultComponents: {
    textbox: {},
    virtualKeyboard: {},
  },

  mappings: {
    primary: "textbox.primary",
    visible: "geometry.visible",
    position: "geometry.position",
    size: "textbox.size",
    width: "textbox.width",
    font: "textbox.font",
    bordercolor: "textbox.bordercolor",
    textcolor: "textbox.textcolor",
    label: "textbox.label",
    isactivated: "textbox.isactivated",
    variant: "textbox.variant",
    usesystemkeyboard: "textbox.usesystemkeyboard",
    keyboardplacement: "virtualKeyboard.placement",
    keyboarddistance: "virtualKeyboard.distance",
  },
});
