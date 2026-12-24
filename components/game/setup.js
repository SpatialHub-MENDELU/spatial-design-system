// Everything that the game components need, from npm: A-Frame, animations of models (from
// aframe-extras), the physics engine (ammo.js) and its A-Frame components. The order matters.
//
// npm install aframe @c-frame/aframe-physics-system
import "aframe";
import "aframe-extras/loaders/animation-mixer.js";
import "./ammoGlobal.js";
import "@c-frame/aframe-physics-system/dist/aframe-physics-system.min.js";
