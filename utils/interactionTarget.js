// Elements with this class receive events from `components/interaction.js`
export const TARGET_CLASS = "clickable";

const owners = new WeakMap();

/** Makes the element a target of `interaction` on behalf of a component. */
export function addInteractionTarget(el, componentName) {
    if (!owners.has(el)) {
        // UI elements of SDS are always clickable, whichever of their components is initialized first
        const isPermanent = el.classList.contains(TARGET_CLASS) || el.tagName.startsWith("SDS-");
        owners.set(el, { isPermanent, names: new Set() });
    }
    owners.get(el).names.add(componentName);
    el.classList.add(TARGET_CLASS);
}

export function removeInteractionTarget(el, componentName) {
    const owner = owners.get(el);
    if (!owner) return;
    owner.names.delete(componentName);
    if (owner.names.size) return;
    owners.delete(el);
    if (!owner.isPermanent) el.classList.remove(TARGET_CLASS);
}

/**
 * Finds a component on the element or on its nearest parent that has it. A component on a compound
 * element (a menu, a list) so applies to all its parts.
 */
export function findNearestComponent(el, componentName) {
    for (let node = el; node; node = node.parentElement) {
        const component = node.components?.[componentName];
        if (component) return component;
    }
    return null;
}
