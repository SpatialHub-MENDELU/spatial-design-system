import '../components/carousel.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('carousel', {
    defaultComponents: {
        carousel: { },
    },
    
    mappings: {
        visible: 'geometry.visible',
        position: 'geometry.position',
        width: 'carousel.width',
        height: 'carousel.height',
        opacity: 'carousel.opacity',
        images: 'carousel.images',
        arrows: 'carousel.arrows',
        custombuttons: 'carousel.custombuttons',
        previous: 'carousel.previous',
        next: 'carousel.next',

    }
})
