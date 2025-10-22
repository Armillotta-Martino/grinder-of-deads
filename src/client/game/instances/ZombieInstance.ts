import * as THREE from 'three';
import { Zombie } from '../../../shared/types/game';
import { ZombieUI } from '../ui/ZombieUI';
import { Config } from '../config';
import { ColliderInstance } from '../engine/collider/ColliderInstance';
import { colliderManager } from '../engine/collider/ColliderManager';
import { ColliderOptions } from '../engine/collider/ColliderOptions';
import { PlayerInstance } from './PlayerInstance';
import { dbg } from '../../../shared/debug';
import { AudioInstance } from '../engine/audio/AudioInstance';
import { centerOnFloor, loadGLTFAsync, LoadedModel } from '../loaders/ModelLoader';
import { AnimationInstance } from '../engine/AnimationInstance';
// GameEngine import not required here

/**
 * ZombieInstance
 *
 * Wrapper that owns a visual mesh for a Zombie state object. Keeps rendering
 * concerns separate from the game logic and provides a simple updateFromState()
 * method to sync visual transforms.
 */
export class ZombieInstance {
  /** The underlying zombie state object */
  private _zombie: Zombie;

  /** Get the zombie ID */
  get id(): string {
    return this._zombie.id;
  }

  /** Set the zombie position */
  set position(pos: { x: number; y: number; z: number } | THREE.Vector3) {
    // Detect a Vector3-like object by checking numeric x/y/z properties
    const maybe = pos as { x?: unknown; y?: unknown; z?: unknown };
    if (typeof maybe.x === 'number' && typeof maybe.y === 'number' && typeof maybe.z === 'number') {
      this._zombie.position = { x: maybe.x as number, y: maybe.y as number, z: maybe.z as number };
      return;
    }

    // Fallback - assign as-is (TypeScript will help catch invalid usage)
    this._zombie.position = pos as { x: number; y: number; z: number };

    // Update mesh position to follow the Zombie position
    this.mesh.position.set(
      this._zombie.position.x,
      this._zombie.position.y,
      this._zombie.position.z
    );
  }
  /** Get the zombie position */
  get position(): { x: number; y: number; z: number } {
    return this._zombie.position;
  }

  /** Get the zombie health */
  get health(): number {
    return this._zombie.health;
  }
  /** Set the zombie health */
  set health(hp: number) {
    this._zombie.health = hp;
    if (this._zombie.health <= 0) {
      this.isAlive = false;
    }
  }

  /** Get the zombie max health */
  get maxHealth(): number {
    return this._zombie.maxHealth || 0;
  }

  /** Get the zombie damage */
  get damage(): number {
    return this._zombie.damage || 0;
  }

  /** Get whether the zombie is alive */
  get isAlive(): boolean {
    return this._zombie.isAlive;
  }
  /** Set whether the zombie is alive */
  set isAlive(alive: boolean) {
    this._zombie.isAlive = alive;
    // Auto-destroy when marked dead
    if (!alive) {
      this.destroy(this._rootMesh.parent as THREE.Scene);
    }
  }

  /* Physics */

  /** Zombie mesh root */
  private _rootMesh: THREE.Object3D;
  /** Get the zombie mesh */
  get mesh(): THREE.Object3D {
    return this._rootMesh;
  }
  /** Get the zombie visual mesh */
  private _visualMesh: THREE.Object3D;

  /** Zombie geometry */
  private _geometry: THREE.BoxGeometry = Config.ZOMBIE_DEFAULT_GEOMETRY;
  /** Zombie material */
  private _material: THREE.MeshStandardMaterial = Config.ZOMBIE_DEFAULT_MATERIAL;

  /** Zombie collider */
  private _collider?: ColliderInstance;
  /** Get the zombie collider */
  get collider(): ColliderInstance {
    return this._collider!;
  }
  /** Set the zombie collider */
  set collider(col: ColliderInstance) {
    this._collider = col;
  }

  /* UI */

  /** Zombie health bar UI */
  private _hpUI?: ZombieUI;

  /** Current health to detect changes */
  private _health: number;
  /** Previous health to detect changes */
  private _prevHealth: number = 0;
  /** Visibility timeout for health bar */
  private _hpVisibleUntil: number = 0;

  /** Animation helper that owns the mixer and actions */
  private _animations?: AnimationInstance | undefined;

