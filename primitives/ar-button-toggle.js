import '../components/button-toggle.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('buttontoggle', {
    defaultComponents: {
        buttontoggle: { },
    },
    
    mappings: {
        visible: 'geometry.visible',
        position: 'geometry.position',
        size: 'buttontoggle.size',
        opacity: 'buttontoggle.opacity',
        color: 'buttontoggle.color',
        activecolor: 'buttontoggle.activecolor',
        mode: 'buttontoggle.mode',
        buttons: 'buttontoggle.buttons',
        mandatory: 'buttontoggle.mandatory',
        multiple: 'buttontoggle.multiple',
        rounded: 'buttontoggle.rounded',
        tile: 'buttontoggle.tile',
    }
})
