import { doesGLTFAnimationExist, isPositiveNumber, isValidGameKey } from "../../utils/gameUtils";

// Contacts with a surface facing up at least this much (cosine of its slope) count as the ground: up to 60°
const MIN_GROUND_NORMAL_Y = 0.5;
// The character is still in contact with the ground in the first moments of a jump
const TAKEOFF_MS = 100;

/**
 * Jumping of a character with a dynamic `ammo-body`, usually together with the `walk` component.
 * The character jumps only from the ground. Direction and speed of walking can be changed in the air.
 */
AFRAME.registerComponent("jump", {
    schema: {
        keyJump: {type: "string", default: " "}, // Key used to jump. Space by default.
        height: {type: "number", default: 1.5}, // Height of the jump in metres.
        jumpClipName: {type: "string", default: "Gallop_Jump"}, // Name of the animation clip played during the jump. Its speed is adapted to the duration of the jump. If empty or not found, the current animation continues.
        enabled: {type: "boolean", default: true}, // If false, the character cannot jump.
    },

    init() {
        this.isJumping = false; // from the takeoff to the landing
        this.isAnimating = false; // `walk` does not change the animation meanwhile
        this.airTime = 0;
        this.previousAnimation = null;

        this.onKeyDown = this.onKeyDown.bind(this);
        this.jump = this.jump.bind(this);
        document.addEventListener("keydown", this.onKeyDown);
        this.el.addEventListener("jump", this.jump);
    },

    update() {
        const isHeightValid = isPositiveNumber(this.data.height, "height");
        const isKeyValid = isValidGameKey(this.data.keyJump);
        this.wrongInput = !isHeightValid || !isKeyValid;
    },

    remove() {
        document.removeEventListener("keydown", this.onKeyDown);
        this.el.removeEventListener("jump", this.jump);
        if (this.isAnimating) this.stopAnimation();
    },

    onKeyDown(e) {
        if (e.key.toLowerCase() !== this.data.keyJump.toLowerCase()) return;
        // Do not jump when the user writes a text
        if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
        if (e.key === " ") e.preventDefault(); // space scrolls the page
        this.jump();
    },

    jump() {
        const body = this.el.body;
        if (!this.data.enabled || this.wrongInput || this.isJumping || !body || !this.isOnGround()) return;

        const gravity = -body.getGravity().y();
        if (gravity <= 0) return; // the character would never land

        const jumpSpeed = Math.sqrt(2 * gravity * this.data.height);
        const velocity = body.getLinearVelocity();
        const newVelocity = new Ammo.btVector3(velocity.x(), jumpSpeed, velocity.z());
        body.setLinearVelocity(newVelocity);
        Ammo.destroy(newVelocity);
        body.activate();

        this.isJumping = true;
        this.airTime = 0;
        this.startAnimation(2 * jumpSpeed / gravity);
        this.el.emit("jump-start", { height: this.data.height });
    },

    tick(time, deltaTime) {
        if (!this.isJumping || !this.el.body) return;
        this.airTime += deltaTime;
        if (this.airTime < TAKEOFF_MS || !this.isOnGround()) return;

        this.isJumping = false;
        if (this.isAnimating) this.stopAnimation();
        this.el.emit("jump-end");
    },

    // Whether the body touches anything below it
    isOnGround() {
        const body = this.el.body;
        const world = this.el.sceneEl.systems.physics?.driver?.physicsWorld;
        if (!world) return false;

        const bodyPointer = Ammo.getPointer(body);
        const dispatcher = world.getDispatcher();
        for (let i = 0; i < dispatcher.getNumManifolds(); i++) {
            const manifold = dispatcher.getManifoldByIndexInternal(i);
            const isBody0 = Ammo.getPointer(manifold.getBody0()) === bodyPointer;
            if (!isBody0 && Ammo.getPointer(manifold.getBody1()) !== bodyPointer) continue;

            for (let j = 0; j < manifold.getNumContacts(); j++) {
                const point = manifold.getContactPoint(j);
                if (point.getDistance() > 0.05) continue; // close, but not touching
                // The normal points from the second body to the first one
                const normalY = point.get_m_normalWorldOnB().y() * (isBody0 ? 1 : -1);
                if (normalY >= MIN_GROUND_NORMAL_Y) return true;
            }
        }
        return false;
    },

    startAnimation(durationSec) {
        const characterModel = this.el.children[0];
        const model = characterModel?.getObject3D("mesh");
        const clipName = this.data.jumpClipName;
        if (!clipName || !model || !doesGLTFAnimationExist(model, clipName, "[Jump Component]:")) return;

        const pattern = new RegExp(`^${clipName.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
        const clip = model.animations.find(({ name }) => pattern.test(name));

        this.previousAnimation = { ...characterModel.getAttribute("animation-mixer") };
        this.isAnimating = true;
        characterModel.setAttribute("animation-mixer", {
            clip: clipName,
            loop: "once",
            clampWhenFinished: true, // when falling to a lower place takes longer
            crossFadeDuration: 0.1,
            timeScale: clip ? clip.duration / durationSec : 1,
        });
    },

    stopAnimation() {
        this.isAnimating = false;
        const walk = this.el.components.walk;
        const { clip = "", timeScale = 1, loop = "repeat", clampWhenFinished = false, crossFadeDuration = 0 } = this.previousAnimation;
        this.el.children[0]?.setAttribute("animation-mixer", {
            // The character may have started or stopped walking in the air
            clip: walk?.currentAnimation ?? clip,
            timeScale: walk?.currentTimeScale ?? timeScale,
            loop,
            clampWhenFinished,
            crossFadeDuration,
        });
    },
});