  /** ms between attacks */
  private _attackCooldown: number = 1000;
  /** Last attack time */
  private _lastAttackTime: number = 0;

  /* Audio */

  /** Audio instance for idle loop */
  private _audioIdleLoop: AudioInstance;

  /**
   * Creates a new ZombieInstance
   * @param zombie The zombie data
   * @param scene The scene to add the zombie to
   */
  constructor(zombie: Zombie, scene: THREE.Scene) {
    this._zombie = zombie;
    this._health = zombie.health;
    this._prevHealth = this._health;

    // Create a root object representing the zombie base (feet). Visual mesh
    // is offset so the root y is the ground contact point
    const root = new THREE.Object3D();
    root.position.set(zombie.position.x, zombie.position.y, zombie.position.z);
    root.name = `zombie_${zombie.id}`;

    this._visualMesh = new THREE.Mesh(this._geometry, this._material);
    const params =
      (this._geometry.parameters as { width?: number; height?: number; depth?: number }) ||
      undefined;
    const halfHeight = params && typeof params.height === 'number' ? params.height / 2 : 0.75;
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
    // collider centered on the visible mesh
    const base = Config.ZOMBIE_COLLIDER_OPTIONS;
    const bbox = new THREE.Box3().setFromObject(this._visualMesh);
    const sizeVec = bbox.getSize(new THREE.Vector3());
    const halfSize = new THREE.Vector3(sizeVec.x / 2, sizeVec.y / 2, sizeVec.z / 2);

    const opt: ColliderOptions = {
      ...base,
      halfSize,
      offset: new THREE.Vector3(0, halfHeight, 0),
      affectedByGravity: true,
    } as ColliderOptions;
    this._collider = colliderManager.attach(this._rootMesh, this, opt);

    // Use the ZombieUI helper to create and attach the health bar group
    this._hpUI = new ZombieUI(
      Config.ZOMBIE_UI_BAR_WIDTH,
      Config.ZOMBIE_UI_BAR_HEIGHT,
      Config.ZOMBIE_UI_BAR_DEPTH
    );
    this._hpUI.attachTo(this._rootMesh);

    // Init audio
    this._audioIdleLoop = new AudioInstance(this._zombie.idleSound.url, this, { loop: true, maxDistance: this._zombie.idleSound.maxDistance || 20 });
    this._audioIdleLoop.play().catch((err) => {
      // non-fatal: log audio playback failures
      console.warn('audio play failed', err);
    });

    // Try to load a more detailed zombie model asynchronously. If it succeeds,
    // replace the placeholder with the loaded group. Keep the placeholder in
    // place until the model is ready so colliders remain valid.
    loadGLTFAsync('/models/test/zombie.glb')
      .then((result: LoadedModel) => {
        const { group, gltf, mixer } = result;
        try {
          // Position the loaded group so its feet sit on the floor.
          // We intentionally do NOT call `fitToSize` here so the model
          // keeps the scale exported from Blender (apply transforms in
          // Blender before export to bake in the intended size).
          centerOnFloor(group);

          // Replace the visual placeholder (child of the root) with the loaded
          // group so colliders which are attached to the root remain valid.
          const parent = this._visualMesh.parent;
          if (parent) {
            // preserve local transform of the placeholder
            group.position.copy(this._visualMesh.position);
            group.rotation.copy(this._visualMesh.rotation);
            group.name = this._visualMesh.name;
            parent.add(group);
            parent.remove(this._visualMesh);
          }

          // Use the loaded group as the new visual mesh and store the mixer
          this._visualMesh = group;
          // Create the AnimationInstance wrapper and store it for use
          this._animations = new AnimationInstance(this._rootMesh, gltf, mixer);

          // Re-attach UI to the root (keep UI attached to the entity base)
          if (this._hpUI) {
            this._hpUI.attachTo(this._rootMesh);
          }

          // If the GLTF includes animations, play a sensible default (Idle or first clip)
          try {
            if (gltf && gltf.animations && gltf.animations.length > 0) {
              
              // Log available animation names so developer can choose which to play
              try {
                const names = gltf.animations.map((c) => c.name || '<unnamed>');
                dbg('zombie animations available', names);
              } catch (e) {
                dbg('failed to list zombie animations', e);
              }

              // Play walking or first clip
              const walkingClip = gltf.animations.find((c) => c.name && c.name == "walking");
              if (walkingClip && this._animations) {
                this._animations.playClipByName(walkingClip.name || walkingClip.uuid || 'default', 0);
              }
            }
          } catch (e) {
            // Non-fatal if animations cannot be started
            dbg('zombie animation start failed', e);
          }
        } catch (e) {
          // If anything goes wrong, keep the placeholder and continue.
          console.error('[ZombieInstance] failed to apply loaded model', e);
        }
      })
      .catch((err) => {
        // Keep placeholder on error; log for debugging
        console.warn('[ZombieInstance] model load failed, using placeholder', err);
      });
  }

