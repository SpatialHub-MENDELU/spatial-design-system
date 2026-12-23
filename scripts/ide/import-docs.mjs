// Imports descriptions and allowed values of props from the tables in the docs repository to
// docs.json, which is used by generate.mjs. Run it after changes in the docs:
//
//   npm run ide:docs ../spatial-design-system-docs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const docsRoot = process.argv[2];
if (!docsRoot) throw new Error("Usage: npm run ide:docs <path to the spatial-design-system-docs repository>");

// Pages named differently than what they describe
const pageNames = { "button-toggles": ["buttontoggle"], "rowcolumn": ["row", "column"] };

const clean = (text) => text.trim().replace(/^[_`]+|[_`]+$/g, "");

// `enum (small, medium)` or `string (light, dark)`, but not examples like `string (blue, #fff)`
function parseValues(type) {
    const match = type.match(/^(?:enum|string)\s*\((.*)\)$/);
    if (!match || match[1].includes("#") || !match[1].includes(",")) return undefined;
    const values = match[1].split(",").map((value) => value.trim().replace(/^[`"']+|[`"']+$/g, ""));
    return values.every((value) => /^[\w-]+$/.test(value)) ? values : undefined;
}

const docs = { primitives: {}, components: {} };
[["ar-vr-primitives", "primitives"], ["ar-vr-components", "components"], ["game-components", "components"]].forEach(([folder, kind]) => {
    readdirSync(`${docsRoot}/src/${folder}`).filter((file) => file.endsWith(".md")).sort().forEach((file) => {
        const page = file.replace(".md", "");
        const props = {};
        let isPropsTable = false;
        readFileSync(`${docsRoot}/src/${folder}/${file}`, "utf8").split("\n").forEach((line) => {
            if (!line.startsWith("|")) { isPropsTable = false; return; }
            const cells = line.split(/(?<!\\)\|/).slice(1).map((cell) => cell.trim().replaceAll("\\|", "|"));
            if (cells[0] === "Property") { isPropsTable = true; return; }
            if (!isPropsTable || /^:?-+:?$/.test(cells[0])) return;

            const [name, type, , description] = cells;
            const values = parseValues(type);
            // Links work only in the docs
            props[clean(name)] = { description: description.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"), ...(values && { values }) };
        });
        if (!Object.keys(props).length) return;
        (pageNames[page] ?? [page]).forEach((name) => {
            docs[kind][name] = { url: `https://sds.spatialhub.cz/${folder}/${page}.html`, props };
        });
    });
});

writeFileSync(new URL("docs.json", import.meta.url), JSON.stringify(docs, null, 2) + "\n");
console.log(`Imported ${Object.keys(docs.primitives).length} primitives and ${Object.keys(docs.components).length} components`);
