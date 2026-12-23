// Controllers and hands are entities with an A-Frame component that tracks them, whatever id they have

/** Side of a controller or a hand ("left", "right"), or null if the element is neither. */
export function getSide(el) {
    const tracked = Object.entries(el.components ?? {}).find(([name, component]) => name.endsWith("-controls") && component.data?.hand);
    return tracked?.[1].data.hand ?? null;
}

export function isHand(el) {
    return !!el.components?.["hand-tracking-controls"];
}

/** An entity that points by a ray, connected or not. */
export function isController(el) {
    return !!el.components?.raycaster && !isHand(el) && getSide(el) !== null;
}

/** False for entities of controllers that are not connected. They exist too and lie at the origin of the rig. */
export function isConnectedController(el) {
    return !isHand(el) && Object.values(el.components ?? {}).some((component) => component.controllerPresent);
}

export function isTrackedHand(el) {
    return !!el.components?.["hand-tracking-controls"]?.hasPoses;
}
