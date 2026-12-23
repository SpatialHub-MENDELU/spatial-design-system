import "../../primitives/ar-button.js";
import "../../primitives/ar-checkbox.js";
import "../../components/position.js";
import "../../components/autoXr.js";
import "../../components/ar/touch-raycaster.js"

const app = document.getElementById("app");

app.innerHTML = `
<a-scene auto-xr="autoEnter: false;" touch-raycaster>
<sds-button
    position="0 1.6 -3"
    size="medium"
    content="Click me"
    billboard
></sds-button>
<sds-checkbox
    position="0.9 1.6 -3"
    size="medium"
    content="Check me"
    checked="true"
    billboard
></sds-checkbox>
</a-scene>
`;
