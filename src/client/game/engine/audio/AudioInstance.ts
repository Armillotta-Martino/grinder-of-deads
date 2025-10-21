import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { GameEngine } from '../GameEngine';
import { dbg } from '../../../../shared/debug';

/**
 * AudioInstance: manages audio for a specific game instance (e.g., entity or object).
 * All play/loop/stop calls for the instance should go through this class.
 * On destroy, all sounds/loops are stopped.
 */
export class AudioInstance {
  // Owner of this Audio (player, zombie, bullet, etc.). Keep typing
  // minimal to avoid strong coupling between modules. Use `object | null`
  // instead of `any` to satisfy lint rules while preserving runtime checks.
  private _owner: object | null = null;
  get owner(): object | null {
    return this._owner;
  }

  // Type guards for common owner shapes without using `any` so linter stays happy
  private static isMeshOwner(o: object | null): o is { getMesh: () => THREE.Object3D } {
    if (!o) return false;
    const val = (o as { [key: string]: unknown })['getMesh'];
    return typeof val === 'function';
  }

  private static isPositionOwner(o: object | null): o is { position: { x: number; y: number; z: number } } {
    if (!o) return false;
    const pos = (o as { [key: string]: unknown })['position'];
    if (!pos || typeof pos !== 'object') return false;
    const x = (pos as { [key: string]: unknown })['x'];
    return typeof x === 'number';
  }

  /**
   * Audio source URL
   */
  private _url: string;
  get url(): string {
    return this._url;
  }

  /**
   * Play looped audio flag
   */
  private _playLoop: boolean = false;

  /**
   * Owner mesh for 3D positional audio
   */
  private _mesh: THREE.Object3D | undefined;
  /**
   * Get the position of the audio
   */
  get position(): THREE.Vector3 | undefined {
    return this._mesh?.position;
  }

  /**
   * Volume (0 to 100)
   */
  private _volume: number | undefined;
  /**
   * Current Gain Node
   */
  private _currentGain: GainNode | undefined;
  /**
   * Set the volume (0 to 100)
   */
  set volume(v: number | undefined) {
    this._volume = v;
    if (this._currentGain && typeof v === 'number') {
      const vol = v > 1 ? Math.max(0, Math.min(1, v / 100)) : Math.max(0, Math.min(1, v));
      this._currentGain.gain.value = vol;
    }
  }
  /**
   * Get the volume (0 to 100)
   */
  get volume(): number | undefined {
    return this._volume;
  }

  /**
   * ID
   */
  private _audioManagerID: string;
  /**
   * Get the ID of the audio instance
   */
  get id(): string {
    return this._audioManagerID;
  }

  private _maxDistance: number | undefined = undefined

  // Currently playing nodes owned by this Audio instance
  private _currentSource: AudioBufferSourceNode | undefined;

  constructor(url: string, owner: object, options?: { loop?: boolean, maxDistance?: number }) {
    this._url = url;
    this._owner = owner;
    if (options?.loop) {
      this._playLoop = options?.loop;
    }
    if (options?.maxDistance) {
      this._maxDistance = options?.maxDistance;
    }

    // Register this audio instance
    this._audioManagerID = AudioManager.getInstance().addAudio(this);
  }

  /**
   * Play the audio
   */
  public async play(): Promise<void> {
    if (this._playLoop) {
      await this._playAudioLoop();
    } else {
      await this._playAudio();
    }
  }

