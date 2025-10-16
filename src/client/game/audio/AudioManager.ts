import { Vector3 } from '../../../shared/types/game';

export class AudioManager {
  private static _instance: AudioManager;
  private _ctx?: AudioContext;
  private _masterGain?: GainNode;
  private _buffers: Map<string, AudioBuffer> = new Map();
  // Map key -> array of active loop sources + their gain nodes and optional position
  private _loopSources: Map<
    string,
    Array<{
      src: AudioBufferSourceNode;
      gain: GainNode;
      // pos can be either a snapshot {x,y,z} OR a live object (e.g. THREE.Object3D)
      // that has a `.position` property.
      // pos can be unknown (snapshot or live object) and is interpreted via _getPos
      pos: unknown;
      // store attenuation params so we can recompute gain when listener moves
      maxDistance?: number;
      curve?: number;
      // stored as 0-1
      volume?: number;
    }>
  > = new Map();

  private constructor() {}

  // Extract a position from either a snapshot {x,y,z} or a live object with `.position`.
  private _getPos(p: unknown): { x: number; y: number; z: number } | undefined {
    if (p == null) return undefined;
    if (typeof p === 'object') {
      // snapshot
      if ('x' in (p as object) && 'y' in (p as object) && 'z' in (p as object)) {
        const px = (p as { x: unknown }).x;
        const py = (p as { y: unknown }).y;
        const pz = (p as { z: unknown }).z;
        if (typeof px === 'number' && typeof py === 'number' && typeof pz === 'number')
          return { x: px, y: py, z: pz };
      }
      // live object with position
      if ('position' in (p as object)) {
        const pos = (p as { position?: unknown }).position;
        if (
          pos &&
          typeof (pos as { x?: unknown }).x === 'number' &&
          typeof (pos as { y?: unknown }).y === 'number' &&
          typeof (pos as { z?: unknown }).z === 'number'
        )
          return {
            x: (pos as { x: number }).x,
            y: (pos as { y: number }).y,
            z: (pos as { z: number }).z,
          };
      }
    }
    return undefined;
  }

