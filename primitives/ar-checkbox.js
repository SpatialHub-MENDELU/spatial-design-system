import '../components/checkbox.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('checkbox', {
    defaultComponents: {
        checkbox: {},
    },
    
    mappings: {
        primary: 'checkbox.primary',
        visible: 'geometry.visible',
        position: 'geometry.position',
        size: 'checkbox.size',
        variant: 'checkbox.variant',
        value: 'checkbox.value',
    }
})