import * as THREE from 'three';
import { ColliderType } from './ColliderType';
import { ColliderOptions } from './ColliderOptions';
import { colliderManager } from './ColliderManager';
import { ColliderUtils } from './ColliderUtils';
import { Config } from '../../config';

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

  /** Owner of this collider */
  private _owner: object | null = null;
  /** Get the owner of this collider */
  get owner(): object | null {
    return this._owner;
  }

  /**
   * Apply gravity to this collider for the given timestep. Updates the
   * internal vertical velocity and moves the attached mesh accordingly.
   * This method is defensive: it will no-op if the collider is static,
   * isTrigger, or not affected by gravity.
   * @param deltaTime Seconds elapsed since last update
   */
  public applyGravity(deltaTime: number): void {
    if (!this._affectedByGravity) return;
    if (this._isStatic) return;
    if (this._isTrigger) return;

    try {
      // integrate vertical velocity
      let vy = this._gravityVerticalVelocity;
      vy += Config.GRAVITY * deltaTime;
      if (vy < Config.TERMINAL_VELOCITY) vy = Config.TERMINAL_VELOCITY;
      this._gravityVerticalVelocity = vy;

      // apply vertical movement to attached mesh
      const mesh = this._mesh as THREE.Object3D;
      mesh.position.y += vy * deltaTime;

      // clamp to ground
      if (mesh.position.y <= Config.GROUND_Y) {
        mesh.position.y = Config.GROUND_Y;
        this._gravityVerticalVelocity = 0;
      }
    } catch (e) {
      // non-fatal; keep simulation running
    }
  }

  /** ID of this collider */
  private _id!: string;
  /** Get the ID of this collider */
  get id(): string {
    return this._id;
  }
  /** Set the ID of this collider */
  set id(value: string) {
    this._id = value;
  }

  /** Mesh associated with this collider */
  private _mesh!: THREE.Object3D;
  /** Get the mesh associated with this collider */
  get mesh(): THREE.Object3D {
    return this._mesh;
  }
  /** Set the mesh associated with this collider */
  set mesh(value: THREE.Object3D) {
    this._mesh = value;
  }

  /** Type of this collider */
  private _type!: ColliderType;
  /** Get the type of this collider */
  get type(): ColliderType {
    return this._type;
  }
  /** Set the type of this collider */
  set type(value: ColliderType) {
    this._type = value;
  }

  // #region Collider Sphere properties

  /** Radius of this collider (if sphere) */
  private _radius: number = 0.5;
  /** Get the radius of this collider */
  get radius(): number {
    return this._radius;
  }
  /** Set the radius of this collider */
  set radius(value: number) {
    this._radius = value;
  }

  // #endregion

  // #region Collider Box properties

  /** Half-size of this collider (if box) */
  private _halfSize: THREE.Vector3 = new THREE.Vector3(0.5, 0.5, 0.5);
  /** Get the half-size of this collider */
  get halfSize(): THREE.Vector3 {
    return this._halfSize;
  }
  /** Set the half-size of this collider */
  set halfSize(value: THREE.Vector3) {
    this._halfSize = value;
  }

  // #endregion

  /** Offset of this collider */
  private _offset: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  /** Get the offset of this collider */
  get offset(): THREE.Vector3 {
    return this._offset;
  }
  /** Set the offset of this collider */
  set offset(value: THREE.Vector3) {
    this._offset = value;
  }

  /** Is this collider a trigger? */
  private _isTrigger: boolean = false;
  /** Get whether this collider is a trigger */
  get isTrigger(): boolean {
    return this._isTrigger;
  }
  /** Set whether this collider is a trigger */
  set isTrigger(value: boolean) {
    this._isTrigger = value;
  }

  /** Is this collider static (non-movable)? */
  private _isStatic: boolean = false;
  /** Get whether this collider is static */
  get isStatic(): boolean {
    return this._isStatic;
  }
  /** Set whether this collider is static */
  set isStatic(value: boolean) {
    this._isStatic = value;
  }

  /** Is this collider affected by gravity? */
  private _affectedByGravity: boolean = false;
  /** Get whether this collider is affected by gravity */
  get affectedByGravity(): boolean {
    return this._affectedByGravity;
  }
  /** Set whether this collider is affected by gravity */
  set affectedByGravity(value: boolean) {
    this._affectedByGravity = value;
  }

  /** Vertical velocity used for gravity calculations */
  private _gravityVerticalVelocity: number = 0;
  /** Get the vertical velocity used for gravity calculations */
  get gravityVerticalVelocity(): number {
    return this._gravityVerticalVelocity;
  }
  /** Set the vertical velocity used for gravity calculations */
  set gravityVerticalVelocity(v: number) {
    this._gravityVerticalVelocity = v;
  }

  // #region Debug Mesh

  /** Debug mesh for visualizing this collider */
  private _debugMesh!: THREE.Mesh;
  /** Get the debug mesh for visualizing this collider */
  get debugMesh(): THREE.Mesh | undefined {
    return this._debugMesh;
  }
  /** Set the debug mesh for visualizing this collider */
  set debugMesh(value: THREE.Mesh) {
    this._debugMesh = value;
  }

  // #endregion

  /**
   * Create a new collider instance
   * @param mesh The mesh to attach this collider to
   * @param owner The owner of this collider (optional)
   * @param options Collider options (optional)
   */
  constructor(mesh: THREE.Object3D, owner?: object | null, options?: ColliderOptions) {
    this._id = `collider_${colliderManager.nextId}`;
    this._mesh = mesh;
    this._owner = owner ?? null;
    this.type = options?.type ?? ColliderType.SPHERE;
    
    if (options?.radius !== undefined) {
      this.radius = options.radius;
    }
    if (options?.halfSize) {
      this.halfSize.copy(options.halfSize);
    }
    if (options?.offset) {
      this.offset.copy(options.offset);
    }
    if (options?.isTrigger !== undefined) {
      this._isTrigger = options.isTrigger;
    }
    if (options?.isStatic !== undefined) {
      this._isStatic = options.isStatic;
    }
    if (options?.affectedByGravity !== undefined) {
      this._affectedByGravity = options.affectedByGravity;
    }
  }

  /**
   * Return the world-space position of this collider (mesh position + offset)
   * @returns The world-space position of the collider
   */
  public getWorldPosition(): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.mesh.getWorldPosition(p);
    return p.add(this.offset);
  }

  /**
   * Test intersection against another collider. Supports sphere-sphere,
   * sphere-box, and box-box (AABB) tests
   * @param other The other collider to test against
   * @returns True if the colliders intersect, false otherwise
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
