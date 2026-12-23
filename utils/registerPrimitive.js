import AFRAME from "aframe";

/**
 * Registers a primitive as `<sds-NAME>`.
 *
 * @param {string} name - name without a prefix, e.g. `button` for `<sds-button>`.
 * @param {object} definition - `defaultComponents` and `mappings`, see AFRAME.registerPrimitive.
 */
export function registerPrimitive(name, definition) {
    AFRAME.registerPrimitive(`sds-${name}`, definition);
}
