export * from '../collider/ColliderType';
/**
 * Collider types supported by the lightweight collision helper.
 * 'sphere' uses a world-space radius, 'box' uses an axis-aligned half-size
 */
export enum ColliderType {
  SPHERE = 'sphere',
  BOX = 'box',
}
