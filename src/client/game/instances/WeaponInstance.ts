import {
  Sound,
  WeaponDefinition,
  WeaponPowerUp,
  WeaponPowerUpType,
  WeaponState,
} from '../../../shared/types/game';
import { Config } from '../config';

/**
 * WeaponInstance
 *
 * Runtime wrapper for a Weapon template. Keeps mutable state (ammo, reload,
 * power-ups) separate from the immutable template. Intended to be owned by the
 * Player controller or PlayerInstance so multiple players don't share ammo.
 */
export class WeaponInstance {
  /* Weapon template (immutable) */
  private _template: WeaponDefinition;

  /** The current state of the weapon (ammo, reload, power-ups) */
  private _state: WeaponState;
  /** Get the current weapon state */
  get state(): WeaponState {
    return this._state;
  }

  /** Get the bullet speed */
  get bulletSpeed(): number {
    return this._template.projectileSpeed || Config.WEAPON_DEFAULT_PROJECTILE_SPEED;
  }

  /** Get the bullet range */
  get bulletRange(): number {
    return this._template.range || Config.WEAPON_DEFAULT_RANGE;
  }

  /** Get the current ammo count */
  get ammo(): number {
    return this._state.ammo;
  }

  /** Get the carried ammo count */
  get carriedAmmo(): number {
    return this._state.carriedAmmo;
  }

  /** Get the reload time */
  get reloadTime(): number {
    return this._template.reloadTime;
  }

  /** Get the remaining reload time */
  get reloadRemaining(): number {
    return this._state.reloadRemaining;
  }
  /** Set the remaining reload time */
  set reloadRemaining(v: number) {
    this._state.reloadRemaining = v;
  }

  /** Get whether the weapon is currently reloading */
  get isReloading(): boolean {
    return this.state.reloadRemaining > 0;
  }

  /** Get the active power-ups */
  get powerUps(): WeaponPowerUp[] {
    return this.state.powerUps;
  }
  /** Set the active power-ups */
  set powerUps(v: WeaponPowerUp[]) {
    this.state.powerUps = v;
  }

  /** Get the projectile speed */
  get projectileSpeed(): number {
    return this._template.projectileSpeed || Config.WEAPON_DEFAULT_PROJECTILE_SPEED;
  }
  
  /** Get the weapon range */
  get range(): number {
    return this._template.range || Config.WEAPON_DEFAULT_RANGE;
  }
  
  /** Get the fire rate */
  get fireRate(): number {
    return this._template.fireRate;
  }
  
  /** Get the shoot sound */
  get shootSound(): Sound {
    return this._template.shootSound;
  }

  /**
   * Constructor
   * @param template WeaponDefinition template to instantiate from
   */
  constructor(template: WeaponDefinition) {
    // keep a local copy so template remains immutable
    this._template = { ...template };

    // Initialize state
    // Initialize the canonical WeaponState object from the immutable template.
    // Use explicit fields to satisfy the WeaponState interface.
    this._state = {
      definitionId: this._template.id,
      currentInMagazine: this._template.magazineSize,
      carriedAmmo: Math.max(0, this._template.totalAmmo - this._template.magazineSize),
      // Back-compat/UI fields
      ammo: this._template.magazineSize,
      maxAmmo: this._template.totalAmmo,
      name: this._template.name,
      // Required runtime fields
      lastShotAt: 0,
      reloadRemaining: 0,
      powerUps: [],
      // id is used in some code paths; provide a stable identifier
      // TODO I think it's better a UUID
      id: this._template.id,
    } as WeaponState;
  }

  /**
   * Check if the weapon can fire now
   * @returns Whether the weapon can fire now (ammo, cooldown, not reloading)
   */
  public canFire(): boolean {
    if (this.state.reloadRemaining > 0) return false;
    if (this.state.ammo <= 0) return false;

    const now = performance.now();
    const elapsed = (now - this.state.lastShotAt) / 1000;
    const effectiveFireRate = this.calculateFireRate();
    return elapsed >= 1 / effectiveFireRate;
  }

  /**
   * Attempt to fire a bullet. Returns success and the computed damage when fired.
   * @returns { success: boolean; damage?: number }
   */
  public fire(): { success: boolean; damage?: number } {
    // Check if we can fire
    if (!this.canFire()) return { success: false };

    // Update last shot time and reduce ammo
    this.state.lastShotAt = performance.now();
    this.updateAmmo();

    // Set the damage, applying any power-ups
    const dmg = this.calculateDamage();
    return { success: true, damage: dmg };
  }

  /**
   * Start the reload process
   */
  public startReload(): void {
    this.reloadRemaining = this._template.reloadTime;
  }

  /**
   * Immediately reload the weapon
   */
  public reloadImmediate(): void {
    // Load as much as possible into the magazine (respect carried ammo)
    const spaceInMagazine = this._template.magazineSize - this.state.ammo;
    const toLoad = Math.min(spaceInMagazine, this.state.carriedAmmo);

    // Increase ammo in magazine and decrease carried ammo using helper (respects INFINITE_AMMO)
    this.state.ammo += toLoad;
    this.state.carriedAmmo = this.calculateCarriedAmmo(toLoad);

    this.state.reloadRemaining = 0;
  }

