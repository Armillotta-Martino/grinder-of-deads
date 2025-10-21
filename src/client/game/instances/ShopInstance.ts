import * as THREE from 'three';
import { Vector3 } from '../../../shared/types/game';
import { Config } from '../config';
import { ColliderInstance } from '../engine/collider/ColliderInstance';
import { colliderManager } from '../engine/collider/ColliderManager';
import { ColliderOptions } from '../engine/collider/ColliderOptions';

/**
 * Shop instance in the game world
 */
export class ShopInstance {
  /** Shop mesh */
  private _mesh: THREE.Object3D;
  /** Get the shop mesh */
  get mesh(): THREE.Object3D {
    return this._mesh;
  }
  /** Set the shop mesh */
  set mesh(value: THREE.Object3D) {
    this._mesh = value;
  }

  /** Shop position */
  private _position: Vector3;
  /** Get the shop position */
  get position(): Vector3 {
    return this._position;
  }
  /** Set the shop position */
  set position(p: Vector3) {
    this._position = p;
    this.mesh.position.set(p.x, p.y, p.z);
  }

  /** Shop collider */
  private _collider?: ColliderInstance;
  /** Get the shop collider */
  get collider(): ColliderInstance {
    return this._collider!;
  }
  /** Set the shop collider */
  set collider(col: ColliderInstance) {
    this._collider = col;
  }

  /** Shop cube size */
  private _cubeSize = Config.SHOP_CUBE_SIZE;
  /** Shop geometry */
  private _geometry = new THREE.BoxGeometry(this._cubeSize, this._cubeSize, this._cubeSize);
  /** Shop material */
  private _material = Config.SHOP_CUBE_MATERIAL;
  /** Shop animation mixer */
  private _mixer?: THREE.AnimationMixer | undefined;

  /**
   * Shop instance constructor
   * @param scene The scene to add the shop to
   * @param position The initial position of the shop
   * @param size The size of the shop cube (optional)
   */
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

  // Root object represents the base/feet of the shop. The visual cube is
  // offset up by half its height so the root.position.y can be the ground Y.
  const root = new THREE.Object3D();
  root.position.set(this._position.x, this._position.y, this._position.z);
  root.name = `shop_instance`;

  const visual = new THREE.Mesh(this._geometry, this._material);
  const params = (this._geometry.parameters as { width?: number; height?: number; depth?: number }) || undefined;
  const halfHeight = params && typeof params.height === 'number' ? params.height / 2 : this._cubeSize / 2;
  visual.position.set(0, halfHeight, 0);
  visual.castShadow = true;
  visual.receiveShadow = true;
  root.add(visual);

  this._mesh = root;
  // Add to scene
  scene.add(this._mesh);

  // Attach a collider to the root (base) so physics uses the grounded position
  // Trigger collider used to open shop UI when player is nearby
  const opts: ColliderOptions = {
    ...Config.SHOP_COLLIDER_TRIGGER_OPTIONS,
    offset: new THREE.Vector3(0, halfHeight, 0),
    halfSize: new THREE.Vector3(this._cubeSize / 2, this._cubeSize / 2, this._cubeSize / 2),
  } as ColliderOptions;
  this._collider = colliderManager.attach(
    this._mesh,
    this,
    opts
  );

  // Add a second, static box collider sized to the visual mesh so players
  // cannot pass through the shop. We attach it to the visual child so its
  // world-aligned box matches the mesh. Use half-size (Box collider uses halfSize)
  try {
    const bbox = new THREE.Box3().setFromObject(visual);
    const size = new THREE.Vector3();
    bbox.getSize(size);
    const halfSize = new THREE.Vector3(size.x / 2, size.y / 2, size.z / 2);
    const boxOpts: ColliderOptions = {
      type: 'box',
      halfSize,
      isStatic: true,
      isTrigger: false,
    } as ColliderOptions;
    // attach a separate collider whose owner is this ShopInstance
    colliderManager.attach(visual, this, boxOpts);
  } catch (e) {
    // If box size calculation fails, fall back to a sphere collider to block movement
    try {
      colliderManager.attach(this._mesh, this, { type: 'sphere', radius: this._cubeSize } as ColliderOptions);
    } catch (err) {
      // non-fatal
    }
  }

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

  /**
   * Update the shop instance
   * @param delta Time delta since last update
   */
  public update(delta: number) {
    if (this._mixer) this._mixer.update(delta);
  }
}
