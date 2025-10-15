import * as THREE from 'three';
import { Collider, colliderManager, ColliderOptions } from '../engine/Collider';
import { Config } from '../config';
import { Vector3 } from '../../../shared/types/game';
import { GameEngine } from '../engine/GameEngine';
import { WeaponInstance } from './WeaponInstance';
import { ZombieInstance } from './ZombieInstance';

export class BulletInstance {
  private _mesh: THREE.Object3D;
  get mesh(): THREE.Object3D {
    return this._mesh;
  }
  set mesh(value: THREE.Object3D) {
    this._mesh = value;
  }

  private _startPosition: Vector3;
  private _position: Vector3;
  get position(): Vector3 {
    return this._position;
  }
  set position(p: Vector3) {
    this._position = p;
    this.mesh.position.set(p.x, p.y, p.z);
  }

  private _collider?: Collider;
  get collider(): Collider {
    return this._collider!;
  }
  set collider(col: Collider) {
    this._collider = col;
  }

  /**
   * Weapon reference that fired the bullet
   */
  private _weaponRef: WeaponInstance;

  private _material = Config.BULLET_MATERIAL;
  // Optional mixer if model includes animations (unused)

  /* Constructor */
  constructor(
    scene: THREE.Scene,
    position: Vector3 = { x: 0, y: 0, z: 0 },
    size: number,
    weaponRef: WeaponInstance
  ) {
    this._position = position;
    this._weaponRef = weaponRef;

    // Set the start position for range calculations
    this._startPosition = position;

    // Bullet dimensions are uniform; use x component
    const _geometry = new THREE.SphereGeometry(size);

    // Create a simple placeholder mesh synchronously so callers can attach colliders
    const placeholder = new THREE.Mesh(_geometry, this._material);
    placeholder.position.set(this._position.x, this._position.y, this._position.z);
    placeholder.name = `bullet_instance`;
    placeholder.castShadow = true;
    placeholder.receiveShadow = true;
    this._mesh = placeholder;
    scene.add(this._mesh);

    // Attach a collider to the bullet mesh
    this._collider = colliderManager.attach(this._mesh, this, { radius: size } as ColliderOptions);

    // Register with game engine so it gets updated each frame
    const ge = GameEngine.getInstance();
    ge.addBullet(this);
  }

  public update(deltaTime: number): void {
    // Move the bullet forward
    this._updateBulletPosition(deltaTime);

    // Check collision with each alive zombie
    this._handleBulletCollisions();
  }

  private _updateBulletPosition(deltaTime: number): void {
    // Move the bullet forward based on its speed and direction
    const speed = this._weaponRef.projectileSpeed;
    const distance = speed * deltaTime;
    this.mesh.translateZ(-distance);

    // Update position property
    const pos = this.mesh.position;
    this.position = { x: pos.x, y: pos.y, z: pos.z };

    // Remove bullet if it goes out of bounds or exceeds range
    const traveledDistance = Math.sqrt(
      Math.pow(this.position.x - this._startPosition.x, 2) +
        Math.pow(this.position.y - this._startPosition.y, 2) +
        Math.pow(this.position.z - this._startPosition.z, 2)
    );
    if (traveledDistance > this._weaponRef.range) {
      // Remove bullet mesh from scene
      this._mesh.parent?.remove(this._mesh);
      // Remove collider
      if (this._collider) {
        colliderManager.removeById(this._collider.id);
      }
    }
  }

  private _handleBulletCollisions(): void {
    const colliders = colliderManager.getAll();
    for (const col of colliders) {
      if (!col) continue;
      // Skip self
      if (col.id === this._collider?.id) continue;

      const worldPos = col.getWorldPosition();
      const dx = this.position.x - worldPos.x;
      const dz = this.position.z - worldPos.z;
      const distance = Math.sqrt(dx * dx + dz * dz);

      // simple proximity check; radius threshold can be adjusted if needed
      if (distance >= 1) continue;

      switch (col.owner)
      {
        case ZombieInstance:
          {
            const zInstance = col.owner as ZombieInstance;
            const z = zInstance.zombie;
            if (z && z.isAlive) {
              // Get the damage from the weapon that fired the bullet
              const damage = this._weaponRef.calculateDamage();
              // Apply damage to the zombie
              z.health = Math.max(0, z.health - damage);
              // If health drops to zero or below, mark as dead
              if (z.health <= 0) z.isAlive = false;
            }
          }
          break;
      }

      // If we hit anything else, simply destroy the bullet
      this.destroy();
      return;
    }
  }

  public destroy(): void {
    // Remove bullet mesh from scene
    this._mesh.parent?.remove(this._mesh);
    // Remove collider
    if (this._collider) {
      colliderManager.removeById(this._collider.id);
    }

    // Remove from game engine management
    const ge = GameEngine.getInstance();
    ge.removeBullet(this);
  }
}
