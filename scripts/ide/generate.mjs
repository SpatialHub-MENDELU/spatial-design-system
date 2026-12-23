// Generates data for autocompletion in IDEs from schemas of the components:
//   ide/html-custom-data.json - VS Code
//   ide/web-types.json        - JetBrains IDEs
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const { version } = JSON.parse(readFileSync(path("../../package.json")));
const docs = JSON.parse(readFileSync(path("docs.json")));

// 1. Load the library with a stub of A-Frame
const outDir = path("../../node_modules/.cache/sds-ide");
const stub = path("aframe-stub.mjs");
await build({
    configFile: false,
    logLevel: "warn",
    resolve: {
        alias: [
            { find: /^aframe$/, replacement: stub },
            { find: /^aframe-(troika-text|extras)$/, replacement: path("empty.mjs") },
        ],
    },
    build: {
        outDir,
        emptyOutDir: true,
        minify: false,
        ssr: path("entry.mjs"),
        rollupOptions: { output: { entryFileNames: "library.mjs" } },
    },
    ssr: { noExternal: true },
});
const { registered } = await import(`${outDir}/library.mjs`);
rmSync(outDir, { recursive: true });

// 2. Describe components and primitives
const typeOf = (prop) => prop.type ?? (Array.isArray(prop.default) ? "array" : typeof prop.default);
const stringify = (value) => value && typeof value === "object" ? Object.values(value).join(" ") : String(value ?? "");

// Props of a component. A schema with one prop only (e.g. `flex-grow`) has no names of props.
function describeProps(name, componentDocs) {
    const schema = registered.components[name]?.schema ?? {};
    if ("default" in schema || typeof schema.type === "string") return {};
    return Object.fromEntries(Object.entries(schema).map(([prop, definition]) => [prop, {
        type: typeOf(definition),
        default: definition.default === "" ? undefined : stringify(definition.default),
        values: definition.oneOf ?? componentDocs?.props[prop]?.values ?? (typeOf(definition) === "boolean" ? ["true", "false"] : undefined),
        description: componentDocs?.props[prop]?.description,
    }]));
}

const common = {
    position: { type: "vec3", default: "0 0 0", description: "Position in metres: x y z." },
    rotation: { type: "vec3", default: "0 0 0", description: "Rotation in degrees: x y z." },
    scale: { type: "vec3", default: "1 1 1", description: "Scale: x y z." },
    visible: { type: "boolean", default: "true", values: ["true", "false"], description: "Whether the element is visible." },
};

// Names of HTML attributes are case-insensitive
const attributeDocsOf = (primitiveDocs, attribute) =>
    Object.entries(primitiveDocs?.props ?? {}).find(([name]) => name.toLowerCase() === attribute)?.[1];

const primitives = Object.entries(registered.primitives).map(([tag, definition]) => {
    const name = tag.replace(/^(sds-|a-ar-|a-)/, "");
    const primitiveDocs = docs.primitives[name];
    const attributes = { ...common };
    Object.entries(definition.mappings).forEach(([attribute, target]) => {
        const [component, prop] = target.split(".");
        // A-Frame has its own components with these names, they are used instead of the mappings
        if (attribute in common) return;
        const described = component in registered.components
            ? describeProps(component)[prop]
            : { type: undefined }; // geometry or material of A-Frame
        if (!described) return; // the component does not have the prop
        const attributeDocs = attributeDocsOf(primitiveDocs, attribute);
        attributes[attribute] = {
            ...described,
            values: attributeDocs?.values ?? described.values,
            description: attributeDocs?.description ?? described.description,
        };
    });
    const isFormer = !tag.startsWith("sds-");
    return {
        tag, attributes, isFormer, url: primitiveDocs?.url,
        description: isFormer ? `Former name of \`<sds-${name}>\`, both are the same.` : `Spatial Design System: ${name}`,
    };
});

// Components used by primitives are not useful as attributes
const usedByPrimitives = new Set(Object.values(registered.primitives).flatMap((definition) => Object.keys(definition.defaultComponents)));
const components = Object.keys(registered.components)
    .filter((name) => (!usedByPrimitives.has(name) || name in docs.components) && name === name.toLowerCase() && !name.includes("_"))
    .map((name) => ({ name, url: docs.components[name]?.url, props: describeProps(name, docs.components[name]) }));

const describeProp = ({ type, default: defaultValue, values, description }) => [
    description,
    [type && `Type: ${type}`, values && `values: ${values.map((value) => `\`${value}\``).join(", ")}`, defaultValue && `default: \`${defaultValue}\``].filter(Boolean).join(", "),
].filter(Boolean).join("\n\n");
const describeComponent = ({ name, props }) => [
    `Spatial Design System: ${name}`,
    Object.entries(props).map(([prop, definition]) =>
        `- \`${prop}\`${definition.values ? ` (${definition.values.join(", ")})` : ` (${definition.type})`}${definition.default ? `, default \`${definition.default}\`` : ""}${definition.description ? `: ${definition.description}` : ""}`).join("\n"),
].filter(Boolean).join("\n\n");

// 3. Write the files
const markdown = (value) => ({ kind: "markdown", value });
const references = (url) => url ? { references: [{ name: "Documentation", url }] } : {};
const toValues = (values) => values ? { values: values.map((name) => ({ name })) } : {};

const vsCode = {
    version: 1.1,
    tags: primitives.map(({ tag, attributes, description, url }) => ({
        name: tag,
        description: markdown(description),
        attributes: Object.entries(attributes).map(([name, attribute]) => ({ name, description: markdown(describeProp(attribute)), ...toValues(attribute.values) })),
        ...references(url),
    })),
    globalAttributes: components.map((component) => ({ name: component.name, description: markdown(describeComponent(component)), ...references(component.url) })),
};

const webTypes = {
    $schema: "https://json.schemastore.org/web-types",
    name: "spatial-design-system",
    version,
    "description-markup": "markdown",
    contributions: {
        html: {
            elements: primitives.map(({ tag, attributes, description, url }) => ({
                name: tag,
                description,
                ...(url && { "doc-url": url }),
                attributes: Object.entries(attributes).map(([name, attribute]) => ({
                    name,
                    description: describeProp(attribute),
                    ...(attribute.default && { default: attribute.default }),
                    required: false,
                    ...(attribute.values && { value: { type: "enum", required: attribute.type !== "boolean" }, values: attribute.values.map((value) => ({ name: value })) }),
                })),
            })),
            attributes: components.map((component) => ({
                name: component.name,
                description: describeComponent(component),
                ...(component.url && { "doc-url": component.url }),
                required: false,
                value: { required: false },
            })),
        },
    },
};

mkdirSync(path("../../ide"), { recursive: true });
writeFileSync(path("../../ide/html-custom-data.json"), JSON.stringify(vsCode, null, 2));
writeFileSync(path("../../ide/web-types.json"), JSON.stringify(webTypes, null, 2));
console.log(`IDE data: ${primitives.length} primitives, ${components.length} components`);
