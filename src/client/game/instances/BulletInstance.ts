import * as THREE from 'three';
import { ColliderInstance } from '../engine/collider/ColliderInstance';
import { colliderManager } from '../engine/collider/ColliderManager';
import { ColliderOptions } from '../engine/collider/ColliderOptions';
import { Config } from '../config';
import { Vector3 } from '../../../shared/types/game';
import { GameEngine } from '../engine/GameEngine';
import { WeaponInstance } from './WeaponInstance';
import { ZombieInstance } from './ZombieInstance';
import { PlayerInstance } from './PlayerInstance';

/**
 * Bullet instance in the game world
 */
export class BulletInstance {
  // Static debug group shared across bullets. This allows bullets to add
  // transient debug meshes without depending on GameEngine state.

  /** Debug group for bullet instances */
  private static _debugGroup?: THREE.Group;
  /** Debug flag for bullet instances */
  private static _debugEnabled: boolean = false;
  /**
   * Enable or disable bullet debug visuals at runtime
   * @param enabled
   */
  public static setDebugEnabled(enabled: boolean) {
    BulletInstance._debugEnabled = enabled;
    if (BulletInstance._debugGroup) BulletInstance._debugGroup.visible = enabled;
  }

  /**
   * Initialize the shared debug group (call once during app startup or when
   * the first bullet is created). This attaches the group to the provided
   * scene so debug meshes are rendered
   * @param scene
   */
  public static initDebugGroup(scene: THREE.Scene) {
    if (!BulletInstance._debugGroup) {
      BulletInstance._debugGroup = new THREE.Group();
      BulletInstance._debugGroup.name = 'bullet_debug_group';
      BulletInstance._debugGroup.visible = BulletInstance._debugEnabled;
      scene.add(BulletInstance._debugGroup);
    }
  }

  /** Bullet mesh object */
  private _mesh: THREE.Object3D;
  /** Get the bullet mesh object */
  get mesh(): THREE.Object3D {
    return this._mesh;
  } /** Set the bullet mesh object */
  set mesh(value: THREE.Object3D) {
    this._mesh = value;
  }

  /** Bullet start position */
  private _startPosition: Vector3;
  /** Bullet current position */
  private _position: Vector3;
  /** Get the bullet current position */
  get position(): Vector3 {
    return this._position;
  }
  /** Set the bullet current position */
  set position(p: Vector3) {
    this._position = p;
    this.mesh.position.set(p.x, p.y, p.z);
  }

  /** Bullet collider */
  private _collider?: ColliderInstance;
  /** Get the bullet collider */
  get collider(): ColliderInstance {
    return this._collider!;
  }
  /** Set the bullet collider */
  set collider(col: ColliderInstance) {
    this._collider = col;
  }

  /** Weapon reference that fired the bullet */
  private _weaponRef: WeaponInstance;
  /** Owner of this bullet (e.g. PlayerInstance) to avoid friendly/self collisions */
  private _owner: object;

  /** Bullet material */
  private _material = Config.BULLET_MATERIAL;

  /** Bullet direction (unit vector on XZ plane). If set, bullet moves along this vector and Y is kept constant. */
  private _direction: THREE.Vector3;

  /* Constructor */
  constructor(
    scene: THREE.Scene,
    position: Vector3 = { x: 0, y: 0, z: 0 },
    size: number,
    weaponRef: WeaponInstance,
    direction: THREE.Vector3,
    owner: object
  ) {
    this._position = position;
    this._weaponRef = weaponRef;
    // store a normalized horizontal direction (flattened to XZ plane) if provided
    this._direction = new THREE.Vector3(direction.x, 0, direction.z).normalize();
    // Set the start position for range calculations
    this._startPosition = position;
    this._owner = owner;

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
    // If we have an owner, ensure the collider.owner remains the owner (collider manager sets our instance as owner)
    if (this._collider && this._owner) {
      // collider.owner currently uses `any` internally; perform a guarded assignment
      try {
        (this._collider as unknown as { owner?: object })['owner'] = this._owner;
      } catch (e) {
        // ignore if assignment fails (non-critical)
      }
    }

    // Register with game engine so it gets updated each frame
    const ge = GameEngine.getInstance();
    ge.addBullet(this);
  }

  /**
   * Update the bullet's position and handle any necessary logic
   * @param deltaTime The time elapsed since the last update, in seconds
   */
  public update(deltaTime: number): void {
    // Move the bullet forward
    this._updateBulletPosition(deltaTime);

    // Check collision with each alive zombie
    this._handleCollisions();
  }

