// Simulated input devices for the self-checking pages. The scene needs `controllers` and `hands`
// on `#rig` and has to be paused, so nothing but the simulated input is processed.
import AFRAME from "aframe";

const { THREE } = AFRAME;

/** Returns DEVICES (mouse, touchscreen, ...), each with move, down and up to a point in the world. */
export function simulateDevices(scene) {
    const get = (id) => document.getElementById(id);
    const AWAY = new THREE.Vector3(0.4, 2.75, -2);

    function centerOf(el, offsetX = 0) {
        el.object3D.updateWorldMatrix(true, true);
        // The keyboard belongs to the textbox too, but it lies below it
        const box = new THREE.Box3().setFromObject(el.getObject3D("border") ?? el.object3D);
        const center = box.getCenter(new THREE.Vector3());
        return new THREE.Vector3(center.x + offsetX, center.y, box.max.z);
    }

    const toScreen = (point) => {
        const p = point.clone().project(scene.camera);
        const bounds = scene.canvas.getBoundingClientRect();
        return { clientX: bounds.left + ((p.x + 1) / 2) * bounds.width, clientY: bounds.top + ((1 - p.y) / 2) * bounds.height };
    };
    const emitPointer = (type, point, pointerType) => scene.canvas.dispatchEvent(new PointerEvent(type, {
        ...toScreen(point), pointerType, pointerId: pointerType === "touch" ? 7 : 1, button: type === "pointermove" ? -1 : 0, bubbles: true,
    }));

    // An XR session with only what the components read
    const session = Object.assign(new EventTarget(), { inputSources: [], requestReferenceSpace: async () => ({}) });
    function withFakeSession(isActive) {
        if (isActive) {
            scene.xrSession = session;
            scene.emit("enter-vr");
        } else {
            delete scene.xrSession;
            scene.emit("exit-vr");
        }
    }
    // Input sources point from `position` along -z. The rig is not at the origin, as in an app.
    const rays = new Map();
    const frame = {
        getPose: (space) => rays.has(space) ? { transform: { position: rays.get(space), orientation: new THREE.Quaternion() } } : null,
    };
    const inRig = (point) => get("rig").object3D.worldToLocal(point.clone());
    function aimSource(space, point) {
        rays.set(space, inRig(point.clone().add(new THREE.Vector3(0, 0, 1))));
    }

    const screenSource = { targetRayMode: "screen", targetRaySpace: "screen" };
    const handSource = { targetRayMode: "tracked-pointer", targetRaySpace: "hand", hand: new Map() };

    // The tested hand is driven by hand: A-Frame gets no poses, so it does not overwrite these
    const hand = {
        side: "right",
        get el() { return get(this.side); },
        get controls() { return this.el.components["hand-tracking-controls"]; },
        useSide(side) { this.side = side; },

        // Moves the closed fingers to a point. The rotation is of the wrist, relative to the rig.
        reach(point, rotation = new THREE.Quaternion(), isTicked = true) {
            setFinger(point, false);
            // The pinch point of `stretchable` is computed from the joints
            [4, 9].forEach((joint) => new THREE.Matrix4().setPosition(this.controls.indexTipPosition).toArray(this.controls.jointPoses, joint * 16));
            this.detail = { position: this.controls.indexTipPosition.clone(), wristRotation: rotation.clone() };
            if (isTicked) tick();
        },
        moveWrist(point, rotation = new THREE.Quaternion()) {
            this.controls.hasPoses = true;
            const inHand = this.el.object3D.worldToLocal(point.clone());
            new THREE.Matrix4().compose(inHand, rotation, new THREE.Vector3(1, 1, 1)).toArray(this.controls.jointPoses, 0);
        },
        // started, moved or ended, as A-Frame emits it
        pinch(state) { this.el.emit(`pinch${state}`, this.detail); },
    };
    function setFinger(point, isPointing = true) {
        hand.controls.hasPoses = true;
        hand.el.object3D.updateWorldMatrix(true, false);
        hand.controls.indexTipPosition.copy(hand.el.object3D.worldToLocal(point.clone()));
        hand.el.setAttribute("pointing", isPointing);
    }
    const tick = () => scene.components.interaction.tick(performance.now());
    const controller = () => get("rightHand");
    function aimController(point) {
        const el = controller();
        // The raycaster of a controller points slightly down: "0 -0.4 -1"
        el.object3D.position.copy(inRig(point.clone().add(new THREE.Vector3(0, 0.4, 1))));
        el.object3D.rotation.set(0, 0, 0);
        el.object3D.updateWorldMatrix(true, true);
        // A paused raycaster does not notice new elements
        el.components.raycaster.setDirty();
        el.components.raycaster.checkIntersections();
    }

    // Each device: move to a point, press, release
    const DEVICES = {
        mouse: {
            source: "mouse", side: null, button: null,
            move: (point) => { emitPointer("pointermove", point, "mouse"); tick(); },
            down: (point) => emitPointer("pointerdown", point, "mouse"),
            up: (point) => emitPointer("pointerup", point, "mouse"),
        },
        touchscreen: {
            source: "touch", side: null, button: null,
            move: (point) => { emitPointer("pointermove", point, "touch"); tick(); },
            down: (point) => emitPointer("pointerdown", point, "touch"),
            up: (point) => emitPointer("pointerup", point, "touch"),
        },
        "touchscreen in AR": {
            source: "touch", side: null, button: null, isXR: true,
            move: (point) => { aimSource("screen", point); tick(); },
            down: (point) => { aimSource("screen", point); session.dispatchEvent(Object.assign(new Event("selectstart"), { inputSource: screenSource, frame })); },
            up: (point) => { aimSource("screen", point); session.dispatchEvent(Object.assign(new Event("selectend"), { inputSource: screenSource, frame })); },
        },
        controller: {
            source: "controller", side: "right", button: "trigger", isXR: true,
            move: (point) => { aimController(point); tick(); },
            down: () => controller().emit("triggerdown"),
            up: () => controller().emit("triggerup"),
        },
        "pinching hand": {
            source: "hand", side: "right", button: null, isXR: true,
            move: (point) => { setFinger(AWAY, false); aimSource("hand", point); tick(); },
            down: () => hand.el.emit("pinchstarted", { position: new THREE.Vector3(), wristRotation: new THREE.Quaternion() }),
            up: () => hand.el.emit("pinchended", {}),
        },
        finger: {
            source: "hand", side: "right", button: null, isXR: true,
            move: (point) => { setFinger(point.clone().add(new THREE.Vector3(0, 0, 0.2))); tick(); },
            down: (point) => { setFinger(point.clone().add(new THREE.Vector3(0, 0, 0.005))); tick(); },
            up: (point) => { setFinger(point.clone().add(new THREE.Vector3(0, 0, 0.2))); tick(); },
        },
    };

    function click(device, point) {
        device.move(point);
        device.down(point);
        device.up(point);
    }
    async function useDevice(name, callback) {
        const device = DEVICES[name];
        if (device.isXR) {
            withFakeSession(true);
            hand.el.setAttribute("tracked-controls", "hand: right; handTrackingEnabled: true");
            hand.el.components["tracked-controls"].controller = handSource;
            controller().components["meta-touch-controls"].controllerPresent = name === "controller";
            if (name === "controller") controller().setAttribute("tracked-controls", "hand: right");
            Object.defineProperty(scene, "frame", { configurable: true, get: () => frame, set() {} });
        }
        await callback(device);
        device.move(AWAY);
        if (device.isXR) {
            hand.controls.hasPoses = false;
            hand.el.removeAttribute("tracked-controls");
            rays.clear();
            aimController(AWAY);
            controller().components["meta-touch-controls"].controllerPresent = false;
            controller().removeAttribute("tracked-controls");
            delete scene.frame;
            withFakeSession(false);
        }
    }

    return { DEVICES, AWAY, centerOf, click, controller, emitPointer, hand, setFinger, tick, useDevice };
}
