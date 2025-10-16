import * as THREE from 'three';
import { Zombie } from '../../../shared/types/game';
import { ZombieUI } from '../ui/ZombieUI';
import { Config } from '../config';
import { Collider, colliderManager, ColliderOptions } from '../engine/Collider';
import { PlayerInstance } from './PlayerInstance';
import { dbg } from '../../../shared/debug';
import { AudioManager } from '../audio/AudioManager';
// GameEngine import not required here

/**
 * ZombieInstance
 *
 * Wrapper that owns a visual mesh for a Zombie state object. Keeps rendering
 * concerns separate from the game logic and provides a simple updateFromState()
 * method to sync visual transforms.
 */
export class ZombieInstance {
  private _zombie: Zombie;

  get id(): string {
    return this._zombie.id;
  }

  // Single setter: accept either a plain Vector3-like object or THREE.Vector3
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
  get position(): { x: number; y: number; z: number } {
    return this._zombie.position;
  }

  get health(): number {
    return this._zombie.health;
  }
  set health(hp: number) {
    this._zombie.health = hp;
    if (this._zombie.health <= 0) {
      this.isAlive = false;
    }
  }

  get maxHealth(): number {
    return this._zombie.maxHealth || 0;
  }

  get damage(): number {
    return this._zombie.damage || 0;
  }

  get isAlive(): boolean {
    return this._zombie.isAlive;
  }
  set isAlive(alive: boolean) {
    this._zombie.isAlive = alive;
    // Auto-destroy when marked dead
    if (!alive) {
      this.destroy(this._rootMesh.parent as THREE.Scene);
    }
  }

  /* Physics */
  private _rootMesh: THREE.Object3D;
  get mesh(): THREE.Object3D {
    return this._rootMesh;
  }
  private _visualMesh: THREE.Object3D;

  private _geometry: THREE.BoxGeometry = Config.ZOMBIE_DEFAULT_GEOMETRY;
  private _material: THREE.MeshStandardMaterial = Config.ZOMBIE_DEFAULT_MATERIAL;

  private _collider?: Collider;
  get collider(): Collider {
    return this._collider!;
  }
  set collider(col: Collider) {
    this._collider = col;
  }

  /* UI */
  private _hpUI?: ZombieUI;

  // Current health to detect changes
  private _health: number;
  // Previous health to detect changes
  private _prevHealth: number = 0;
  // Visibility timeout for health bar
  private _hpVisibleUntil: number = 0;

  // Optional mixer for animated models
  private _mixer?: THREE.AnimationMixer | undefined;

  // ms between attacks
  private _attackCooldown: number = 1000;
  private _lastAttackTime: number = 0;

  // Gravity is handled by collider-based gravity; per-collider vy is stored on Collider.

  constructor(zombie: Zombie, scene: THREE.Scene) {
    this._zombie = zombie;
    this._health = zombie.health;
    this._prevHealth = this._health;

    // Create a root object representing the zombie base (feet). Visual mesh
    // is offset so the root y is the ground contact point.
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
    // collider centered on the visible mesh.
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

    // Start to play idle sound loop
    //this._playIdleSoundLoop();

    // Try to load a more detailed zombie model asynchronously. If it succeeds,
    // replace the placeholder with the loaded group. Keep the placeholder in
    // place until the model is ready so colliders remain valid.
    /*loadGLTFAsync('/models/test/zombie.glb')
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

          // Re-attach UI to the new group
          if (this._hpUI) {
            this._hpUI.attachTo(this._mesh);
          }
        } catch (e) {
          // If anything goes wrong, keep the placeholder and continue.
          console.error('[ZombieInstance] failed to apply loaded model', e);
        }
      })
      .catch((err) => {
        // Keep placeholder on error; log for debugging
        console.warn('[ZombieInstance] model load failed, using placeholder', err);
      });*/
  }

  /**
   * Sync visual transform with the authoritative zombie state.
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

  public destroy(scene: THREE.Scene): void {
    // Stop idle sound loop
    this._stopIdleSoundLoop();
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

  /**
   * Sounds
   */

  private _playIdleSoundLoop(): void {
  const idleSound = this._zombie.idleSound;
    const idleSoundVolume = this._zombie.idleSoundVolume;
    // AudioManager.playUrl will load/cache/play and fallback to synth if necessary
    void AudioManager.getInstance().playLoopAt(idleSound, {
      // pass the live mesh so AudioManager can read .position each frame
      pos: this.mesh,
      maxDistance: 20,
      // omit curve to use default
      volume: Math.max(0, Math.min(100, Math.floor((idleSoundVolume ?? 1) * 100))),
    });
  }

  private _stopIdleSoundLoop(): void {
    const idleSound = this._zombie.idleSound;
  // use a type-assertion to avoid linter type mismatch warnings while keeping runtime behavior
  void (AudioManager.getInstance() as unknown as { stopLoop: (s: string) => void }).stopLoop(idleSound);
  }

  /**
   * Compatibility helper: return the underlying mesh.
   */
  public getMesh(): THREE.Object3D {
    return this.mesh;
  }

  /**
   * Advance animations when present. Game engine should call this each frame
   * when updating instances that may have animations.
   */
  public update(delta: number): void {
    if (this._mixer) this._mixer.update(delta);

    // Check for collisions
    this._handleCollisions();
  }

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
}
