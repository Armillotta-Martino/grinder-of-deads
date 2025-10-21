import * as THREE from 'three';
import { ColliderType } from './ColliderType';
import { ColliderOptions } from './ColliderOptions';
import { colliderManager } from './ColliderManager';
import { ColliderUtils } from './ColliderUtils';
// Owner can be any instance; concrete types are checked at runtime via instanceof

/**
 * ColliderInstance
 *
 * Represents a simple collision primitive attached to a Three.js Object3D.
 * This helper provides basic intersection tests (sphere-sphere, sphere-box,
 * and AABB box-box) in world-space. The implementation purposely uses
 * conservative approximations (AABB) for performance and simplicity.
 */
export class ColliderInstance {
  // Owner of this collider (player, zombie, bullet, etc.). Keep typing
  // minimal to avoid strong coupling between modules. Use `object | null`
  // instead of `any` to satisfy lint rules while preserving runtime checks.
  private _owner: object | null = null;
  get owner(): object | null {
    return this._owner;
  }

  private _id!: string;
  get id(): string {
    return this._id;
  }
  set id(value: string) {
    this._id = value;
  }

  private _mesh!: THREE.Object3D;
  get mesh(): THREE.Object3D {
    return this._mesh;
  }
  set mesh(value: THREE.Object3D) {
    this._mesh = value;
  }

  // Collider default properties
  private _type!: ColliderType;
  get type(): ColliderType {
    return this._type;
  }
  set type(value: ColliderType) {
    this._type = value;
  }

  private _radius: number = 0.5;
  get radius(): number {
    return this._radius;
  }
  set radius(value: number) {
    this._radius = value;
  }

  private _halfSize: THREE.Vector3 = new THREE.Vector3(0.5, 0.5, 0.5);
  get halfSize(): THREE.Vector3 {
    return this._halfSize;
  }
  set halfSize(value: THREE.Vector3) {
    this._halfSize = value;
  }

  private _offset: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  get offset(): THREE.Vector3 {
    return this._offset;
  }
  set offset(value: THREE.Vector3) {
    this._offset = value;
  }

  private _isTrigger: boolean = false;
  get isTrigger(): boolean {
    return this._isTrigger;
  }
  set isTrigger(value: boolean) {
    this._isTrigger = value;
  }

  private _isStatic: boolean = false;
  get isStatic(): boolean {
    return this._isStatic;
  }
  set isStatic(value: boolean) {
    this._isStatic = value;
  }

  private _affectedByGravity: boolean = false;
  get affectedByGravity(): boolean {
    return this._affectedByGravity;
  }
  set affectedByGravity(value: boolean) {
    this._affectedByGravity = value;
  }

  // per-collider vertical velocity used if affectedByGravity is true
  private _vy: number = 0;
  get vy(): number {
    return this._vy;
  }
  set vy(v: number) {
    this._vy = v;
  }

  // optional debug mesh kept as a child of the attached mesh
  private _debugMesh!: THREE.Mesh;
  get debugMesh(): THREE.Mesh | undefined {
    return this._debugMesh;
  }
  set debugMesh(value: THREE.Mesh) {
    this._debugMesh = value;
  }

  constructor(mesh: THREE.Object3D, owner?: object | null, options?: ColliderOptions) {
    this._id = `collider_${colliderManager.nextId}`;
    this._mesh = mesh;
    this._owner = owner ?? null;
    this.type = options?.type ?? ColliderType.SPHERE;
    if (options?.radius !== undefined) this.radius = options.radius;
    if (options?.halfSize) this.halfSize.copy(options.halfSize);
    if (options?.offset) this.offset.copy(options.offset);
    if (options?.isTrigger !== undefined) this._isTrigger = options.isTrigger;
    if (options?.isStatic !== undefined) this._isStatic = options.isStatic;
    if (options?.affectedByGravity !== undefined)
      this._affectedByGravity = options.affectedByGravity;
  }

  /**
   * Return the world-space position of this collider (mesh position + offset).
   */
  public getWorldPosition(): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.mesh.getWorldPosition(p);
    return p.add(this.offset);
  }

  /**
   * Test intersection against another collider. Supports sphere-sphere,
   * sphere-box, and box-box (AABB) tests.
   */
  public intersects(other: ColliderInstance): boolean {
    if (this.type === 'sphere' && other.type === 'sphere') {
      const a = this.getWorldPosition();
      const b = other.getWorldPosition();
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const r = this.radius + other.radius;
      return distSq <= r * r;
    }

    if (this.type === 'sphere' && other.type === 'box') {
      return ColliderUtils.sphereIntersectsBox(this, other);
    }

    if (this.type === 'box' && other.type === 'sphere') {
      return ColliderUtils.sphereIntersectsBox(other, this);
    }

    // box-box intersection (AABB approximation)
    if (this.type === 'box' && other.type === 'box') {
      const aPos = this.getWorldPosition();
      const bPos = other.getWorldPosition();
      const aMin = new THREE.Vector3(
        aPos.x - this.halfSize.x,
        aPos.y - this.halfSize.y,
        aPos.z - this.halfSize.z
      );
      const aMax = new THREE.Vector3(
        aPos.x + this.halfSize.x,
        aPos.y + this.halfSize.y,
        aPos.z + this.halfSize.z
      );
      const bMin = new THREE.Vector3(
        bPos.x - other.halfSize.x,
        bPos.y - other.halfSize.y,
        bPos.z - other.halfSize.z
      );
      const bMax = new THREE.Vector3(
        bPos.x + other.halfSize.x,
        bPos.y + other.halfSize.y,
        bPos.z + other.halfSize.z
      );

      return (
        aMin.x <= bMax.x &&
        aMax.x >= bMin.x &&
        aMin.y <= bMax.y &&
        aMax.y >= bMin.y &&
        aMin.z <= bMax.z &&
        aMax.z >= bMin.z
      );
    }

    // fallback (no intersection)
    return false;
  }
}
