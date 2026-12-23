import '../components/ratings.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('ratings', {
    defaultComponents: {
        ratings: { },
    },
    
    mappings: {
        visible: 'geometry.visible',
        position: 'geometry.position',
        opacity: 'ratings.opacity',
        color: 'ratings.color',
        activecolor: 'ratings.activecolor',
        size: 'ratings.size',
        length: 'ratings.length',
        value: 'ratings.value',
        readonly: 'ratings.readonly',
        clearable: 'ratings.clearable',

    }
})
