import Ammo from "./vendor/ammo.js";

// aframe-physics-system takes ammo.js from this global variable when it is imported. Another build
// can be loaded before.
if (typeof window !== "undefined") window.Ammo = window.Ammo ?? Ammo;
