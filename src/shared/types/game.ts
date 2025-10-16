// Core game types for Zombie Arena: Rebirth

/* Immutable interface template */

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}
export interface Rotation3 {
  x: number;
  y: number;
  z: number;
}

/* Player */
export interface Player {
  id: string;
  username: string;
  position: Vector3;
  rotation: Rotation3;
  health: number;
  maxHealth: number;
  // Used to track the state of the weapon
  weapon?: WeaponState;
  // I think i don't need it as every client has the same weapon definitions
  //weaponDefinition?: WeaponDefinition;
  isAlive: boolean;
  level?: number;
  xp?: number;
  coins?: number;
  // Backwards-compatible optional gameplay stats used by various modules
  kills?: number;
  damageDealt?: number;
  // legacy fields
  maxAmmo?: number;
  // keep server-only fields here; client UI extras not here
}

/* Weapon */

/**
 * This is the immutable weapon template definition
 *
 * It is different from Weapon which is a back-compat client-side template
 * and WeaponState which is the mutable runtime state of a weapon instance
 *
 * Example:
 * This interface describes the base stats of a weapon like "Pistol"
 * with all the info of the gun itself (damage, fire rate, magazine size, etc)
 */
export interface WeaponDefinition {
  // Unique template id
  readonly id: string;
  readonly name: string;
  // Per-shot damage (immutable)
  readonly damage: number;
  // Shots per second (immutable)
  readonly fireRate: number;
  // Units (immutable)
  readonly range: number;
  // Rounds per magazine (immutable)
  readonly magazineSize: number;
  // Total ammo the user can carry for this weapon (immutable)
  readonly totalAmmo: number;
  // Seconds (immutable)
  readonly reloadTime: number;
  readonly unlocked?: boolean;
  readonly cost?: number;
  readonly description?: string;
  // Optional URL to a shoot sound sample (client will load and play this when firing)
  readonly shootSound: string;
  readonly shootSoundVolume: number;
  // Optional gameplay flags (e.g. hitscan vs projectile)
  readonly isProjectile?: boolean;
  readonly projectileSpeed: number;
  readonly maxProjectileDistance: number;
  // If the weapon is currently available for use in the game
  // Weapon not available = banned
  readonly available: boolean;
}

export interface WeaponState {
  definitionId: string; // references a WeaponDefinition.id
  ammo: number;
  carriedAmmo: number; // mutable (ammo not in magazine)
  // optionally a server-side cooldown timestamp / rate limiting
  lastShotAt: number; // epoch ms (for server-side rate-limiting)
  reloadRemaining: number; // seconds remaining to complete reload
  powerUps: WeaponPowerUp[]; // active power-ups on this weapon
}

export interface WeaponPowerUp {
  // e.g. "double_damage", "infinite_ammo"
  type: WeaponPowerUpType;
  // Multiplier or absolute value depending on type
  value?: number;
  // Seconds, 0 = permanent
  duration: number;
  // Epoch ms when power-up expires
  expiresAt: number;
  // Optional numeric value for the power-up (e.g. damage multiplier, fireRate multiplier)
  // If omitted, weapon-specific defaults will be used (e.g. double_damage => 2)
}

export enum WeaponPowerUpType {
  DOUBLE_DAMAGE = 'double_damage',
  INFINITE_AMMO = 'infinite_ammo',
  RAPID_FIRE = 'rapid_fire',
  HEALTH_REGEN = 'health_regen',
}

/** Zombie */
export interface Zombie {
  id: string;
  type: ZombieType;
  position: Vector3;
  rotation: Rotation3;
  health: number;
  maxHealth: number;
  // Units per second
  speed: number;
  // optional damage for some zombie types
  damage?: number;
  idleSound: string;
  idleSoundVolume: number;
  isAlive: boolean;
  mutations?: ZombieMutation[];
}

export enum ZombieType {
  BASIC = 'basic',
  FAST = 'fast',
  TANK = 'tank',
  EXPLODER = 'exploder',
  INVISIBLE = 'invisible',
  SPITTER = 'spitter',
}

export enum ZombieMutation {
  SPEED_BOOST = 'speed_boost',
  HEALTH_BOOST = 'health_boost',
  DAMAGE_BOOST = 'damage_boost',
  EXPLOSIVE = 'explosive',
  INVISIBLE = 'invisible',
  REGENERATION = 'regeneration',
  ACID_SPIT = 'acid_spit',
}

export interface Wave {
  number: number;
  zombieCount: number;
  zombieTypes: ZombieType[];
  mutations: ZombieMutation[];
  isActive: boolean;
  timeRemaining: number;
  specialEvents: GameEvent[];
}

export interface GameEvent {
  id: string;
  type: EventType;
  duration: number;
  intensity: number;
  description: string;
  effects: EventEffect[];
}

export enum EventType {
  FOG = 'fog',
  ACID_RAIN = 'acid_rain',
  DARK_MODE = 'dark_mode',
  ZOMBIE_SPEED_BOOST = 'zombie_speed_boost',
  PLAYER_HEAL = 'player_heal',
  WEAPON_DAMAGE_BOOST = 'weapon_damage_boost',
  ZOMBIE_WEAKNESS = 'zombie_weakness',
}

export interface EventEffect {
  type: string;
  value: number;
  target: 'player' | 'zombie' | 'environment';
}

export interface GameState {
  gameId: string;
  players: Player[];
  zombies: Zombie[];
  currentWave: Wave;
  gamePhase: GamePhase;
  startTime: number;
  endTime?: number;
  totalKills: number;
  totalDamage: number;
  environment: EnvironmentState;
}

export enum GamePhase {
  LOBBY = 'lobby',
  PREPARATION = 'preparation',
  WAVE_ACTIVE = 'wave_active',
  WAVE_COMPLETE = 'wave_complete',
  GAME_OVER = 'game_over',
}

export interface EnvironmentState {
  fog: boolean;
  fogIntensity: number;
  lighting: number;
  weather: WeatherType;
  acidRain: boolean;
}

export enum WeatherType {
  CLEAR = 'clear',
  FOGGY = 'foggy',
  DARK = 'dark',
  ACID_RAIN = 'acid_rain',
}

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  effects: ShopItemEffect[];
  unlocked: boolean;
}

export enum ShopItemType {
  WEAPON = 'weapon',
  HEALTH = 'health',
  AMMO = 'ammo',
  BARRIER = 'barrier',
  PERK = 'perk',
}

export interface ShopItemEffect {
  type: ShopItemType;
  value: number | string | boolean | object | null;
  duration?: number;
}

export interface PlayerProgress {
  playerId: string;
  totalXp: number;
  level: number;
  totalKills: number;
  totalDamage: number;
  gamesPlayed: number;
  bestWave: number;
  unlockedWeapons: string[];
  unlockedSkins: string[];
  achievements: string[];
  coins: number;
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  requirement: number;
  type: AchievementType;
  reward: AchievementReward;
}

export enum AchievementType {
  KILLS = 'kills',
  WAVES = 'waves',
  DAMAGE = 'damage',
  SURVIVAL_TIME = 'survival_time',
  COINS_EARNED = 'coins_earned',
}

export interface AchievementReward {
  type: 'xp' | 'coins' | 'weapon' | 'skin';
  value: number | string;
}