  /**
   * Play audio
   * This method is the high-level entry point for playing a one-shot sound
   * (or a non-looping sound). To keep the main flow easy to read we extract
   * several helper functions below: volume normalization, owner/listener
   * position resolution and attenuation calculation.
   */
  private async _playAudio(): Promise<void> {
    dbg('playing audio:', this._url);

    const mgr = AudioManager.getInstance();
    // Obtain decoded buffer (this will call ensureStarted/load if needed)
    const buffer = await mgr.getBuffer(this._url);
    const ctx = mgr.getContext();
    if (!buffer || !ctx) return;

    // Create source and gain owned by this Audio instance
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = !!this._playLoop;

    const gain = ctx.createGain();

    // Start with a normalized base volume (0..1). This accepts either
    // percentage style 0..100 or normalized 0..1 values in `_volume`.
    const vol = this._normalizeVolumeValue(this._volume);

    // Apply computed gain
    gain.gain.value = vol;

    // connect chain: src -> gain -> master (or destination fallback)
    src.connect(gain);
    const master = mgr.getMasterGain();
    if (master) gain.connect(master);
    else gain.connect(ctx.destination);

    // keep references so stop() can clean them up
    this._currentSource = src;
    this._currentGain = gain;

    // cleanup when non-looped source ends
    if (!src.loop) {
      src.onended = () => {
        try {
          src.disconnect();
        } catch (e) {
          // ignore
        }
        try {
          gain.disconnect();
        } catch (e) {
          // ignore
        }
        if (this._currentSource === src) this._currentSource = undefined;
        if (this._currentGain === gain) this._currentGain = undefined;
      };
    }

    try {
      src.start();
    } catch (e) {
      // Some browsers may throw if the context isn't resumed; attempt to resume and retry
      try {
        void mgr.ensureStarted().then(() => {
          try {
            src.start();
          } catch (e2) {
            // ignore
          }
        });
      } catch {
        // ignore
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Helper utilities (kept private and small for readability/testing) */
  /* ------------------------------------------------------------------ */

  /**
   * Normalize an optional volume value to a 0..1 gain value. Accepts
   * either 0..1 normalized input or 0..100 percentage input.
   */
  private _normalizeVolumeValue(v?: number): number {
    if (typeof v !== 'number') return 1;
    return v > 1 ? Math.max(0, Math.min(1, v / 100)) : Math.max(0, Math.min(1, v));
  }

  /**
   * Resolve the owner's world-space position.
   * The owner may be provided in several shapes:
   * - this._mesh (a THREE.Object3D owned directly by the audio instance)
   * - an object exposing getMesh(): THREE.Object3D
   * - an object exposing a simple { position: { x,y,z } } structure
   * Return undefined when position cannot be resolved.
   */
  private _getOwnerWorldPosition(): THREE.Vector3 | undefined {
    try {
      if (this._mesh) {
        const v = new THREE.Vector3();
        this._mesh.getWorldPosition(v);
        return v;
      }
      if (AudioInstance.isMeshOwner(this._owner)) {
        const m = this._owner.getMesh();
        if (m && typeof m.getWorldPosition === 'function') {
          const v = new THREE.Vector3();
          m.getWorldPosition(v);
          return v;
        }
      }
      if (AudioInstance.isPositionOwner(this._owner)) {
        const p = this._owner.position;
        return new THREE.Vector3(p.x, p.y, p.z);
      }
    } catch (e) {
      // Defensive: if the owner accessor throws, treat as unresolved
    }
    return undefined;
  }

  /**
   * Resolve the listener (player/camera) world position. Prefer the
   * active camera from GameEngine; if unavailable, return undefined.
   */
  private _getListenerWorldPosition(): THREE.Vector3 | undefined {
    try {
      const ge = GameEngine.getInstance();
      const cam = ge.getActiveCamera && ge.getActiveCamera();
      if (cam) {
        const v = new THREE.Vector3();
        cam.getWorldPosition(v);
        return v;
      }
    } catch (e) {
      // ignore
    }
    return undefined;
  }

  /**
   * Compute a simple linear attenuation factor in [0..1] given two world
   * positions. `maxDistance` controls the distance at which the sound is
   * fully attenuated to 0. This is intentionally simple and can be
   * replaced with any rolloff curve.
   */
  private _computeAttenuationFactor(ownerPos: THREE.Vector3, listenerPos: THREE.Vector3, maxDistance = 50): number {
    const dx = ownerPos.x - listenerPos.x;
    const dy = ownerPos.y - listenerPos.y;
    const dz = ownerPos.z - listenerPos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return Math.max(0, 1 - dist / maxDistance);
  }

  /**
   * Play a looped sound
   * @returns
   */
  private async _playAudioLoop() {
    // Stop any existing playback first
    this.stop();
    dbg('playing looped audio:', this._url);

    const mgr = AudioManager.getInstance();
    const buffer = await mgr.getBuffer(this._url);
    const ctx = mgr.getContext();
    if (!buffer || !ctx) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const gain = ctx.createGain();
    let vol = 1;
    if (typeof this._volume === 'number') {
      vol =
        this._volume > 1
          ? Math.max(0, Math.min(1, this._volume / 100))
          : Math.max(0, Math.min(1, this._volume));
    }
    gain.gain.value = vol;

    src.connect(gain);
    const master = mgr.getMasterGain();
    if (master) gain.connect(master);
    else gain.connect(ctx.destination);

    this._currentSource = src;
    this._currentGain = gain;

    try {
      src.start();
    } catch (e) {
      try {
        void mgr.ensureStarted().then(() => {
          try {
            src.start();
          } catch (e2) {
            // ignore
          }
        });
      } catch {
        // ignore
      }
    }
  }

  /**
   * Stop the audio execution
   */
  public stop() {
    // Stop and disconnect owned nodes
    try {
      if (this._currentSource) {
        try {
          this._currentSource.stop();
        } catch (e) {
          // ignore
        }
        try {
          this._currentSource.disconnect();
        } catch (e) {
          // ignore
        }
        this._currentSource = undefined;
      }
      if (this._currentGain) {
        try {
          this._currentGain.disconnect();
        } catch (e) {
          // ignore
        }
        this._currentGain = undefined;
      }
    } catch (e) {
      // defensive: ignore errors during stop
    }
  }

  /**
   * Destroy this audio instance and free resources
   */
  public destroy() {
    this.stop();
  }

  /**
   * Update the currently playing gain value based on a listener position.
   * This is called every frame by AudioManager.updateAll to keep looped
   * sounds attenuated as the listener or source moves.
   */
  public updateVolumeForListener(listenerPos: { x: number; y: number; z: number }): void {
    if (!this._currentGain) return; // nothing playing right now
    if (this._maxDistance === undefined) return; // attenuation disabled

    try {
      const ownerPos = this._getOwnerWorldPosition();
      if (!ownerPos) return;
      const lp = new THREE.Vector3(listenerPos.x, listenerPos.y, listenerPos.z);
      const attenuation = this._computeAttenuationFactor(ownerPos, lp, this._maxDistance);

      // Multiply base normalized volume by attenuation
      const baseVol = this._normalizeVolumeValue(this._volume);
      this._currentGain.gain.value = baseVol * attenuation;
    } catch (e) {
      // ignore update errors
    }
  }
}
