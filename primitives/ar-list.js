import '../components/list.js';
import { registerPrimitive } from "../utils/registerPrimitive.js";
import { registerPrimitive } from "../utils/registerPrimitive.js";

registerPrimitive('list', {
    defaultComponents: {
        list: { },
    },
    
    mappings: {
        visible: 'geometry.visible',
        position: 'geometry.position',
        size: 'list.size',
        width: 'list.width',
        opacity: 'list.opacity',
        textcolor: 'list.textcolor',
        color: 'list.color',
        items: 'list.items',
        type: 'list.type'
    }
})

registerPrimitive('row', {
    defaultComponents: {
        geometry: { primitive: 'plane' },
        material: { color: '#fff', opacity: 0.0 },
        grid: { rows: 1 }
    },

    mappings: {
        width: 'geometry.width',
        height: 'geometry.height',
        visible: 'geometry.visible',
        position: 'geometry.position',
        padding: 'grid.padding',
        opacity: 'material.opacity',
        color: 'material.color'
    }
})

registerPrimitive('column', {
    defaultComponents: {
        geometry: { primitive: 'plane' },
        material: { color: '#fff', opacity: 0.0 },
        grid: { columns: 1 }
    },

    mappings: {
        width: 'geometry.width',
        height: 'geometry.height',
        visible: 'geometry.visible',
        position: 'geometry.position',
        padding: 'grid.padding',
        opacity: 'material.opacity',
        color: 'material.color'
    }
})