  /**
   * Update the bullet's position based on its speed and direction
   * @param deltaTime The time elapsed since the last update, in seconds
   */
  private _updateBulletPosition(deltaTime: number): void {
    // Move the bullet forward based on its speed and direction.
    const speed = this._weaponRef.projectileSpeed;
    const distance = speed * deltaTime;

    if (this._direction) {
      // move along the stored horizontal direction while keeping Y constant
      const dx = this._direction.x * distance;
      const dz = this._direction.z * distance;
      this.mesh.position.x += dx;
      this.mesh.position.z += dz;
      // keep Y at the initial spawn height
      if (this._startPosition && typeof this._startPosition.y === 'number') {
        this.mesh.position.y = this._startPosition.y;
      }
    } else {
      // fallback: move along local -Z as before
      this.mesh.translateZ(-distance);
    }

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

    // If bullet debug is enabled, spawn a tiny debug point at this position
    try {
      if (BulletInstance._debugEnabled) {
        const wp = new THREE.Vector3();
        this.mesh.getWorldPosition(wp);
        const dbgGeo = new THREE.SphereGeometry(0.02, 6, 6);
        const dbgMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
        const dbgMesh = new THREE.Mesh(dbgGeo, dbgMat);
        dbgMesh.position.copy(wp);
        dbgMesh.frustumCulled = false;
        BulletInstance.addDebugPoint(dbgMesh);
        // schedule removal after 10s
        setTimeout(() => {
          try {
            BulletInstance.removeDebugPoint(dbgMesh);
          } catch (e) {
            // ignore
          }
        }, 10000);
      }
    } catch (e) {
      // ignore
    }
  }

  /**
   * Handle collisions with other objects
   * @returns void
   */
  private _handleCollisions(): void {
    const colliders = colliderManager.getAll();
    for (const col of colliders) {
      if (!col) continue;
      // Skip self
      if (col.id === this._collider?.id) continue;
      // If collider belongs to our owner, ignore to avoid self-hit
      try {
        if (this._owner && col.owner === this._owner) continue;
      } catch (e) {
        // ignore owner checks if not accessible
      }
      // Use robust collider intersection test
      try {
        if (!this._collider) continue;
        if (!this._collider.intersects(col)) continue;
      } catch (e) {
        continue;
      }

      const owner = col.owner;
      if (owner && typeof owner === 'object' && owner instanceof ZombieInstance) {
        const zombieInstance = owner as ZombieInstance;
        if (zombieInstance && zombieInstance.isAlive) {
          // Apply damage to the zombie
          const damage = this._weaponRef.calculateDamage();
          zombieInstance.health = Math.max(0, zombieInstance.health - damage);

          // Sync authoritative-ish GameState so UI and player stats reflect the kill
          try {
            const ge = GameEngine.getInstance();
            const gs = ge.gameState;

            // Update zombie state in gameState if present
            const zState = gs.zombies.find((z) => z.id === zombieInstance.id);
            if (zState) {
              zState.health = zombieInstance.health;
              if (!zombieInstance.isAlive) {
                zState.isAlive = false;
                gs.totalKills = (gs.totalKills || 0) + 1;

                // Award killer (owner) rewards when present
                if (this._owner && this._owner instanceof PlayerInstance) {
                  const pInst = this._owner as PlayerInstance;
                  const playerState = gs.players.find((p) => p.id === pInst.id);
                  if (playerState) {
                    playerState.kills =
                      (playerState.kills || 0) + Config.ONE_ZOMBIE_KILL_SCORE_INCREMENT;
                    playerState.xp = (playerState.xp || 0) + Config.ONE_ZOMBIE_KILL_XP_INCREMENT;
                    playerState.coins =
                      (playerState.coins || 0) + Config.ONE_ZOMBIE_KILL_COIN_INCREMENT;
                    playerState.damageDealt = (playerState.damageDealt || 0) + damage;
                  }
                }
              } else {
                // record partial damage done
                if (this._owner && this._owner instanceof PlayerInstance) {
                  const pInst = this._owner as PlayerInstance;
                  const playerState = gs.players.find((p) => p.id === pInst.id);
                  if (playerState)
                    playerState.damageDealt = (playerState.damageDealt || 0) + damage;
                }
              }
            }
          } catch (e) {
            // non-fatal if syncing fails
          }
        }
      }

      // Destroy bullet after any hit
      this.destroy();
      return;
    }
  }

  /**
   * Destroy the bullet instance and clean up resources
   */
  public destroy(): void {
    // Remove bullet mesh from scene
    this._mesh.parent?.remove(this._mesh);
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

    // Remove from game engine management
    const ge = GameEngine.getInstance();
    ge.removeBullet(this);
  }

    /**
   * Add a transient debug object to the shared debug group.
   * @param obj The debug object to add
   * @returns The added debug object
   */
  public static addDebugPoint(obj: THREE.Object3D) {
    if (!BulletInstance._debugGroup) return;
    BulletInstance._debugGroup.add(obj);
  }

  /**
   * Remove a transient debug object from the shared debug group.
   * @param obj The debug object to remove
   * @returns The removed debug object
   */
  public static removeDebugPoint(obj: THREE.Object3D) {
    if (!BulletInstance._debugGroup) return;
    BulletInstance._debugGroup.remove(obj);
  }
}
