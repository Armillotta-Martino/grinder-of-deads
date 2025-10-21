import * as THREE from 'three';
import { ColliderInstance } from "./ColliderInstance";
import { ColliderOptions } from "./ColliderOptions";
import { dbg } from '../../../../shared/debug';

/**
 * ColliderManager
 *
 * Central registry that maintains colliders attached to scene objects. Provides
 * helpers to attach/detach colliders and a debug rendering toggle.
 */
export class ColliderManager {
  /** Map of all registered colliders */
  private _colliders: Map<string, ColliderInstance> = new Map();

  /** Whether debug rendering is enabled */
  private _debugEnabled: boolean = false;
  /** Get whether debug rendering is enabled */
  get debugEnabled(): boolean {
    return this._debugEnabled;
  }
  /** Set whether debug rendering is enabled */
  set debugEnabled(enabled: boolean) {
    this._debugEnabled = enabled;
    // For all registered colliders, ensure a debug mesh exists when enabling
    // debug mode, and toggle visibility accordingly.
    for (const c of this._colliders.values()) {
      try {
        if (enabled && !c.debugMesh) {
          // create and store debug mesh
          const dm = this._createDebugMesh(c);
          c.debugMesh = dm;
        }
        if (c.debugMesh) {
          (c.debugMesh as THREE.Mesh).visible = enabled;
        }
      } catch (e) {
        // non-fatal; skip problematic collider
        // (don't rethrow to avoid breaking debug toggling)
        dbg(`ColliderManager: failed to update debug mesh for collider ${c.id}:`, e);
      }
    }
  }

  /** ID counter for generating unique collider IDs */
  private _idCounter: number = 1;
  /** Get the next unique collider ID */
  get nextId(): string {
    return (this._idCounter++).toString();
  }

  /**
   * Attach a collider to a mesh and auto-register it; returns the collider
   * @param mesh The mesh to attach the collider to
   * @param owner The owner of the collider (optional)
   * @param options Collider options (optional)
   * @returns The created collider instance
   */
  public attach(mesh: THREE.Object3D, owner?: object | null, options?: ColliderOptions): ColliderInstance {
    const collider = new ColliderInstance(mesh, owner, options);
    this._add(collider);
    if (options?.debug || this._debugEnabled) {
      const debugMesh = this._createDebugMesh(collider);
      // store reference
      collider.debugMesh = debugMesh;
    }

    // NOTE: automatic cleanup is not hooked here to avoid overriding Object3D.remove.
    // Call colliderManager.removeByMesh(mesh) when you remove the mesh from the scene.

    return collider;
  }

  /**
   * Create a debug mesh for visualizing the collider
   * @param collider The collider instance
   * @returns The created debug mesh
   */
  private _createDebugMesh(collider: ColliderInstance): THREE.Mesh {
    let mesh: THREE.Mesh;
    if (collider.type === 'sphere') {
      const geo = new THREE.SphereGeometry(collider.radius, 8, 8);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff0000, wireframe: true });
      mesh = new THREE.Mesh(geo, mat);
      // Position debug mesh using collider offset so it matches computed center
      mesh.position.copy(collider.offset);
      collider.mesh.add(mesh);
    } else {
      const geo = new THREE.BoxGeometry(
        collider.halfSize.x * 2,
        collider.halfSize.y * 2,
        collider.halfSize.z * 2
      );
      const mat = new THREE.MeshBasicMaterial({ color: 0x00ff00, wireframe: true });
      mesh = new THREE.Mesh(geo, mat);
      // Position debug mesh using collider offset so it matches computed center
      mesh.position.copy(collider.offset);
      collider.mesh.add(mesh);
    }
    mesh.visible = this._debugEnabled;
    return mesh;
  }

  /**
   * Add a collider to the manager
   * @param collider The collider instance
   */
  private _add(collider: ColliderInstance): void {
    this._colliders.set(collider.id, collider);
  }

    /**
   * Public wrapper to remove a collider by id. Cleans up any debug mesh if present
   * @param id Collider id to remove
   */
  public removeById(id: string): void {
    const c = this._colliders.get(id);
    if (!c) return;
    try {
      if (c.debugMesh && c.debugMesh.parent) {
        c.debugMesh.parent.remove(c.debugMesh);
      }
    } catch (e) {
      // non-fatal
    }
    this._removeById(id);
  }
  /**
   * Remove a collider from the manager by its ID
   * @param id The ID of the collider to remove
   */
  private _removeById(id: string): void {
    this._colliders.delete(id);
  }

  /**
   * Public wrapper to remove a collider by its mesh reference
   * @param mesh Mesh whose collider should be removed
   */
  public removeByMesh(mesh: THREE.Object3D): void {
    for (const [, c] of this._colliders.entries()) {
      if (c.mesh === mesh) {
        try {
          if (c.debugMesh && c.debugMesh.parent) {
            c.debugMesh.parent.remove(c.debugMesh);
          }
        } catch (e) {
          // ignore
        }
        this._removeByMesh(mesh);
        return;
      }
    }
  }
  /**
   * Remove a collider from the manager by its mesh
   * @param mesh The mesh of the collider to remove
   * @returns 
   */
  private _removeByMesh(mesh: THREE.Object3D): void {
    for (const [id, c] of this._colliders.entries()) {
      if (c.mesh === mesh) {
        this._colliders.delete(id);
        return;
      }
    }
  }

  /**
   * Get a collider by its ID
   * @param id The ID of the collider to retrieve
   * @returns The collider instance, or undefined if not found
   */
  public getById(id: string): ColliderInstance | undefined {
    return this._colliders.get(id);
  }

  /**
   * Get a collider by its mesh
   * @param mesh The mesh of the collider to retrieve
   * @returns The collider instance, or undefined if not found
   */
  public getByMesh(mesh: THREE.Object3D): ColliderInstance | undefined {
    for (const c of this._colliders.values()) {
      if (c.mesh === mesh) return c;
    }
    return undefined;
  }

  /**
   * Get all colliders in the manager
   * @returns An array of all collider instances
   */
  public getAll(): ColliderInstance[] {
    return Array.from(this._colliders.values());
  }
}

// Export a default manager for convenience
export const colliderManager = new ColliderManager();
