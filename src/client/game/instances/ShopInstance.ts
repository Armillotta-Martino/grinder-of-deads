import * as THREE from 'three';
import { Vector3 } from '../../../shared/types/game';
import { Config } from '../config';
import { loadGLTFAsync, fitToSize, centerOnFloor } from '../loaders/ModelLoader';
import { Collider, colliderManager, ColliderOptions } from '../engine/Collider';

export class ShopInstance {
  private _mesh: THREE.Object3D;
  get mesh(): THREE.Object3D {
    return this._mesh;
  }
  set mesh(value: THREE.Object3D) {
    this._mesh = value;
  }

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

  // Cube dimensions chosen to be clearly visible in the arena
  private _cubeSize = Config.SHOP_CUBE_SIZE;
  private _geometry = new THREE.BoxGeometry(this._cubeSize, this._cubeSize, this._cubeSize);
  private _material = Config.SHOP_CUBE_MATERIAL;
  // Optional mixer if model includes animations
  private _mixer?: THREE.AnimationMixer | undefined;

  constructor(
    scene: THREE.Scene,
    position: Vector3 = { x: 0, y: 0, z: 0 },
    size: Vector3 | undefined = undefined
  ) {
    this._position = position;

    if (size)
      this._geometry = new THREE.BoxGeometry(
        size.x > 0 ? size.x : this._cubeSize,
        size.y > 0 ? size.y : this._cubeSize,
        size.z > 0 ? size.z : this._cubeSize
      );

    // Create a simple placeholder mesh synchronously so callers can attach colliders
    const placeholder = new THREE.Mesh(this._geometry, this._material);
    placeholder.position.set(this._position.x, this._position.y, this._position.z);
    placeholder.name = `shop_instance`;
    placeholder.castShadow = true;
    placeholder.receiveShadow = true;
    this._mesh = placeholder;
    scene.add(this._mesh);

    // Attach a collider to the player mesh
    this._collider = colliderManager.attach(this._mesh, this, Config.SHOP_COLLIDER_OPTIONS as ColliderOptions);

    // Try to load a more detailed shop model asynchronously. If it succeeds,
    // replace the placeholder with the loaded group. Keep the placeholder in
    // place until the model is ready so colliders remain valid.
    /*loadGLTFAsync('/models/test/shop.glb')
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
          console.error('[ZombieInstance] failed to apply loaded model', e);
        }
      })
      .catch((err) => {
        // Keep placeholder on error; log for debugging
        console.warn('[ZombieInstance] model load failed, using placeholder', err);
      });*/
  }

  // Advance animations if present
  public update(delta: number) {
    if (this._mixer) this._mixer.update(delta);
  }

  public getMesh(): THREE.Object3D {
    return this.mesh;
  }
}
