import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';

/**
 * ModelLoadCallback
 *
 * Callback type for model loading completion
 * @param group The loaded THREE.Group
 * @param gltf Optional GLTF data associated with the model
 */
export type ModelLoadCallback = (group: THREE.Group, gltf?: GLTF) => void;

/**
 * LoadedModel
 *
 * Represents a loaded 3D model, including its group, optional GLTF data,
 * size, bounding box, and optional animation mixer.
 */
export interface LoadedModel {
  group: THREE.Group;
  gltf?: GLTF | undefined;
  size: THREE.Vector3;
  boundingBox: THREE.Box3;
  mixer?: THREE.AnimationMixer | undefined;
}

/**
 * ModelLoader
 *
 * Utility class to load GLTF models using Three.js's GLTFLoader. Ensures that
 * loaded models are returned as THREE.Group instances for consistent handling
 */
export class ModelLoader {
  /** Private instance of the GLTFLoader */
  private loader: GLTFLoader;

  constructor() {
    // Create a single GLTFLoader instance to reuse for all loads
    this.loader = new GLTFLoader();
  }

  /**
   * Load a GLTF model from a URL
   * @param url The URL of the GLTF model to load
   * @param onLoad Callback called when the model is loaded
   * @param onProgress Callback called during loading progress
   * @param onError Callback called when an error occurs
   */
  public load(
    url: string,
    onLoad: ModelLoadCallback,
    onProgress?: (ev: ProgressEvent<EventTarget>) => void,
    onError?: (err: unknown) => void
  ) {
    this.loader.load(
      url,
      (gltf) => {
        const sceneObj = (gltf.scene || (gltf.scenes && gltf.scenes[0])) as
          | THREE.Object3D
          | undefined;
        if (!sceneObj) {
          if (onError) onError(new Error('No scene in GLTF'));
          return;
        }

        // Ensure we always return a THREE.Group so callers can attach colliders synchronously
        let group: THREE.Group;
        // If the scene object is already a Group, reuse it. Otherwise wrap it in a Group so callers get a Group instance.
        if (
          (sceneObj as THREE.Object3D & { isGroup?: boolean }).isGroup ||
          sceneObj.type === 'Group'
        ) {
          group = sceneObj as THREE.Group;
        } else {
          group = new THREE.Group();
          group.name = sceneObj.name || 'gltf_group';
          group.add(sceneObj);
        }

        this.prepareGroup(group);
        onLoad(group, gltf);
      },
      (p) => {
        if (onProgress) onProgress(p as ProgressEvent<EventTarget>);
      },
      (err) => {
        if (onError) onError(err);
        else console.error('[ModelLoader] GLTF load error for', url, err);
      }
    );
  }

  /**
   * Load a GLTF model from a URL and return a promise that resolves when loaded
   * @param url The URL of the GLTF model to load
   * @returns A promise that resolves with the loaded model
   */
  public loadAsync(url: string): Promise<LoadedModel> {
    return new Promise<LoadedModel>((resolve, reject) => {
      this.load(
        url,
        (group, gltf) => {
          const boundingBox = new THREE.Box3().setFromObject(group);
          const size = new THREE.Vector3();
          boundingBox.getSize(size);

          let mixer: THREE.AnimationMixer | undefined;
          if (gltf && gltf.animations && gltf.animations.length > 0) {
            // Create an AnimationMixer for the group but do NOT auto-play clips.
            // Owners (ZombieInstance, PlayerInstance, etc.) should explicitly
            // request which clips to play to avoid unexpected default playback.
            mixer = new THREE.AnimationMixer(group);
          }

          resolve({ group, gltf, size, boundingBox, mixer });
        },
        undefined,
        (err) => reject(err)
      );
    });
  }

