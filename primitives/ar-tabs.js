import '../components/tabs.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('tabs', {
    defaultComponents: {
        tabs: { },
    },
    
    mappings: {
        visible: 'geometry.visible',
        position: 'geometry.position',
        tabitems: 'tabs.tabitems',
        opacity: 'tabs.opacity',
        size: 'tabs.size',
        color: 'tabs.color',
        activecolor: 'tabs.activecolor',
        mode: 'tabs.mode',

    }
})
