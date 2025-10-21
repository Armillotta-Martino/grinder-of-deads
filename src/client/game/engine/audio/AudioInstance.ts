import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { dbg } from '../../../../shared/debug';

/**
 * AudioInstance
 *
 * Lightweight per-entity audio helper. Each AudioInstance owns the
 * BufferSource/GainNode created when playback starts so that when the
 * associated game instance is destroyed the audio stops automatically.
 *
 * Typical usage:
 * - Construct with a URL and an owner (entity instance or mesh-like object)
 * - Call `play()` to start a one-shot or loop (depending on options)
 * - The instance registers itself with AudioManager so the engine can
 *   update its gain over time for positional attenuation
 */
export class AudioInstance {
  // Owner of this Audio (player, zombie, bullet, etc.). Keep typing
  // minimal to avoid strong coupling between modules. Use `object | null`
  // instead of `any` to satisfy lint rules while preserving runtime checks.

  /** Owner of this AudioInstance */
  private _owner: object | null = null;
  /** Get the owner of this AudioInstance */
  get owner(): object | null {
    return this._owner;
  }

  /** Audio source URL (path or absolute URL) */
  private _url: string;
  get url(): string {
    return this._url;
  }

  /** Whether this audio should be played looped (true) or one-shot (false) */
  private _playLoop: boolean = false;

  /**
   * Volume expressed either as 0..100 percent
   * Internally this is normalized to 0..1 when applied to the GainNode
   */
  private _volume: number | undefined;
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

  /** Current playing GainNode (present while a source is active) */
  private _currentGain: GainNode | undefined;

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

  // Maximum distance (world units) used for linear attenuation. When
  // undefined attenuation is disabled. Typical values are in world units
  // (e.g., 20 means the sound reaches 0 at 20 units)

  /** Maximum distance (world units) used for linear attenuation */
  private _maxDistance: number | undefined = undefined;

  /**
   * Current playing AudioBufferSourceNode (if any)
   * This is used to stop playback when needed
   */
  private _currentSource: AudioBufferSourceNode | undefined;

  /**
   * Create an AudioInstance
   * @param url Audio source URL
   * @param owner Owner of the audio instance
   * @param options Optional parameters for the audio instance
   */
  constructor(url: string, owner: object, options?: { loop?: boolean; maxDistance?: number }) {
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
   * Start playback (looped or one-shot according to options)
   */
  public async play(): Promise<void> {
    if (this._playLoop) {
      await this._playAudioLoop();
    } else {
      await this._playAudio();
    }
  }

  /**
   * Play audio (one-shot path)
   *
   * This method sets up the BufferSource/GainNode and starts playback. It
   * normalizes the configured volume and applies it to the GainNode. For
   * looped audio the per-frame attenuation is applied by
   * `updateVolumeForListener` called from `AudioManager.updateAll`.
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

    // Compute normalized base volume (0..1) and apply immediately. Note
    // that this is only the initial value; for looped sounds the manager
    // will call `updateVolumeForListener` each frame to recompute attenuation.
    const vol = this._normalizeVolumeValue(this._volume);
    gain.gain.value = vol;

    // connect chain: src -> gain -> master (or destination fallback)
    src.connect(gain);
    const master = mgr.masterGain;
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
    const master = mgr.masterGain;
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

  // #region Player Utils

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
   *
   * The owner can be provided in several shapes to keep the AudioInstance
   * decoupled from concrete entity types:
   * - an object exposing `getMesh(): THREE.Object3D` (common for instances)
   * - a plain object exposing `{ position: { x,y,z } }`
   *
   * The function returns undefined if no reliable position can be read.
   */
  private _getOwnerWorldPosition(): THREE.Vector3 | undefined {
    try {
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

  // Listener resolution is handled by GameEngine when calling
  // AudioManager.updateAll(listenerPos) so we don't expose a local helper
  // for it here. Keep owner position helpers in this instance.

  /**
   * Compute a simple linear attenuation factor in [0..1] given two world
   * positions. `maxDistance` controls the distance at which the sound is
   * fully attenuated to 0. This is intentionally simple and can be
   * replaced with any rolloff curve.
   */
  private _computeAttenuationFactor(
    ownerPos: THREE.Vector3,
    listenerPos: THREE.Vector3,
    maxDistance = 50
  ): number {
    const dx = ownerPos.x - listenerPos.x;
    const dy = ownerPos.y - listenerPos.y;
    const dz = ownerPos.z - listenerPos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return Math.max(0, 1 - dist / maxDistance);
  }

  // #endregion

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

  // #region Utils

  /**
   * Check if the owner is a mesh
   * @param o The object to check
   * @returns True if the object is a mesh owner
   */
  private static isMeshOwner(o: object | null): o is { getMesh: () => THREE.Object3D } {
    if (!o) return false;
    const val = (o as { [key: string]: unknown })['getMesh'];
    return typeof val === 'function';
  }

  /**
   * Check if the owner is a position
   * @param o The object to check
   * @returns True if the object is a position owner
   */
  private static isPositionOwner(
    o: object | null
  ): o is { position: { x: number; y: number; z: number } } {
    if (!o) return false;
    const pos = (o as { [key: string]: unknown })['position'];
    if (!pos || typeof pos !== 'object') return false;
    const x = (pos as { [key: string]: unknown })['x'];
    return typeof x === 'number';
  }

  // #endregion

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
}
