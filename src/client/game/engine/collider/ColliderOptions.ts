export * from '../collider/ColliderOptions';
import * as THREE from 'three';
import { ColliderType } from "./ColliderType";
import { ColliderInstance } from './ColliderInstance';

/**
 * Options for creating a collider
 */
export interface ColliderOptions {
  type?: ColliderType;
  radius?: number;
  halfSize?: THREE.Vector3;
  offset?: THREE.Vector3;
  isTrigger?: boolean;
  isStatic?: boolean;
  affectedByGravity?: boolean;
  debug?: boolean;
  getWorldPosition(): { x: number; y: number; z: number };
  intersects(other: ColliderInstance): boolean;
}
