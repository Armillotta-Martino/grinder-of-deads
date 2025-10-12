import * as THREE from 'three';
import { Zombie } from '../../../shared/types/game';
import { ZombieUI } from '../ui/ZombieUI';
import { Config } from '../config';
import { loadGLTFAsync, centerOnFloor, fitToSize } from '../loaders/ModelLoader';

/**
 * ZombieInstance
 *
 * Wrapper that owns a visual mesh for a Zombie state object. Keeps rendering
 * concerns separate from the game logic and provides a simple updateFromState()
 * method to sync visual transforms.
 */
export class ZombieInstance {
  private _zombie: Zombie;
  get zombie(): Zombie {
    return this._zombie;
  }
  set zombie(value: Zombie) {
    this._zombie = value;
  }

  /* Physics */
  private _mesh: THREE.Object3D;
  private _geometry: THREE.BoxGeometry = Config.ZOMBIE_DEFAULT_GEOMETRY;
  private _material: THREE.MeshStandardMaterial = Config.ZOMBIE_DEFAULT_MATERIAL;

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

  constructor(zombie: Zombie, scene: THREE.Scene) {
    this._zombie = zombie;
    this._health = zombie.health;
    this._prevHealth = this._health;

    // Create a simple placeholder mesh synchronously so callers can attach colliders
    const placeholder = new THREE.Mesh(this._geometry, this._material);
    placeholder.position.set(zombie.position.x, zombie.position.y, zombie.position.z);
    placeholder.name = `zombie_${zombie.id}`;
    placeholder.castShadow = true;
    placeholder.receiveShadow = true;
    this._mesh = placeholder;
    scene.add(this._mesh);

    // Use the ZombieUI helper to create and attach the health bar group
    this._hpUI = new ZombieUI(Config.ZOMBIE_UI_BAR_WIDTH, Config.ZOMBIE_UI_BAR_HEIGHT, Config.ZOMBIE_UI_BAR_DEPTH);
    this._hpUI.attachTo(this._mesh);

    // Try to load a more detailed zombie model asynchronously. If it succeeds,
    // replace the placeholder with the loaded group. Keep the placeholder in
    // place until the model is ready so colliders remain valid.
    loadGLTFAsync('/models/test/zombie.glb')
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
      });
  }

  /**
   * Sync visual transform with the authoritative zombie state.
   */
  public updateFromState(camera?: THREE.Camera): void {
    this._mesh.position.set(this.zombie.position.x, this.zombie.position.y, this.zombie.position.z);

    // Update health bar when the zombie's health changes (delegated to UI helper).
    if (this._hpUI) {
      const now = performance.now();
      const hp = Math.max(0, Math.min(this.zombie.health, this.zombie.maxHealth || 1));
      const ratio = this.zombie.maxHealth && this.zombie.maxHealth > 0 ? hp / this.zombie.maxHealth : 0;

      // If health decreased, show the bar for 2 seconds
      if (hp < this._prevHealth) {
        this._hpVisibleUntil = now + Config.ZOMBIE_UI_BAR_VISIBLE_DURATION_MS;
      }

      this._hpUI.updateRatio(ratio);
      this._hpUI.setVisible(now <= this._hpVisibleUntil || ratio < 1);
      if (camera) this._hpUI.faceCamera(camera, this._mesh);

      this._prevHealth = hp;
    }
  }

  public destroy(scene: THREE.Scene): void {
    scene.remove(this._mesh);
  }

  /**
   * Compatibility helper: return the underlying mesh.
   */
  public getMesh(): THREE.Object3D {
    return this._mesh;
  }

  /**
   * Advance animations when present. Game engine should call this each frame
   * when updating instances that may have animations.
   */
  public update(delta: number): void {
    if (this._mixer) this._mixer.update(delta);
  }
}
