import AFRAME from "./aframe-stub.mjs";

globalThis.AFRAME = AFRAME;
globalThis.THREE = AFRAME.THREE;
globalThis.window ??= globalThis;
