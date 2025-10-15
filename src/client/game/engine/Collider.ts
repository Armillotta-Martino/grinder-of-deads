import * as THREE from 'three';
// Owner can be any instance; concrete types are checked at runtime via instanceof

/**
 * Collider types supported by the lightweight collision helper.
 * 'sphere' uses a world-space radius, 'box' uses an axis-aligned half-size.
 */
export enum ColliderType {
  SPHERE = 'sphere',
  BOX = 'box',
}

// Shared options used when attaching/creating colliders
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
  intersects(other: Collider): boolean;
}

let _idCounter = 1;

/**
 * Collider
 *
 * Represents a simple collision primitive attached to a Three.js Object3D.
 * This helper provides basic intersection tests (sphere-sphere, sphere-box,
 * and AABB box-box) in world-space. The implementation purposely uses
 * conservative approximations (AABB) for performance and simplicity.
 */
export class Collider {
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
    this._id = `collider_${_idCounter++}`;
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
  public intersects(other: Collider): boolean {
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
      return sphereIntersectsBox(this, other);
    }

    if (this.type === 'box' && other.type === 'sphere') {
      return sphereIntersectsBox(other, this);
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

// Helper: sphere vs AABB (box) intersection in world-space
function sphereIntersectsBox(sphere: Collider, box: Collider): boolean {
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

/**
 * ColliderManager
 *
 * Central registry that maintains colliders attached to scene objects. Provides
 * helpers to attach/detach colliders and a debug rendering toggle.
 */
export class ColliderManager {
  private _colliders: Map<string, Collider> = new Map();

  private _debugEnabled: boolean = false;
  get debugEnabled(): boolean {
    return this._debugEnabled;
  }

  public setDebug(enabled: boolean): void {
    this._debugEnabled = enabled;
    // For all registered colliders, ensure a debug mesh exists when enabling
    // debug mode, and toggle visibility accordingly.
    for (const c of this._colliders.values()) {
      try {
        if (enabled && !c.debugMesh) {
          // create and store debug mesh
          const dm = this._createDebugMesh(c);
          c.debugMesh = dm;
        }
        if (c.debugMesh) {
          (c.debugMesh as THREE.Mesh).visible = enabled;
        }
      } catch (e) {
        // non-fatal; skip problematic collider
        // (don't rethrow to avoid breaking debug toggling)
      }
    }
  }

  // Attach a collider to a mesh and auto-register it; returns the collider
  public attach(mesh: THREE.Object3D, owner?: object | null, options?: ColliderOptions): Collider {
    const collider = new Collider(mesh, owner, options);
    this.add(collider);
    if (options?.debug || this._debugEnabled) {
      const debugMesh = this._createDebugMesh(collider);
      // store reference
      collider.debugMesh = debugMesh;
    }

    // NOTE: automatic cleanup is not hooked here to avoid overriding Object3D.remove.
    // Call colliderManager.removeByMesh(mesh) when you remove the mesh from the scene.

    return collider;
  }

  private _createDebugMesh(collider: Collider): THREE.Mesh {
    let mesh: THREE.Mesh;
    if (collider.type === 'sphere') {
      const geo = new THREE.SphereGeometry(collider.radius, 8, 8);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff0000, wireframe: true });
      mesh = new THREE.Mesh(geo, mat);
      // Position debug mesh using collider offset so it matches computed center
      mesh.position.copy(collider.offset);
      collider.mesh.add(mesh);
    } else {
      const geo = new THREE.BoxGeometry(
        collider.halfSize.x * 2,
        collider.halfSize.y * 2,
        collider.halfSize.z * 2
      );
      const mat = new THREE.MeshBasicMaterial({ color: 0x00ff00, wireframe: true });
      mesh = new THREE.Mesh(geo, mat);
      // Position debug mesh using collider offset so it matches computed center
      mesh.position.copy(collider.offset);
      collider.mesh.add(mesh);
    }
    mesh.visible = this._debugEnabled;
    return mesh;
  }

  public add(collider: Collider): void {
    this._colliders.set(collider.id, collider);
  }

  public removeById(id: string): void {
    this._colliders.delete(id);
  }

  public removeByMesh(mesh: THREE.Object3D): void {
    for (const [id, c] of this._colliders.entries()) {
      if (c.mesh === mesh) {
        this._colliders.delete(id);
        return;
      }
    }
  }

  public getById(id: string): Collider | undefined {
    return this._colliders.get(id);
  }

  public getByMesh(mesh: THREE.Object3D): Collider | undefined {
    for (const c of this._colliders.values()) {
      if (c.mesh === mesh) return c;
    }
    return undefined;
  }

  public getAll(): Collider[] {
    return Array.from(this._colliders.values());
  }
}

// Export a default manager for convenience
export const colliderManager = new ColliderManager();
