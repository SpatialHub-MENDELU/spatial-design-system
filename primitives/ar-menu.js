import '../components/menu.js'
import { registerPrimitive } from "../utils/registerPrimitive.js"

registerPrimitive('menu', {
  defaultComponents: {
    geometry: { primitive: 'circle', segments: 128},
    menu: { size: 'medium', items: [] },
  },

  mappings: {
    visible: 'geometry.visible',
    size: 'menu.size',
    menuopacity: 'menu.menuopacity',
    itemsopacity: 'menu.itemsopacity',
    position: 'geometry.position',
    color: 'menu.color',
    activecolor: 'menu.activecolor',
    showselection: 'menu.showselection',
    items: 'menu.items',
    layout: 'menu.layout',
    gridcolumns: 'menu.gridcolumns',
    logoicon: 'menu.logoicon',
    backbutton: 'menu.backbutton',
    showtext: 'menu.showtext',
    selectionmode: 'menu.selectionmode',
  }

})
