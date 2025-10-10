import * as THREE from 'three';
import { Player } from '../../../shared/types/game';
import { Collider } from '../engine/Collider';
import { WeaponInstance } from './WeaponInstance';
import { WeaponsManager } from '../Weapons';
import { Config } from '../config';

export class PlayerInstance {
  /* General */
  private _player: Player;

  // Single setter: accept either a plain Vector3-like object or THREE.Vector3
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
    this.mesh.position.set(this._player.position.x, this._player.position.y, this._player.position.z);
  }
  get position(): { x: number; y: number; z: number } {
    return this._player.position;
  }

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
    this.mesh.rotation.set(this._player.rotation.x, this._player.rotation.y, this._player.rotation.z);
  }
  get rotation(): { x: number; y: number; z: number } {
    return this._player.rotation;
  }

  set isAlive(alive: boolean) {
    this._player.isAlive = alive;
  }
  get isAlive(): boolean {
    return this._player.isAlive;
  }

  get id(): string {
    return this._player.id;
  }

  get health(): number {
    return this._player.health;
  }
  set health(hp: number) {
    this._player.health = hp;
  }

  /* Weapon */
  private _weaponManager: WeaponsManager = new WeaponsManager();
  get equippedWeapon(): WeaponInstance {
    return this._weaponManager.currentWeapon;
  }
  set equippedWeapon(weapon: WeaponInstance) {
    // Set the current equipped WeaponInstance
    this._weaponManager.currentWeapon = weapon;
    // Set the WeaponState
    this._player.weapon = weapon.state;
  }

  /* Camera */
  private _camera: THREE.PerspectiveCamera = new THREE.PerspectiveCamera(
    Config.PLAYER_CAMERA_FOV,
    window.innerWidth / window.innerHeight,
    Config.PLAYER_CAMERA_NEAR,
    Config.PLAYER_CAMERA_FAR
  );
  get camera(): THREE.PerspectiveCamera {
    return this._camera;
  }
  set camera(cam: THREE.PerspectiveCamera) {
    this._camera = cam;
  }

  private _cameraSensitivity: number = Config.PLAYER_CAMERA_SENSITIVITY;
  get cameraSensitivity(): number {
    return this._cameraSensitivity;
  }
  set cameraSensitivity(value: number) {
    this._cameraSensitivity = value;
  }

  private _cameraDistance: number = Config.PLAYER_CAMERA_DEFAULT_DISTANCE;
  get cameraDistance(): number {
    return this._cameraDistance;
  }
  set cameraDistance(value: number) {
    this._cameraDistance = value;
  }

  private _cameraHeight: number = Config.PLAYER_CAMERA_DEFAULT_HEIGHT;
  get cameraHeight(): number {
    return this._cameraHeight;
  }
  set cameraHeight(value: number) {
    this._cameraHeight = value;
  }

  /* Physics */
  private _collider?: Collider;
  get collider(): Collider {
    return this._collider!;
  }
  set collider(col: Collider) {
    this._collider = col;
  }

  private _mesh: THREE.Mesh;
  get mesh(): THREE.Mesh {
    return this._mesh;
  }
  set mesh(m: THREE.Mesh) {
    this._mesh = m;
  }

  private _geometry: THREE.BoxGeometry = Config.PLAYER_DEFAULT_GEOMETRY;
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

    this._mesh = new THREE.Mesh(this._geometry, this._material);
    this._mesh.position.set(player.position.x, player.position.y, player.position.z);
    this._mesh.name = `player_${player.id}`;
    this._mesh.castShadow = true;
    this._mesh.receiveShadow = true;

    scene.add(this.mesh);
  }

  /**
   * Sync the mesh transform with the authoritative Player state.
   */
  public updateFromState(): void {
    this.mesh.position.set(this._player.position.x, this._player.position.y, this._player.position.z);
    this.mesh.rotation.set(this._player.rotation.x, this._player.rotation.y, this._player.rotation.z);
  }

  /**
   * Compatibility helper used by collider manager and callers that expect a getMesh() method.
   */
  public getMesh(): THREE.Mesh {
    return this.mesh;
  }

  /**
   * Remove mesh from the provided scene and free visual resources.
   */
  public destroy(scene: THREE.Scene): void {
    scene.remove(this.mesh);
  }
}