  /**
   * Update the zombie's visual state from its internal state
   * @param camera The camera to use for UI updates
   */
  public updateFromState(camera?: THREE.Camera): void {
    this.mesh.position.set(this.position.x, this.position.y, this.position.z);

    // Update health bar when the zombie's health changes (delegated to UI helper).
    if (this._hpUI) {
      const now = performance.now();
      const hp = Math.max(0, Math.min(this.health, this.maxHealth || 1));
      const ratio = this.maxHealth && this.maxHealth > 0 ? hp / this.maxHealth : 0;

      // If health decreased, show the bar for 2 seconds
      if (hp < this._prevHealth) {
        this._hpVisibleUntil = now + Config.ZOMBIE_UI_BAR_VISIBLE_DURATION_MS;
      }

      this._hpUI.updateRatio(ratio);
      this._hpUI.setVisible(now <= this._hpVisibleUntil || ratio < 1);
      if (camera) this._hpUI.faceCamera(camera, this.mesh);

      this._prevHealth = hp;
    }
  }
  /**
   * Attack a player instance
   * @param playerInstance The player instance to attack
   */
  public attack(playerInstance: PlayerInstance): void {
    const now = performance.now();
    const last = this._lastAttackTime;
    const attackCooldown = this._attackCooldown;

    if (now - last >= attackCooldown) {
      const damage = this.damage ?? 5;
      this._lastAttackTime = now;

      // Apply damage directly to the PlayerInstance state
      try {
        // reduce health and mark dead if necessary
        const newHealth = Math.max(0, playerInstance.health - damage);
        playerInstance.health = newHealth;
        if (newHealth <= 0) playerInstance.isAlive = false;
      } catch (e) {
        // defensive: ignore if player instance cannot be damaged
      }
    }
  }

  /**
   * Update the zombie's visual state from its internal state
   * @param delta The time delta since the last update
   */
  public update(delta: number): void {
    if (this._animations) this._animations.update(delta);

    // Check for collisions
    this._handleCollisions();
  }

  /**
   * Play an animation clip by name (cross-fades from the current action)
   * @param name The clip name to play (case-insensitive). If not found, plays the first clip.
   * @param fade Seconds to cross-fade (default 0.25)
   */
  public playAnimationByName(name: string, fade: number = 0.25): void {
    if (this._animations) {
      this._animations.playClipByName(name, fade);
    }
  }

  /**
   * Handle collisions with other objects
   */
  private _handleCollisions(): void {
    const colliders = colliderManager.getAll();
    for (const col of colliders) {
      if (!col) continue;
      // Skip self
      if (col.id === this._collider?.id) continue;

      // Use the Collider.intersects() helper for a correct intersection test
      try {
        if (!this._collider) continue;
        if (!this._collider.intersects(col)) continue;
      } catch (e) {
        // If intersects throws for any reason, skip
        continue;
      }

      const owner = col.owner;
      dbg('Zombie attacking player');
      dbg(`Zombie collider ${this._collider?.id} hit collider ${col.id}`);
      dbg(`Collider owner: ${owner}`);
      // If owner is a PlayerInstance (compare at runtime), attack the player
      if (owner && typeof owner === 'object' && owner instanceof PlayerInstance) {
        const pInstance = owner as PlayerInstance;
        if (pInstance.isAlive) this.attack(pInstance);
      }
    }
  }

  /**
   * Clean up resources and remove the zombie from the scene
   * @param scene The scene to remove the zombie from
   */
  public destroy(scene: THREE.Scene): void {
    // Stop idle sound loop
    this._audioIdleLoop?.destroy();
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
    // Remove mesh from scene
    scene.remove(this.mesh);
  }
}
