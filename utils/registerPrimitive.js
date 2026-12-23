import AFRAME from "aframe";

/**
 * Registers a primitive as `<sds-NAME>` and also under its former tag name, so existing apps
 * keep working. Both elements are the same.
 *
 * @param {string} name - name without a prefix, e.g. `button` for `<sds-button>`.
 * @param {object} definition - `defaultComponents` and `mappings`, see AFRAME.registerPrimitive.
 * @param {string} [formerTagName] - defaults to `a-ar-NAME`.
 */
export function registerPrimitive(name, definition, formerTagName = `a-ar-${name}`) {
    [`sds-${name}`, formerTagName].forEach((tagName) => {
        // A-Frame modifies the mappings, so each primitive needs its own copy
        AFRAME.registerPrimitive(tagName, { ...definition, mappings: { ...definition.mappings } });
    });
}
