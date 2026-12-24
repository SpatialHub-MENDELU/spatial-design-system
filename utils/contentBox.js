import AFRAME from "aframe";

const { THREE } = AFRAME;

const meshBox = new THREE.Box3();

/**
 * Computes the bounding box of what an element shows, in the local space of the element. The
 * position, rotation and scale of the element and of its parents have no effect on the result.
 *
 * An element with its own mesh is as large as the mesh, whatever is placed on it. An element
 * without a mesh, such as a text or a component composed of child entities, is as large as all its
 * visible content.
 *
 * @param {AEntity} el
 * @param {function(THREE.Object3D): void} [onMesh] - Called for every measured mesh.
 * @returns {THREE.Box3} An empty box if there is nothing to measure (yet).
 */
export function computeContentBox(el, onMesh) {
  const box = new THREE.Box3();
  const mesh = el.getObject3D("mesh");
  if (mesh) {
    addObject(mesh, new THREE.Matrix4(), box, false, onMesh);
    if (!box.isEmpty()) return box;
  }

  el.object3D.children.forEach((child) => {
    if (child !== mesh) addObject(child, new THREE.Matrix4(), box, true, onMesh);
  });
  return box;
}

function addObject(object, parentMatrix, box, isVisibleOnly, onMesh) {
  if (isVisibleOnly && !object.visible) return;
  if (object.matrixAutoUpdate) object.updateMatrix();
  const matrix = parentMatrix.clone().multiply(object.matrix);

  if (object.isMesh && object.geometry) {
    onMesh?.(object);
    // A skinned mesh has a box of its current pose
    const owner = object.isSkinnedMesh ? object : object.geometry;
    if (!owner.boundingBox) owner.computeBoundingBox();
    const { boundingBox } = owner;
    // A text which is not loaded yet has a box without a valid size
    if (boundingBox && !boundingBox.isEmpty() && Number.isFinite(boundingBox.min.x + boundingBox.max.x)) {
      box.union(meshBox.copy(boundingBox).applyMatrix4(matrix));
    }
  }
  object.children.forEach((child) => addObject(child, matrix, box, isVisibleOnly, onMesh));
}
