import * as THREE from 'three';
import { Zombie } from '../../../shared/types/game';
import { ZombieUI } from '../ui/ZombieUI';
import { Config } from '../config';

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
  private _mesh: THREE.Mesh;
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

  constructor(zombie: Zombie, scene: THREE.Scene) {
    this._zombie = zombie;
    this._health = zombie.health;
    this._prevHealth = this._health;

    this._mesh = new THREE.Mesh(this._geometry, this._material);
    this._mesh.position.set(zombie.position.x, zombie.position.y, zombie.position.z);
    this._mesh.name = `zombie_${zombie.id}`;
    this._mesh.castShadow = true;
    this._mesh.receiveShadow = true;

    scene.add(this._mesh);

    // Use the ZombieUI helper to create and attach the health bar group
    this._hpUI = new ZombieUI(Config.ZOMBIE_UI_BAR_WIDTH, Config.ZOMBIE_UI_BAR_HEIGHT, Config.ZOMBIE_UI_BAR_DEPTH);
    this._hpUI.attachTo(this._mesh);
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
  public getMesh(): THREE.Mesh {
    return this._mesh;
  }
}
