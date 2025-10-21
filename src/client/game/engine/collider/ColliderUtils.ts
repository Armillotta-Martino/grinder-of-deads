import * as THREE from 'three';
import { ColliderInstance } from './ColliderInstance';

/**
 * Collider utility functions
 */
export class ColliderUtils {
  /**
   * Check if a sphere intersects with a box (AABB)
   * @param sphere The sphere collider
   * @param box The box collider
   * @returns True if the sphere intersects the box, false otherwise
   */
  public static sphereIntersectsBox(sphere: ColliderInstance, box: ColliderInstance): boolean {
    const sPos = sphere.getWorldPosition();
    const bPos = box.getWorldPosition();
    const min = new THREE.Vector3(
      bPos.x - box.halfSize.x,
      bPos.y - box.halfSize.y,
      bPos.z - box.halfSize.z
    );
    const max = new THREE.Vector3(
      bPos.x + box.halfSize.x,
      bPos.y + box.halfSize.y,
      bPos.z + box.halfSize.z
    );

    // Clamp point
    const x = Math.max(min.x, Math.min(max.x, sPos.x));
    const y = Math.max(min.y, Math.min(max.y, sPos.y));
    const z = Math.max(min.z, Math.min(max.z, sPos.z));

    const dx = sPos.x - x;
    const dy = sPos.y - y;
    const dz = sPos.z - z;
    const distSq = dx * dx + dy * dy + dz * dz;
    return distSq <= sphere.radius * sphere.radius;
  }
}