  /**
   * Update the weapon state
   * @param deltaTime Time since last update in seconds
   */
  public update(deltaTime: number): void {
    if (this.state.reloadRemaining > 0) {
      this.state.reloadRemaining = Math.max(0, this.state.reloadRemaining - deltaTime);
      if (this.state.reloadRemaining === 0) {
        this.reloadImmediate();
      }
    }
    // Clean up expired power-ups each tick
    this._removeExpiredPowerUps();
  }

  /* Power up */

  /**
   * Apply a power-up to this weapon instance. If the same power-up type
   * is already active we ignore the new one
   * @param powerUp The power-up to apply
   * @returns
   */
  public applyPowerUp(powerUp: WeaponPowerUp): void {
    // ignore unknown types gracefully
    switch (powerUp.type) {
      case WeaponPowerUpType.DOUBLE_DAMAGE:
      case WeaponPowerUpType.INFINITE_AMMO:
      case WeaponPowerUpType.RAPID_FIRE:
        // fallthrough - handled below
        break;
      default:
        console.warn(`Unknown power-up type: ${powerUp.type}`);
        return;
    }

    // If duration === 0 treat as permanent -> set expiresAt = Infinity
    const now = performance.now();
    const expiresAt = powerUp.duration === 0 ? Infinity : now + powerUp.duration * 1000;

    // Already active? ignore
    if (this.state.powerUps.find((p) => p.type === powerUp.type && p.expiresAt > now)) return;

    // Push a copy with computed expiresAt (preserve any provided value)
    if (typeof powerUp.value === 'number') {
      this.state.powerUps.push({
        type: powerUp.type,
        duration: powerUp.duration,
        expiresAt,
        value: powerUp.value,
      });
    } else {
      this.state.powerUps.push({ type: powerUp.type, duration: powerUp.duration, expiresAt });
    }
  }

  /**
   * Check if a power-up of the given type is currently active
   * @param type Type of power-up to check
   * @returns Returns true if active
   */
  private _isPowerUpActive(type: WeaponPowerUpType): boolean {
    const now = performance.now();
    return this.state.powerUps.some((p) => p.type === type && p.expiresAt > now);
  }

  /**
   * Remove any expired power-ups from the list
   */
  private _removeExpiredPowerUps(): void {
    const now = performance.now();
    if (this.state.powerUps.length === 0) return;
    const before = this.state.powerUps.length;
    this.state.powerUps = this.state.powerUps.filter((p) => p.expiresAt > now || p.duration === 0);
    const after = this.state.powerUps.length;
    if (before !== after) {
      // optional debug
      // console.debug(`WeaponInstance: removed ${before - after} expired power-ups`);
    }
  }

  /** Power up calculations */

  /**
   * Calculate the damage dealt by this weapon instance
   * @returns The calculated damage
   */
  public calculateDamage(): number {
    let dmg = this._template.damage;
    // DOUBLE_DAMAGE power-up increase the damage
    if (this._isPowerUpActive(WeaponPowerUpType.DOUBLE_DAMAGE)) {
      // find the active power-up (prefer the first non-expired)
      const now = performance.now();
      const pu = this.state.powerUps.find(
        (p) => p.type === WeaponPowerUpType.DOUBLE_DAMAGE && p.expiresAt > now
      );
      const multiplier = pu && typeof pu.value === 'number' ? pu.value : 1;
      dmg *= multiplier;
    }
    return dmg;
  }

  /**
   * Calculate the fire rate of this weapon instance
   * @returns The calculated fire rate
   */
  public calculateFireRate(): number {
    let fireRate = this._template.fireRate;
    // RAPID_FIRE power-up increase the fire rate
    if (this._isPowerUpActive(WeaponPowerUpType.RAPID_FIRE)) {
      // find the active power-up (prefer the first non-expired)
      const now = performance.now();
      const pu = this.state.powerUps.find(
        (p) => p.type === WeaponPowerUpType.RAPID_FIRE && p.expiresAt > now
      );
      const multiplier = pu && typeof pu.value === 'number' ? pu.value : 1;
      fireRate *= multiplier;
    }
    return fireRate;
  }

  /**
   * Calculate the ammo count after applying a decrease
   * @param decrease The amount to decrease the ammo by
   * @returns The projected ammo count
   */
  public calculateAmmo(decrease: number = 1): number {
    // Return projected ammo after decreasing by `decrease` (does not mutate state)
    if (this._isPowerUpActive(WeaponPowerUpType.INFINITE_AMMO)) {
      return this.state.ammo; // infinite - do not change ammo count
    }
    return Math.max(0, this.state.ammo - decrease);
  }

  /**
   * Calculate the carried ammo count after applying a decrease
   * @param decrease The amount to decrease the carried ammo by
   * @returns The projected carried ammo count
   */
  public calculateCarriedAmmo(decrease: number = 1): number {
    // Return projected ammo after decreasing by `decrease` (does not mutate state)
    if (this._isPowerUpActive(WeaponPowerUpType.INFINITE_AMMO)) {
      return this.state.carriedAmmo; // infinite - do not change ammo count
    }
    return Math.max(0, this.state.carriedAmmo - decrease);
  }

  /**
   * Update the ammo and carried ammo value
   * @param decrease Decrement value
   */
  public updateAmmo(decrease: number = 1): void {
    this.state.ammo = this.calculateAmmo(decrease);
    // Like this it goes down when shooting but i think it's better to remove them all together on reload
    //this.state.carriedAmmo = this.calculateCarriedAmmo(decrease);
  }
}
