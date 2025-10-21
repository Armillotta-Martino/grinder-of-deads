import * as THREE from 'three';
import { Player } from '../../../shared/types/game';
import { ColliderInstance } from '../engine/collider/ColliderInstance';
import { colliderManager } from '../engine/collider/ColliderManager';
import { ColliderOptions } from '../engine/collider/ColliderOptions';
import { ColliderType } from '../engine/collider/ColliderType';
import { WeaponInstance } from './WeaponInstance';
import { WeaponsManager } from '../engine/weapon/WeaponManager';
import { Config } from '../config';

/**
 * PlayerInstance
 *
 * Runtime wrapper for a Player entity. Keeps mutable state (position, health, etc.)
 */
export class PlayerInstance {
  /** Player data */
  private _player: Player;

  /** Set the player position */
  set position(pos: { x: number; y: number; z: number } | THREE.Vector3) {
    // Detect a Vector3-like object by checking numeric x/y/z properties
    const maybe = pos as { x?: unknown; y?: unknown; z?: unknown };
    if (typeof maybe.x === 'number' && typeof maybe.y === 'number' && typeof maybe.z === 'number') {
      this._player.position = { x: maybe.x as number, y: maybe.y as number, z: maybe.z as number };
      return;
    }

    // Fallback - assign as-is (TypeScript will help catch invalid usage)
    this._player.position = pos as { x: number; y: number; z: number };

    // Update mesh position to follow the Player position
    this.mesh.position.set(
      this._player.position.x,
      this._player.position.y,
      this._player.position.z
    );
  }
  /** Get the player position */
  get position(): { x: number; y: number; z: number } {
    return this._player.position;
  }

  /** Set the player rotation */
  set rotation(rot: { x: number; y: number; z: number } | THREE.Vector3) {
    // Detect a Vector3-like object by checking numeric x/y/z properties
    const maybe = rot as { x?: unknown; y?: unknown; z?: unknown };
    if (typeof maybe.x === 'number' && typeof maybe.y === 'number' && typeof maybe.z === 'number') {
      this._player.rotation = { x: maybe.x as number, y: maybe.y as number, z: maybe.z as number };
      return;
    }

    // Fallback - assign as-is (TypeScript will help catch invalid usage)
    this._player.rotation = rot as { x: number; y: number; z: number };

    // Update mesh rotation to follow the Player rotation
    this.mesh.rotation.set(
      this._player.rotation.x,
      this._player.rotation.y,
      this._player.rotation.z
    );
  }
  /** Get the player rotation */
  get rotation(): { x: number; y: number; z: number } {
    return this._player.rotation;
  }

  /** Get the player size */
  get size(): { x: number; y: number; z: number } {
    const bbox = new THREE.Box3().setFromObject(this._visualMesh);
    const sizeVec = bbox.getSize(new THREE.Vector3());
    return { x: sizeVec.x, y: sizeVec.y, z: sizeVec.z };
  }

  /** Set the player alive state */
  set isAlive(alive: boolean) {
    this._player.isAlive = alive;
  }
  /** Get the player alive state */
  get isAlive(): boolean {
    return this._player.isAlive;
  }

  /** Get the player ID */
  get id(): string {
    return this._player.id;
  }

  /** Get the player health */
  get health(): number {
    return this._player.health;
  }
  /** Set the player health */
  set health(hp: number) {
    this._player.health = hp;
  }

  /** Weapon manager */
  private _weaponManager: WeaponsManager = new WeaponsManager();
  /** Get the currently equipped weapon */
  get equippedWeapon(): WeaponInstance {
    return this._weaponManager.currentWeapon;
  }
  /** Set the currently equipped weapon */
  set equippedWeapon(weapon: WeaponInstance) {
    // Set the current equipped WeaponInstance
    this._weaponManager.currentWeapon = weapon;
    // Set the WeaponState
    this._player.weapon = weapon.state;
  }

  /** Player camera */
  private _camera: THREE.PerspectiveCamera = new THREE.PerspectiveCamera(
    Config.PLAYER_CAMERA_FOV,
    window.innerWidth / window.innerHeight,
    Config.PLAYER_CAMERA_NEAR,
    Config.PLAYER_CAMERA_FAR
  );
  /** Get the player camera */
  get camera(): THREE.PerspectiveCamera {
    return this._camera;
  }

  /** Player camera sensitivity */
  private _cameraSensitivity: number = Config.PLAYER_CAMERA_SENSITIVITY;
  /** Get the player camera sensitivity */
  get cameraSensitivity(): number {
    return this._cameraSensitivity;
  }
  /** Set the player camera sensitivity */
  set cameraSensitivity(value: number) {
    this._cameraSensitivity = value;
  }

  /** Player camera distance */
  private _cameraDistance: number = Config.PLAYER_CAMERA_DEFAULT_DISTANCE;
  /** Get the player camera distance */
  get cameraDistance(): number {
    return this._cameraDistance;
  }
  /** Set the player camera distance */
  set cameraDistance(value: number) {
    this._cameraDistance = value;
  }

