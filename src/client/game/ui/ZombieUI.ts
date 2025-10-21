import * as THREE from 'three';

/**
 * ZombieUI
 *
 * Small helper that creates and updates a health bar group attached to a
 * zombie mesh. This keeps UI-related visual code separate from the instance
 * logic and allows reuse if we later want to change the appearance.
 */
export class ZombieUI {
  /** The group containing the health bar meshes */
  private _group: THREE.Group;
  /** The background mesh of the health bar */
  private _bg: THREE.Mesh;
  /** The foreground mesh of the health bar */
  private _fg: THREE.Mesh;
  /** Width and height of the bar for positioning calculations */
  private _barWidth: number;
  /** Height of the bar for positioning calculations */
  private _barHeight: number;

  /**
   * Creates a health bar UI for a zombie
   * @param barWidth The width of the health bar
   * @param barHeight The height of the health bar
   * @param barDepth The depth of the health bar
   */
  constructor(barWidth = 1.0, barHeight = 0.12, barDepth = 0.02) {
    this._barWidth = barWidth;
    this._barHeight = barHeight;
    this._group = new THREE.Group();
    // default position before attachment; real position will be set in attachTo()
    this._group.position.set(0, 0, 0);

    const bgGeo = new THREE.BoxGeometry(barWidth, barHeight, barDepth);
    const bgMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    this._bg = new THREE.Mesh(bgGeo, bgMat);

    const fgGeo = new THREE.BoxGeometry(barWidth, barHeight, barDepth + 0.001);
    const fgMat = new THREE.MeshBasicMaterial({ color: 0x44ff44 });
    this._fg = new THREE.Mesh(fgGeo, fgMat);
    this._fg.position.set(0, 0, barDepth / 2 + 0.001);

    this._group.add(this._bg);
    this._group.add(this._fg);
    this._group.visible = false;
  }

  /**
   * Attaches the health bar UI to a zombie mesh
   * @param mesh The zombie mesh to attach to
   */
  public attachTo(mesh: THREE.Object3D): void {
    // Detach from any previous parent so re-attaching works reliably
    if (this._group.parent) {
      this._group.parent.remove(this._group);
    }

    mesh.add(this._group);

    // Compute vertical placement so the bar sits above the top of the model.
    // Use the mesh world bounding box and convert to the mesh's local Y.
    try {
      const box = new THREE.Box3().setFromObject(mesh);
      const worldTopY = box.max.y;
      const meshWorldPos = new THREE.Vector3();
      mesh.getWorldPosition(meshWorldPos);
      // Local Y where top sits relative to mesh
      const localTopY = worldTopY - meshWorldPos.y;
      // Add a small offset so the bar sits slightly above the top
      const offset = this._barHeight * 0.5 + 0.05;
      this._group.position.set(0, localTopY + offset, 0);
    } catch (e) {
      // fallback to a sensible default if bounding box computation fails
      this._group.position.set(0, this._barHeight + 0.1, 0);
    }

    // If the parent mesh (model) has a non-unit world scale (set by fitToSize),
    // the UI would be scaled too small/large. Compensate so the health bar
    // keeps a consistent world size by applying the inverse of the parent's
    // world scale to the UI group.
    try {
      const worldScale = new THREE.Vector3();
      mesh.getWorldScale(worldScale);
      // Avoid division by zero; default to 1 when a component is zero-ish
      const sx = Math.abs(worldScale.x) > 1e-6 ? worldScale.x : 1;
      const sy = Math.abs(worldScale.y) > 1e-6 ? worldScale.y : 1;
      const sz = Math.abs(worldScale.z) > 1e-6 ? worldScale.z : 1;
      this._group.scale.set(1 / sx, 1 / sy, 1 / sz);
    } catch (e) {
      // ignore
    }
  }

  /**
   * Sets the visibility of the health bar UI
   * @param visible Whether the health bar should be visible
   */
  public setVisible(visible: boolean): void {
    this._group.visible = visible;
  }

  /**
   * Update the foreground width based on health ratio (0..1). Anchors left
   * @param ratio The health ratio (0..1)
   */
  public updateRatio(ratio: number): void {
    const clamped = Math.max(0.0001, Math.min(1, ratio));
    this._fg.scale.x = clamped;
    const fgOffset = (clamped - 1) * this._barWidth / 2;
    this._fg.position.x = fgOffset;
  }

  /**
   * Orient the bar so it faces the camera. If the bar is attached to a mesh,
   * convert the camera world position into the mesh local space first
   * @param camera The camera to face
   * @param parentMesh The parent mesh to use for local space conversion
   */
  public faceCamera(camera: THREE.Camera, parentMesh?: THREE.Object3D): void {
    const camWorldPos = new THREE.Vector3();
    camera.getWorldPosition(camWorldPos);
    if (parentMesh) {
      // convert camera world position into the parent's local space
      parentMesh.worldToLocal(camWorldPos);
    }
    this._group.lookAt(camWorldPos);
  }
}
