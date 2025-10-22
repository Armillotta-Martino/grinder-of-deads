import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader';

/**
 * AnimationInstance
 *
 * Lightweight wrapper around THREE.AnimationMixer that exposes convenience
 * methods for playing, cross-fading, stopping and updating animations.
 */
export class AnimationInstance {
  private _mixer: THREE.AnimationMixer;
  get mixer(): THREE.AnimationMixer {
    return this._mixer;
  }
  set mixer(value: THREE.AnimationMixer) {
    this._mixer = value;
  }

  private _gltf: GLTF | undefined;
  get gltf(): GLTF | undefined {
    return this._gltf;
  }
  set gltf(value: GLTF | undefined) {
    this._gltf = value;
  }

  private _currentAction: THREE.AnimationAction | undefined;
  // The root object to which the mixer/animations are applied. We use this
  // to detect and strip root-level position tracks (root motion) which would
  // otherwise translate the whole entity in world-space.
  private _root: THREE.Object3D;

  constructor(root: THREE.Object3D, gltf?: GLTF, mixer?: THREE.AnimationMixer) {
    this._root = root;
    this._gltf = gltf;
    // Accept an externally created mixer (from loader) or create our own
    this._mixer = mixer || new THREE.AnimationMixer(root);
  }

  public update(delta: number): void {
    try {
      this._mixer.update(delta);
    } catch (e) {
      // Defensive: ignore mixer runtime issues
    }
  }

  public playClipByName(name: string, fade: number = 0.25): void {
    if (!this.gltf || !this.gltf.animations || this.gltf.animations.length === 0) return;
    const clip =
      this.gltf.animations.find((c) => c.name && c.name.toLowerCase() === name.toLowerCase()) ||
      this.gltf.animations[0];
    if (!clip) return;

    // Create a sanitized copy of the clip without root-position tracks so
    // the animation does not move the entity root (prevents root motion).
    const safeClip = this._sanitizeClip(clip);
    const action = this.mixer.clipAction(safeClip);
    action.reset();
    action.enabled = true;
    action.setEffectiveTimeScale(1);
    action.setEffectiveWeight(1);
    action.play();

    if (this._currentAction && this._currentAction !== action) {
      this._currentAction.crossFadeTo(action, fade, false);
    }
    this._currentAction = action;
  }

  public stopCurrent(): void {
    try {
      if (this._currentAction) {
        this._currentAction.stop();
        this._currentAction = undefined;
      }
    } catch (e) {
      // ignore
    }
  }

  public playOneShot(name: string): void {
    if (!this.gltf || !this.gltf.animations || this.gltf.animations.length === 0) return;
    const clip =
      this.gltf.animations.find((c) => c.name && c.name.toLowerCase() === name.toLowerCase()) ||
      this.gltf.animations[0];
    if (!clip) return;
    const safeClip = this._sanitizeClip(clip);
    const action = this.mixer.clipAction(safeClip);
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
  }

  /**
   * Return a copy of the clip with root-level position tracks removed.
   * This prevents the clip from translating the provided root object.
   */
  private _sanitizeClip(clip: THREE.AnimationClip): THREE.AnimationClip {
    try {
      const tracks = clip.tracks.filter((t) => {
        // Track names are usually in the form 'nodeName.property' (e.g. 'Hips.position').
        const full = t.name || '';
        const lastDot = full.lastIndexOf('.');
        if (lastDot === -1) return true; // unknown format, keep it
        const nodeName = full.substring(0, lastDot);
        const prop = full.substring(lastDot + 1);
        // If this is a position track, check whether it targets a direct
        // child of the root. If so, it's likely root motion and we drop it.
        if (prop === 'position') {
          try {
            const obj = this._root.getObjectByName(nodeName);
            if (obj && obj.parent === this._root) {
              return false; // drop this root position track
            }
          } catch (e) {
            // If any lookup fails, keep the track to avoid breaking animation
            return true;
          }
        }
        return true;
      });

      const clones = tracks.map((t) => t.clone());
      return new THREE.AnimationClip(clip.name || 'clip', clip.duration, clones);
    } catch (e) {
      // On any error, fallback to original clip
      return clip;
    }
  }

  public setGLTF(gltf: GLTF | undefined): void {
    this.gltf = gltf;
  }
}

export default AnimationInstance;
