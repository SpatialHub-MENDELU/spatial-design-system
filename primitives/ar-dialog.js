import '../components/dialog.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('dialog', {
    defaultComponents: {
        dialog: { },
    },
    
    mappings: {
        visible: 'geometry.visible',
        position: 'geometry.position',
        opacity: 'dialog.opacity',
        color: 'dialog.color',
        mode: 'dialog.mode',
        textcolor: 'dialog.textcolor',
        prependicon: 'dialog.prependicon',
        closingicon: 'dialog.closingicon',
        title: 'dialog.title',
        content: 'dialog.content',
        buttons: 'dialog.buttons',
        transition: 'dialog.transition',
    }
})