  // Normalize relative asset urls to a consistent key (ensure leading slash)
  private _normalizeUrl(u: string): string {
    if (!u) return u;
    // If it's already absolute (starts with http or /), return as-is
    if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('/')) return u;
    // Normalize backslashes to slashes and ensure leading slash
    return `/${u.replace(/\\/g, '/').replace(/^\//, '')}`;
  }

  public static getInstance(): AudioManager {
    if (!AudioManager._instance) AudioManager._instance = new AudioManager();
    return AudioManager._instance;
  }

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

  public async loadSample(key: string, url: string): Promise<void> {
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
   * Play a sound by URL. This will lazily load and cache the sample.
   * If loading fails the synth fallback will be used.
   */
  public async playUrl(url: string): Promise<void> {
    try {
      if (!url) return;
      const key = this._normalizeUrl(url);
      // If not loaded yet, attempt to load (key and url are the same)
      if (!this._buffers.has(key)) {
        await this.loadSample(key, key);
      }
      await this.playSample(key);
    } catch (e) {
      console.warn('playUrl failed for', url, e);
      // fallback to synth
      await this.playSample();
    }
  }

  /**
   * Unload a cached sample (free memory). Use the original URL as key.
   */
  public unloadSample(key: string): void {
    if (this._buffers.has(key)) this._buffers.delete(key);
  }

  /**
   * Adjust master volume (0.0 - 1.0). Defaults to 0.8 when AudioManager is initialized.
   */
  public setMasterVolume(v: number): void {
    if (!this._masterGain) return;
    // clamp
    const vol = Math.max(0, Math.min(1, v));
    this._masterGain.gain.value = vol;
  }

  /**
   * Play an audio buffer in a loop (by URL key). If the sample is not cached
   * it will be loaded first. Calling with the same url while already looping
   * will be a no-op.
   */
  public async playLoop(url: string): Promise<void> {
    // Backwards-compatible simple loop without spatialization
    return this.playLoopAt(url);
  }

  /**
   * Play a looping sound at a given source position. Volume will be attenuated
   * based on distance from listenerPos using a linear rolloff up to maxDistance.
   * If pos is omitted it behaves like the old playLoop (full volume).
   */
  public async playLoopAt(
    url: string,
    options?: {
      // pos can be a snapshot {x,y,z} or a live object (e.g. THREE.Object3D)
      pos?: Vector3 | THREE.Object3D;
      maxDistance?: number;
      curve?: number;
      volume?: number; // 0-100
    }
  ): Promise<void> {
    try {
      if (!url) return;
      const key = this._normalizeUrl(url);
      const pos = options?.pos;
      const maxDistance = options?.maxDistance ?? 50;
      const curve = options?.curve ?? 1;
      // normalize volume to 0..1 internally
      const volume = (options?.volume ?? 100) / 100;

      await this.ensureStarted();
      if (!this._ctx || !this._masterGain) return;

      // load buffer if needed
      if (!this._buffers.has(key)) {
        await this.loadSample(key, key);
      }
      const buffer = this._buffers.get(key);
      if (!buffer) return;

      const src = this._ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      // use private helper this._getPos(p) to extract coordinates if needed

      const g = this._ctx.createGain();
      // initial gain set to configured volume; engine will recompute per-frame
      g.gain.value = volume;

      src.connect(g);
      g.connect(this._masterGain);
      src.start(0);

      const arr = this._loopSources.get(key) || [];
      arr.push({ src, gain: g, pos, maxDistance, curve, volume });
      this._loopSources.set(key, arr);
    } catch (e) {
      console.warn('playLoopAt failed', url, e);
    }
  }

  /** Stop all active looping sounds */
  public stopAllLoops(): void {
    for (const entries of this._loopSources.values()) {
      for (const entry of entries) {
        try {
          entry.src.stop();
        } catch (e) {
          // ignore
        }
        try {
          entry.src.disconnect();
        } catch (e) {
          // ignore
        }
        try {
          entry.gain.disconnect();
        } catch (e) {
          // ignore
        }
      }
    }
    this._loopSources.clear();
  }

  /**
   * Play a single (non-looping) sample at a given position with distance attenuation.
   */
  public async playUrlAt(
    url: string,
    options?: {
      pos?: { x: number; y: number; z: number };
      listenerPos?: { x: number; y: number; z: number };
      maxDistance?: number;
      curve?: number;
      volume?: number; // 0-100
    }
  ): Promise<void> {
    try {
      if (!url) return;
      const key = this._normalizeUrl(url);
      const pos = options?.pos;
      const listenerPos = options?.listenerPos;
      const maxDistance = options?.maxDistance ?? 50;
      const curve = options?.curve ?? 1;
      const volume = (options?.volume ?? 100) / 100;

      await this.ensureStarted();
      if (!this._ctx || !this._masterGain) return;

      if (!this._buffers.has(key)) {
        await this.loadSample(key, key);
      }
      const buffer = this._buffers.get(key);
      if (!buffer) return;

      const src = this._ctx.createBufferSource();
      src.buffer = buffer;

      // per-source gain for attenuation
      const g = this._ctx.createGain();
      if (pos && listenerPos) {
        const d = Math.hypot(pos.x - listenerPos.x, pos.y - listenerPos.y, pos.z - listenerPos.z);
        const clamped = Math.max(0, Math.min(maxDistance, d));
        const linear = 1 - clamped / maxDistance;
        g.gain.value = Math.pow(linear, curve) * volume;
      } else {
        g.gain.value = 1 * volume;
      }

      src.connect(g);
      g.connect(this._masterGain);
      src.start(0);

      // cleanup when ended
      src.onended = () => {
        try {
          src.disconnect();
        } catch (e) {
          // ignore disconnect errors
        }
        try {
          g.disconnect();
        } catch (e) {
          // ignore disconnect errors
        }
      };
    } catch (e) {
      console.warn('playUrlAt failed', url, e);
      // fallback to non-spatial play
      await this.playUrl(url);
    }
  }

  /**
   * Update the gain of a currently looping sound based on a new listener position.
   * Call this from your main loop when the listener (player) moves.
   */
  public updateLoopVolume(
    url: string,
    listenerPos: { x: number; y: number; z: number },
    maxDistance = 50,
    curve = 1
  ): void {
    const key = this._normalizeUrl(url);
    const entries = this._loopSources.get(key);
    if (!entries || entries.length === 0) return;
    for (const entry of entries) {
      const pos = entry.pos;
      if (!pos) continue;
      const srcPos = this._getPos(pos);
      if (!srcPos) continue;
      const md = entry.maxDistance ?? maxDistance;
      const cv = entry.curve ?? curve;
      const vol = typeof entry.volume === 'number' ? entry.volume : 1;
      const d = Math.hypot(
        srcPos.x - listenerPos.x,
        srcPos.y - listenerPos.y,
        srcPos.z - listenerPos.z
      );
      const clamped = Math.max(0, Math.min(md, d));
      const linear = 1 - clamped / md;
      entry.gain.gain.value = Math.pow(linear, cv) * vol;
    }
  }

  /**
   * Recompute gain for all active looping sounds using their stored params.
   * Call from the main update loop with the listener position (player/camera).
   */
  public updateAllLoopVolumes(listenerPos: { x: number; y: number; z: number }): void {
    for (const entries of this._loopSources.values()) {
      for (const entry of entries) {
        const pos = entry.pos;
        if (!pos) continue;
        const srcPos = this._getPos(pos);
        if (!srcPos) continue;
        const md = entry.maxDistance ?? 50;
        const cv = entry.curve ?? 1;
        const vol = typeof entry.volume === 'number' ? entry.volume : 1;
        const d = Math.hypot(
          srcPos.x - listenerPos.x,
          srcPos.y - listenerPos.y,
          srcPos.z - listenerPos.z
        );
        const clamped = Math.max(0, Math.min(md, d));
        const linear = 1 - clamped / md;
        entry.gain.gain.value = Math.pow(linear, cv) * vol;
      }
    }
  }

  public async playSample(key?: string): Promise<void> {
    await this.ensureStarted();
    if (!this._ctx || !this._masterGain) return;

    // If requested sample exists, play it
    if (key && this._buffers.has(key)) {
      const buffer = this._buffers.get(key)!;
      const src = this._ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this._masterGain);
      src.start();
      return;
    }

    throw new Error('no sample');
  }

  public async playSynth(
    oscillator: {
      type: OscillatorType;
      frequency: number;
      startDelay?: number;
      ramps: {
        value: number;
        length: number;
      }[];
    },
    gain: {
      value: number;
      startDelay?: number;
      ramps: {
        value: number;
        length: number;
      }[];
    }
  ): Promise<void> {
    await this.ensureStarted();
    if (!this._ctx || !this._masterGain) return;

    // fallback synth
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = oscillator.type;
    osc.frequency.setValueAtTime(oscillator.frequency, now + (oscillator.startDelay || 0));
    for (const r of oscillator.ramps) {
      osc.frequency.exponentialRampToValueAtTime(
        r.value,
        now + (oscillator.startDelay || 0) + r.length
      );
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(gain.value, now + (gain.startDelay || 0));
    for (const r of gain.ramps) {
      g.gain.exponentialRampToValueAtTime(r.value, now + (gain.startDelay || 0) + r.length);
    }

    osc.connect(g);
    g.connect(this._masterGain);

    osc.start(now);
    osc.stop(now + 0.22);
  }
}
