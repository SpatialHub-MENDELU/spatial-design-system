import '../components/avatar.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('avatar', {
    defaultComponents: {
        avatar: { },
    },
    
    mappings: {
        visible: 'geometry.visible',
        position: 'geometry.position',
        size: 'avatar.size',
        opacity: 'avatar.opacity',
        color: 'avatar.color',
        textcolor: 'avatar.textcolor',
        initial: 'avatar.initial',
        image: 'avatar.image',
        tile: 'avatar.tile',
        rounded: 'avatar.rounded',

    }
})
