import '../components/card.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('card', {
    defaultComponents: {
        card: { },
    },

    mappings: {
        visible: 'geometry.visible',
        position: 'geometry.position',
        opacity: 'card.opacity',
        mode: 'card.mode',
        color: 'card.color',
        textcolor: 'card.textcolor',
        title: 'card.title',
        subtitle: 'card.subtitle',
        content: 'card.content',
        prependicon: 'card.prependicon',
        appendicon: 'card.appendicon',
        buttons: 'card.buttons',
        outlined: 'card.outlined',
        image: 'card.image',
    }
})