  /** Player camera height */
  private _cameraHeight: number = Config.PLAYER_CAMERA_DEFAULT_HEIGHT;
  /** Get the player camera height */
  get cameraHeight(): number {
    return this._cameraHeight;
  }
  /** Set the player camera height */
  set cameraHeight(value: number) {
    this._cameraHeight = value;
  }

  /** Player collider */
  private _collider!: ColliderInstance;
  /** Get the player collider */
  get collider(): ColliderInstance {
    return this._collider!;
  }

  /** Root mesh */
  private _rootMesh: THREE.Object3D;
  /** Get the player mesh */
  get mesh(): THREE.Object3D {
    return this._rootMesh;
  }

  /** Player visual mesh */
  private _visualMesh: THREE.Object3D;

  /** Player geometry */
  private _geometry: THREE.BoxGeometry = Config.PLAYER_DEFAULT_GEOMETRY;
  /** Player material */
  private _material: THREE.MeshStandardMaterial = Config.PLAYER_DEFAULT_MATERIAL;

  /**
   * Constructor
   * @param player Player info
   * @param scene Scene to add the player mesh to
   */
  constructor(player: Player, scene: THREE.Scene) {
    this._player = player;
    // Set the first weapon
    this.equippedWeapon = this._weaponManager.currentWeapon;

    // Create a root object that represents the entity's base (feet). The
    // visible mesh is a child offset upward by half the visual height so that
    // the root.position.y represents the entity's ground/foot Y coordinate.
    const root = new THREE.Object3D();
    root.position.set(player.position.x, player.position.y, player.position.z);
    root.name = `player_${player.id}`;

    // Visual mesh is centered on the root and offset up by half the geometry height
    this._visualMesh = new THREE.Mesh(this._geometry, this._material);
    // Try to read height from geometry parameters (BoxGeometry stores height).
    // Use a safe typed access and reasonable fallback (1.0) to avoid `any`.
    const params = this._geometry.parameters as
      | { width?: number; height?: number; depth?: number }
      | undefined;
    const halfHeight = params && typeof params.height === 'number' ? params.height / 2 : 1.0;
    this._visualMesh.position.set(0, halfHeight, 0);
    this._visualMesh.castShadow = true;
    this._visualMesh.receiveShadow = true;
    root.add(this._visualMesh);

    this._rootMesh = root;
    scene.add(this._rootMesh);

    // Attach a collider to the root (base) object and mark it affected by gravity.
    // We compute the collider half-size from the visual bounding box, and then
    // compute a world-space offset from the root to the visual's center so that
    // placing the collider on the root (which is moved by gravity) keeps the
    // collider centered on the visible mesh.
    const base = Config.PLAYER_COLLIDER_OPTIONS;
    const bbox = new THREE.Box3().setFromObject(this._visualMesh);
    const sizeVec = bbox.getSize(new THREE.Vector3());
    const halfSize = new THREE.Vector3(
      sizeVec.x / 2,
      sizeVec.y / 2,
      sizeVec.z / 2
    );

    // Set collider offset to center on visual mesh
    const opt: ColliderOptions = {
      ...base,
      type: ColliderType.BOX,
      halfSize,
      offset: new THREE.Vector3(0, halfHeight, 0),
      affectedByGravity: true,
    } as ColliderOptions;

    // Attach collider to the root so gravity moves the root (feet) while the
    // collider remains centered on the visual via the stored offset.
    this._collider = colliderManager.attach(root, this, opt);

    // Try to load a more detailed player model asynchronously. If it succeeds,
    // replace the placeholder with the loaded group. Keep the placeholder in
    // place until the model is ready so colliders remain valid.
    /*loadGLTFAsync('/models/test/player.glb')
      .then(({ group, mixer }) => {
        try {
          // Position and scale the loaded group to match expectations
          centerOnFloor(group);
          fitToSize(group, 1);

          // Replace placeholder in the scene
          const parent = placeholder.parent;
          if (parent) {
            // preserve world transform of placeholder
            group.position.copy(placeholder.position);
            group.rotation.copy(placeholder.rotation);
            group.name = placeholder.name;
            parent.add(group);
            parent.remove(placeholder);
          }

          this._mesh = group;
          this._mixer = mixer;
        } catch (e) {
          // If anything goes wrong, keep the placeholder and continue.
          console.error('[PlayerInstance] failed to apply loaded model', e);
        }
      })
      .catch((err) => {
        // Keep placeholder on error; log for debugging
        console.warn('[PlayerInstance] model load failed, using placeholder', err);
      });*/
  }

  /**
   * Update the mesh transform to match the player state
   */
  public updateFromState(): void {
    this.mesh.position.set(
      this._player.position.x,
      this._player.position.y,
      this._player.position.z
    );
    this.mesh.rotation.set(
      this._player.rotation.x,
      this._player.rotation.y,
      this._player.rotation.z
    );
  }

  /**
   * Remove mesh from the provided scene and free visual resources.
   */
  public destroy(scene: THREE.Scene): void {
    try {
      // remove collider if attached
      if (this._collider) {
        colliderManager.removeById(this._collider.id);
      } else {
        // fallback: remove by mesh reference
        colliderManager.removeByMesh(this.mesh);
      }
    } catch (e) {
      // ignore
    }
    scene.remove(this.mesh);
  }
}
