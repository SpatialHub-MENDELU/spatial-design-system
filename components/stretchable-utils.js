import AFRAME from "aframe";
import { TARGET_CLASS } from "../utils/interactionTarget.js";

const { THREE } = AFRAME;
const { OBB } = THREE;

export function computeElementBoundingBox(el) {
  // First, try to get bounding box from geometry component (for primitives)
  const geometryComponent = el.components.geometry;
  if (geometryComponent && geometryComponent.geometry) {
    geometryComponent.geometry.computeBoundingBox();
    return geometryComponent.geometry.boundingBox;
  }

  el.object3D.updateMatrixWorld(true);
  // Without its own geometry (a group), an entity is as large as what is in it
  return computeMeshesBox(el, true) ?? computeMeshesBox(el, false);
}

// Box of the meshes in the local space of the element, or null if there are none
function computeMeshesBox(el, isOwnOnly) {
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();
  const matrix = new THREE.Matrix4();
  const rootInverse = el.object3D.matrixWorld.clone().invert();

  const addMeshes = (object) => {
    const childEl = object !== el.object3D && object.el !== el ? object.el : null;
    // Nested interactive elements react by themselves
    if (childEl && (isOwnOnly || !object.visible || childEl.classList.contains(TARGET_CLASS))) return;
    if (object.isMesh && object.geometry) {
      object.geometry.computeBoundingBox();
      if (object.geometry.boundingBox) {
        meshBox.copy(object.geometry.boundingBox);
        meshBox.applyMatrix4(matrix.copy(object.matrixWorld).premultiply(rootInverse));
        box.union(meshBox);
      }
    }
    object.children.forEach(addMeshes);
  };
  addMeshes(el.object3D);

  return box.isEmpty() ? null : box;
}

// Utilities for stretchable interactions

// Finds the nearest corner of an element's world-space bounding box to a given point.
// Returns corner information only if the point is within maxBoxTouchDistance of the box
// surface and the nearest corner is within maxCornerSelectDistance. Returns null otherwise.
export function findNearestStretchableCorner(
  pointWorld,
  element,
  maxBoxTouchDistance,
  maxCornerSelectDistance
) {
  if (!element || !element.object3D) return null;

  const bbox = new OBB();
  const el = element;

  const objectBBox = computeElementBoundingBox(el);
  if (!objectBBox) return null;

  bbox.fromBox3(objectBBox);
  bbox.applyMatrix4(el.object3D.matrixWorld);

  const rot3 = bbox.rotation; // This is a THREE.Matrix3
  const rot4 = new THREE.Matrix4(); // Convert Matrix3 → Matrix4
  rot4.setFromMatrix3(rot3);

  el.object3D.updateMatrixWorld(true);

  const clamped = new THREE.Vector3();
  bbox.clampPoint(pointWorld, clamped);
  const distToBox = clamped.distanceTo(pointWorld);
  if (distToBox > maxBoxTouchDistance) return null;

  const corners = [];

  const { center, halfSize, rotation } = bbox; // rotation = Matrix3
  const axes = [
    new THREE.Vector3(1, 0, 0).applyMatrix3(rotation),
    new THREE.Vector3(0, 1, 0).applyMatrix3(rotation),
    new THREE.Vector3(0, 0, 1).applyMatrix3(rotation),
  ];

  const signs = [
    new THREE.Vector3(-1, -1, -1),
    new THREE.Vector3(-1, -1, 1),
    new THREE.Vector3(-1, 1, -1),
    new THREE.Vector3(-1, 1, 1),
    new THREE.Vector3(1, -1, -1),
    new THREE.Vector3(1, -1, 1),
    new THREE.Vector3(1, 1, -1),
    new THREE.Vector3(1, 1, 1),
  ];

  for (const s of signs) {
    const corner = new THREE.Vector3().copy(center);
    corner.addScaledVector(axes[0], s.x * halfSize.x);
    corner.addScaledVector(axes[1], s.y * halfSize.y);
    corner.addScaledVector(axes[2], s.z * halfSize.z);
    corners.push(corner);
  }

  // Find nearest corner but only accept if also close to that corner
  let localBestCorner = null;
  let localBestCornerDist = Infinity;
  for (const corner of corners) {
    const d = corner.distanceTo(pointWorld);
    if (d < localBestCornerDist) {
      localBestCornerDist = d;
      localBestCorner = corner;
    }
  }

  if (!localBestCorner || localBestCornerDist > maxCornerSelectDistance)
    return null;

  return {
    targetEl: el,
    closestCornerWorld: localBestCorner.clone(),
    centerWorld: bbox.center.clone(),
    initialScale: el.object3D.scale.clone(),
    axes: axes.map((axis) => axis.clone()),
  };
}
