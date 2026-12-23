import * as AFRAME from "aframe";
import { PRIMARY_COLOR, VARIANT_DARK_COLOR } from "../utils/colors.js";
import { createStarShape } from "../utils/utils.js";

AFRAME.registerComponent("ratings", {
    schema: {
        size: { type: "string", default: "medium" },
        opacity: { type: "number", default: 1 },
        color: { type: "string", default: VARIANT_DARK_COLOR }, // Base color (empty stars)
        activecolor: { type: "string", default: PRIMARY_COLOR }, // Active color (filled stars)
        value: { type: "number", default: 3 }, // How many stars are selected ("filled")
        length: { type: "number", default: 5 }, // Total number of stars
        readonly: { type: "boolean", default: false },
        clearable: { type: "boolean", default: true },
    },

    init() {
        this.stars = [];
        this.setSize();
        this.createRatings();

        // Handle Click Interaction
        this.el.addEventListener('click', (evt) => {
            if (this.data.readonly) return;

            const starIndex = this.getClickedStarIndex(evt.detail);
            if (starIndex !== null) this.onStarClicked(starIndex);
        });
    },

    // Raycasters (mouse, touch, controllers) report the star mesh they hit, fingers
    // only the world position of the fingertip. Returns null if no star was hit.
    getClickedStarIndex(detail) {
        const hitIndex = detail?.intersection?.object?.userData.starIndex;
        if (hitIndex !== undefined) return hitIndex;

        const point = detail?.intersection?.point ?? detail?.point;
        const group = this.el.getObject3D("ratings");
        if (!point || !group) return null;

        const localX = group.worldToLocal(new AFRAME.THREE.Vector3().copy(point)).x;
        const halfSpacing = this.outerRadius * 1.25;
        const index = this.stars.findIndex(star => Math.abs(star.position.x - localX) <= halfSpacing);
        return index === -1 ? null : index;
    },

    update(oldData) {
        if (!oldData.color) return;

        const changedProperties = Object.keys(this.data).filter(prop => this.data[prop] !== oldData[prop]);

        changedProperties.forEach(property => {
            switch (property) {
                case 'size':
                    this.setSize();
                    this.createRatings();
                    break;
                case 'length':
                    this.createRatings();
                    break;
                case 'value':
                case 'activecolor':
                case 'color':
                    this.updateRatingsColor();
                    break;
                case 'opacity':
                    this.updateRatingsOpacity();
                    break;
            }
        });
    },

    setSize() {
        const sizes = {
            small: { outer: 0.04, inner: 0.02 },
            medium: { outer: 0.07, inner: 0.035 },
            large: { outer: 0.1, inner: 0.05 }
        };
        const selected = sizes[this.data.size] || sizes.medium;
        this.outerRadius = selected.outer;
        this.innerRadius = selected.inner;
    },

    createStarGeometry() {
        const shape = createStarShape(this.outerRadius, this.innerRadius, 5);
        return new THREE.ShapeGeometry(shape);
    },

    createRatings() {
        const group = new AFRAME.THREE.Group();

        // Clear existing star references
        this.stars = [];

        const spacing = this.outerRadius * 2.5;
        const totalWidth = spacing * (this.data.length - 1);
        const startX = -totalWidth / 2;

        for (let i = 0; i < this.data.length; i++) {
            const geometry = this.createStarGeometry();
            const isFilled = i < this.data.value;

            const material = new THREE.MeshBasicMaterial({
                color: isFilled ? this.data.activecolor : this.data.color,
                transparent: true,
                opacity: this.data.opacity,
                side: THREE.DoubleSide
            });

            const starMesh = new THREE.Mesh(geometry, material);
            starMesh.position.x = startX + (i * spacing);
            starMesh.name = `star_${i}`;
            
            // Assign index to userData for identification on click
            starMesh.userData.starIndex = i;

            this.stars.push(starMesh);
            group.add(starMesh);
        }

        // Add clickable class so the raycaster picks it up
        this.el.classList.add("clickable");
        this.el.setObject3D("ratings", group);
    },

    updateRatingsColor() {
        this.stars.forEach((star, i) => {
            const isFilled = i < this.data.value;
            star.material.color.set(isFilled ? this.data.activecolor : this.data.color);
        });
    },

    updateRatingsOpacity() {
        this.stars.forEach(star => {
            star.material.opacity = this.data.opacity;
        });
    },

    onStarClicked(index) {
        // Setting the attribute triggers the update() method automatically
        const newValue = index + 1;

        // Clicking the currently selected star clears the rating (when clearable)
        const finalValue = (this.data.clearable && this.data.value === newValue) ? 0 : newValue;
        this.el.setAttribute('ratings', 'value', finalValue);

        // Custom event for external listeners. Emit the resulting value so listeners
        // receive 0 when the rating is cleared (not the previously selected value).
        this.el.emit('rating-changed', { value: finalValue });
    },
});
