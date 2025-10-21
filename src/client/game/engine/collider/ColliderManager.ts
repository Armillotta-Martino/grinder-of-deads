import * as THREE from 'three';
import { ColliderInstance } from "./ColliderInstance";
import { ColliderOptions } from "./ColliderOptions";

/**
 * ColliderManager
 *
 * Central registry that maintains colliders attached to scene objects. Provides
 * helpers to attach/detach colliders and a debug rendering toggle.
 */
export class ColliderManager {
  private _colliders: Map<string, ColliderInstance> = new Map();

  private _debugEnabled: boolean = false;
  get debugEnabled(): boolean {
    return this._debugEnabled;
  }

  private _idCounter: number = 1;
  get nextId(): string {
    return (this._idCounter++).toString();
  }

  public setDebug(enabled: boolean): void {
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
      }
    }
  }

  // Attach a collider to a mesh and auto-register it; returns the collider
  public attach(mesh: THREE.Object3D, owner?: object | null, options?: ColliderOptions): ColliderInstance {
    const collider = new ColliderInstance(mesh, owner, options);
    this.add(collider);
    if (options?.debug || this._debugEnabled) {
      const debugMesh = this._createDebugMesh(collider);
      // store reference
      collider.debugMesh = debugMesh;
    }

    // NOTE: automatic cleanup is not hooked here to avoid overriding Object3D.remove.
    // Call colliderManager.removeByMesh(mesh) when you remove the mesh from the scene.

    return collider;
  }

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

  public add(collider: ColliderInstance): void {
    this._colliders.set(collider.id, collider);
  }

  public removeById(id: string): void {
    this._colliders.delete(id);
  }

  public removeByMesh(mesh: THREE.Object3D): void {
    for (const [id, c] of this._colliders.entries()) {
      if (c.mesh === mesh) {
        this._colliders.delete(id);
        return;
      }
    }
  }

  public getById(id: string): ColliderInstance | undefined {
    return this._colliders.get(id);
  }

  public getByMesh(mesh: THREE.Object3D): ColliderInstance | undefined {
    for (const c of this._colliders.values()) {
      if (c.mesh === mesh) return c;
    }
    return undefined;
  }

  public getAll(): ColliderInstance[] {
    return Array.from(this._colliders.values());
  }
}

// Export a default manager for convenience
export const colliderManager = new ColliderManager();
