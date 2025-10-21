import { AudioInstance } from './AudioInstance';

/**
 * Singleton AudioManager to manage audio context and samples
 */
export class AudioManager {
  /** Singleton instance */
  private static _instance: AudioManager;

  /** Audio context */
  private _ctx?: AudioContext;

  /** Master gain node */
  private _masterGain?: GainNode;
  /**
   * Get the master gain node
   */
  get masterGain(): GainNode | undefined {
    return this._masterGain;
  }

  /**
   * Map of loaded audio buffers by their normalized URL keys
   * This keeps the sounds in memory as long as the instance exists
   */
  private _buffers: Map<string, AudioBuffer> = new Map();

  /** Map of instance IDs to their AudioInstance objects */
  private _instanceAudio: Map<string, AudioInstance> = new Map();

  /** Counter for generating unique instance IDs */
  private _idCounter: number = 1;
  /** Get the next unique ID */
  get nextId(): string {
    return (this._idCounter++).toString();
  }

  /**
   * Private constructor to prevent direct instantiation
   */
  private constructor() {}

  /**
   * Initialize the audio manager
   * @returns
   */
  public init(): void {
    if (this._ctx) return;
    try {
      // Attempt to find a compatible AudioContext constructor
      type AudioWindow = Window & {
        webkitAudioContext?: { new (): AudioContext };
        AudioContext?: { new (): AudioContext };
      };
      const w = window as unknown as AudioWindow;
      const Ctor = w.AudioContext || w.webkitAudioContext;
      if (!Ctor) throw new Error('no AudioContext');
      this._ctx = new Ctor() as AudioContext;
      this._masterGain = this._ctx.createGain();
      if (this._masterGain) {
        this._masterGain.gain.value = 0.8;
        this._masterGain.connect(this._ctx.destination);
      }
    } catch (e) {
      console.warn('WebAudio not available', e);
    }
  }

  /**
   * Ensure the audio context is started and unmuted
   * @returns
   */
  public async ensureStarted(): Promise<void> {
    this.init();
    if (!this._ctx) return;
    if (this._ctx.state === 'suspended') {
      try {
        await this._ctx.resume();
      } catch (e) {
        console.warn('AudioContext resume failed', e);
      }
    }
  }

  /**
   * Register an Audio instance and return its unique ID
   * @param audio Audio instance
   * @returns Unique ID
   */
  public addAudio(audio: AudioInstance): string {
    // register audio but do not auto-play; Audio.play() will call playAudio
    const id = this.nextId;
    this._instanceAudio.set(id, audio);

    this._loadSample(id, audio.url).catch((e) => {
      console.warn('Failed to load audio sample for', audio.url, e);
    });

    return id;
  }

  /**
   * Remove an Audio instance
   * @param id Id of the Audio instance to remove
   */
  public removeAudioById(id: string): void {
    const audio = this._instanceAudio.get(id);
    if (audio) {
      // Stop, disconnect, release
      audio.destroy();
      // Remove reference
      this._instanceAudio.delete(id);
    }
  }

  /**
   * Load an audio sample
   * @param key Unique key for the sample
   * @param url URL of the audio file
   * @returns Promise that resolves when the sample is loaded
   */
  private async _loadSample(key: string, url: string): Promise<void> {
    try {
      // normalize url to absolute-ish path so fetch works reliably
      const normUrl = this._normalizeUrl(url);
      const cacheKey = this._normalizeUrl(key);
      await this.ensureStarted();
      if (!this._ctx) return;
      const resp = await fetch(normUrl);
      const arrayBuffer = await resp.arrayBuffer();
      const audioBuffer = await this._ctx.decodeAudioData(arrayBuffer);
      this._buffers.set(cacheKey, audioBuffer);
    } catch (e) {
      console.warn('Failed to load sample', url, e);
    }
  }

  /**
   * Unload a cached sample (free memory). Use the original URL as key
   * @param key Url
   */
  private async _unloadSample(key: string): Promise<void> {
    if (this._buffers.has(key)) this._buffers.delete(key);
  }

  /**
   * Get a loaded audio buffer by its key or URL
   * @param keyOrUrl key or URL
   * @returns AudioBuffer or undefined
   */
  public async getBuffer(keyOrUrl: string): Promise<AudioBuffer | undefined> {
    if (!keyOrUrl) return undefined;
    const key = this._normalizeUrl(keyOrUrl);
    if (!this._buffers.has(key)) {
      await this._loadSample(key, key);
    }
    return this._buffers.get(key);
  }

  /**
   * Get the active AudioContext, if any
   * @returns AudioContext or undefined
   */
  public getContext(): AudioContext | undefined {
    return this._ctx;
  }

  /**
   * Get the singleton instance of the AudioManager
   * @returns AudioManager instance
   */
  public static getInstance(): AudioManager {
    if (!AudioManager._instance) AudioManager._instance = new AudioManager();
    return AudioManager._instance;
  }

  /**
   * Iterate all registered Audio instances and call their update method
   * with the provided listener position. This is used by GameEngine to
   * recompute attenuation for looped sounds on each frame.
   */
  public updateAll(listenerPos: { x: number; y: number; z: number }): void {
    for (const audio of this._instanceAudio.values()) {
      try {
        // Call the strongly-typed update method on the AudioInstance.
        audio.updateVolumeForListener(listenerPos);
      } catch (e) {
        // ignore failures per-instance
      }
    }
  }

  /**
   * Set the master volume (0 - 100)
   * @param v Volume level
   * @returns
   */
  public setMasterVolume(v: number): void {
    if (!this._masterGain) return;
    // clamp
    const vol = Math.max(0, Math.min(100, v));
    this._masterGain.gain.value = vol / 100;
  }

  /**
   * Normalize relative asset urls to a consistent key (ensure leading slash)
   * @param u Url
   * @returns Normalized url
   */
  private _normalizeUrl(u: string): string {
    if (!u) return u;
    // If it's already absolute (starts with http or /), return as-is
    if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('/')) return u;
    // Normalize backslashes to slashes and ensure leading slash
    return `/${u.replace(/\\/g, '/').replace(/^\//, '')}`;
  }
}