  /**
   * Prepare the given group by setting shadow properties and sRGB encoding on textures
   * @param group The group to prepare
   */
  private prepareGroup(group: THREE.Group) {
    group.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (mesh && mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // Disable frustum culling for dynamic objects that may be animated/repositioned by the loader
        mesh.frustumCulled = false;

        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : ([mesh.material].filter(Boolean) as THREE.Material[]);
        mats.forEach((mat) => {
          // Work with material as unknown and check for known texture props safely
          const mm = mat as unknown;
          // Set common texture maps to sRGB when present
          const textureKeys = [
            'map',
            'emissiveMap',
            'aoMap',
            'lightMap',
            'metalnessMap',
            'roughnessMap',
            'normalMap',
            'bumpMap',
          ];
          textureKeys.forEach((k) => {
            try {
              const mmRecord = mm as Record<string, unknown>;
              const tex = mmRecord[k] as { encoding?: number } | undefined;
              if (tex && typeof tex.encoding !== 'undefined') {
                tex.encoding = THREE.sRGBEncoding;
              }
            } catch (_) {
              // ignore property access errors on unexpected material shapes
            }
          });
          // Mark material for update if present
          try {
            const mmRecord2 = mm as Record<string, unknown>;
            if (typeof mmRecord2.needsUpdate !== 'undefined') {
              try {
                (mmRecord2 as unknown as { needsUpdate?: boolean }).needsUpdate = true;
              } catch (_) {
                // ignore
              }
            }
          } catch (_) {
            // ignore
          }
        });
      }
    });
  }

  /**
   * Scale the given group uniformly so its largest dimension matches desiredSize
   * @param group The group to scale
   * @param desiredSize The desired size of the largest dimension (width, height, or depth)
   */
  public static fitToSize(group: THREE.Object3D, desiredSize: number) {
    // Get the bounding box of the object
    const box = new THREE.Box3().setFromObject(group as THREE.Object3D);
    const size = new THREE.Vector3();
    // Get the size of the bounding box
    box.getSize(size);
    // Get the maximum dimension
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0) {
      // Scale the group so the largest dimension matches desiredSize
      const scale = desiredSize / maxDim;
      if (scale > 0 && Math.abs(scale - 1) > 0.01) (group as THREE.Group).scale.setScalar(scale);
    }
  }

  /**
   * Center the given group on the floor (y=0).
   * @param group The group to center on the floor
   */
  public static centerOnFloor(group: THREE.Object3D) {
    // Get the bounding box of the object
    const box = new THREE.Box3().setFromObject(group as THREE.Object3D);
    // Get the minimum y value of the box and shift the group down by that amount
    const min = box.min;
    // Center the group on the floor
    (group as THREE.Group).position.y -= min.y;
  }
}

/**
 * Default ModelLoader instance for convenience
 */
const defaultLoader = new ModelLoader();

/**
 * Load a GLTF model
 * @param url Url of the GLTF model (path relative to the server root)
 * @param onLoad Callback called when the model is loaded
 * @param onProgress Callback called during loading
 * @param onError Callback called on loading error
 * @returns A promise that resolves with the loaded model
 */
export const loadGLTF = (
  url: string,
  onLoad: ModelLoadCallback,
  onProgress?: (ev: ProgressEvent<EventTarget>) => void,
  onError?: (err: unknown) => void
) => defaultLoader.load(url, onLoad, onProgress, onError);
/**
 * Export an async GLTF loader that returns a promise
 * @param url Url of the GLTF model (path relative to the server root)
 * @returns A promise that resolves with the loaded GLTF model
 */
export const loadGLTFAsync = (url: string) => defaultLoader.loadAsync(url);
/**
 * Scale the given group uniformly so its largest dimension matches desiredSize
 * @param group The group to scale
 * @param desiredSize The desired size of the largest dimension (width, height, or depth)
 */
export const fitToSize = ModelLoader.fitToSize;
/**
 * Translate the given group vertically so its lowest point rests at y=0 (the "floor")
 * @param group The group to center on the floor
 */
export const centerOnFloor = ModelLoader.centerOnFloor;
