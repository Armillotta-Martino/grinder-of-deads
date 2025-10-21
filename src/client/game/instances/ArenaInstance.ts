import * as THREE from 'three';
import { Config } from '../config';
import { colliderManager } from '../engine/collider/ColliderManager';
import { ColliderOptions } from '../engine/collider/ColliderOptions';
import { ColliderType } from '../engine/collider/ColliderType';

/**
 * ArenaInstance class represents the game arena with walls and floor
 */
export class ArenaInstance {
  /** Arena size */
  private readonly r_size: number;
  get size(): number {
    return this.r_size;
  }

  /** Arena wall height */
  private readonly r_wallHeight: number = Config.ARENA_WALL_HEIGHT;
  /** Get the wall height */
  get wallHeight(): number {
    return this.r_wallHeight;
  }

  /** Arena wall thickness */
  private readonly r_wallThickness: number = Config.ARENA_WALL_THICKNESS;
  /** Get the wall thickness */
  get wallThickness(): number {
    return this.r_wallThickness;
  }

  /** Arena walls */
  private _walls: { pos: [number, number, number]; size: [number, number, number] }[] = [];
  /** Arena floor */
  private _plane?: THREE.Mesh;

  /** Arena wall material */
  private _wallMaterial: THREE.MeshStandardMaterial = new THREE.MeshStandardMaterial({
    color: 0x444444,
  });

  /** Constructor */
  constructor(scene: THREE.Scene, size: number = Config.ARENA_SIZE) {
    // Store size
    this.r_size = size;
    // Create arena floor and walls
    this._create(scene);
  }

  /**
   * Create the arena floor and walls
   * @param scene THREE scene to add the meshes to
   */
  private _create(scene: THREE.Scene): void {
    // Create floor
    const arenaGeometry = new THREE.PlaneGeometry(this.r_size, this.r_size);
    const arenaMaterial = this._wallMaterial;
    this._plane = new THREE.Mesh(arenaGeometry, arenaMaterial);
    this._plane.rotation.x = Math.PI / 2;
    this._plane.position.y = 0;
    // Add to scene
    scene.add(this._plane);

    // Create walls
    this._walls = [
      {
        pos: [0, this.r_wallHeight / 2, this.r_size / 2],
        size: [this.r_size, this.r_wallHeight, this.r_wallThickness],
      },
      {
        pos: [0, this.r_wallHeight / 2, -this.r_size / 2],
        size: [this.r_size, this.r_wallHeight, this.r_wallThickness],
      },
      {
        pos: [this.r_size / 2, this.r_wallHeight / 2, 0],
        size: [this.r_wallThickness, this.r_wallHeight, this.r_size],
      },
      {
        pos: [-this.r_size / 2, this.r_wallHeight / 2, 0],
        size: [this.r_wallThickness, this.r_wallHeight, this.r_size],
      },
    ];

    // Add walls to scene and attach colliders
    this._walls.forEach((wall) => {
      const geometry = new THREE.BoxGeometry(wall.size[0], wall.size[1], wall.size[2]);
      const mesh = new THREE.Mesh(geometry, this._wallMaterial);
      mesh.position.set(wall.pos[0], wall.pos[1], wall.pos[2]);
      scene.add(mesh);

      // Attach a static box collider for the wall so dynamic objects cannot pass through
      const halfSize = new THREE.Vector3(wall.size[0] / 2, wall.size[1] / 2, wall.size[2] / 2);
      colliderManager.attach(mesh, wall, {
        type: ColliderType.BOX,
        halfSize,
        isStatic: true,
      } as ColliderOptions);
    });
  }
}
