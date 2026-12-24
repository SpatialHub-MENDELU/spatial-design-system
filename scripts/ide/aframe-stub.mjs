// Replaces A-Frame when generating data for IDEs. It does not run anything,
// only remembers what the library registers.
export const registered = { components: {}, primitives: {} };

// Anything from three.js and A-Frame used when the files are loaded
const anything = new Proxy(class {}, {
    get(target, key) {
        if (key === "prototype") return target.prototype;
        return key === Symbol.toPrimitive ? () => 0 : anything;
    },
    apply: () => anything,
});

export default {
    THREE: anything,
    components: registered.components,
    registerComponent: (name, definition) => { registered.components[name] = definition; },
    registerPrimitive: (name, definition) => { registered.primitives[name] = definition; },
    registerSystem: () => {},
    registerGeometry: () => {},
    registerShader: () => {},
};
