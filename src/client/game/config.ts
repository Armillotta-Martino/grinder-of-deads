import * as THREE from 'three';
import {
  EventType,
  GameEvent,
  GamePhase,
  Sound,
  WeaponDefinition,
  WeatherType,
  ZombieMutation,
  ZombieType,
} from '../../shared/types/game';
import { ColliderOptions } from './engine/collider/ColliderOptions';
import { ColliderType } from './engine/collider/ColliderType';

/**
 * Game configuration constants
 */
export class Config {
  public static readonly INITIAL_GAME_STATE = {
    gameId: `game_${Date.now()}`,
    players: [],
    zombies: [],
    currentWave: {
      number: 0,
      zombieCount: 0,
      zombieTypes: [],
      mutations: [],
      isActive: false,
      timeRemaining: 0,
      specialEvents: [],
    },
    gamePhase: GamePhase.LOBBY,
    startTime: Date.now(),
    totalKills: 0,
    totalDamage: 0,
    environment: {
      fog: false,
      fogIntensity: 0,
      lighting: 1,
      weather: WeatherType.CLEAR,
      acidRain: false,
    },
  };

  public static readonly STORAGE_KEY = 'devvit_game_settings_v1';

  //#region Physics

  // Ground / physics
  // Y coordinate of the ground (entities stand at y = 0 by default)
  public static readonly GROUND_Y = 0;
  // Gravity acceleration (units per second squared). Negative value.
  public static readonly GRAVITY = -9.81;
  // Maximum downward velocity (terminal velocity)
  public static readonly TERMINAL_VELOCITY = -50;
  
  //#endregion

  //#region Arena
  public static readonly ARENA_SIZE = 50;
  public static readonly ARENA_WALL_HEIGHT = 3;
  public static readonly ARENA_WALL_THICKNESS = 0.5;

  //#endregion

  //#region Wave
  public static readonly WAVE_PREPARATION_TIME = 30;

  public static readonly WAVE_INCREMENT_VALUE = 1;
  public static readonly NEXT_WAVE_INTERVAL_MS = 5000;

  //#endregion

  //#region Zombie
  public static readonly ZOMBIE_COLLIDER_OPTIONS = { type: ColliderType.BOX } as ColliderOptions;

  public static readonly ZOMBIE_SPAWN_INTERVAL_MS = 1000;

  public static readonly ZOMBIE_IDLE_SOUND = { url: 'sounds/effects/zombie_idle.mp3', volume: 60, maxDistance: 20 } as Sound;

  public static readonly ZOMBIE_SPAWN_HEIGHT = 1;

  public static readonly ZOMBIE_DEFAULT_GEOMETRY = new THREE.BoxGeometry(1, 1.5, 1);
  public static readonly ZOMBIE_DEFAULT_MATERIAL = new THREE.MeshStandardMaterial({
    color: 0x666666,
    emissive: 0x220000,
  });

  public static readonly ZOMBIE_UI_BAR_WIDTH = 1.0;
  public static readonly ZOMBIE_UI_BAR_HEIGHT = 0.12;
  public static readonly ZOMBIE_UI_BAR_DEPTH = 0.02;
  public static readonly ZOMBIE_UI_BAR_VISIBLE_DURATION_MS = 2000;

  public static readonly ZOMBIE_BASE_HEALTH = {
    [ZombieType.BASIC]: 50,
    [ZombieType.FAST]: 30,
    [ZombieType.TANK]: 150,
    [ZombieType.EXPLODER]: 40,
    [ZombieType.INVISIBLE]: 35,
    [ZombieType.SPITTER]: 60,
  };

  public static readonly ZOMBIE_MUTATION_HEALTH_BOOST = 1.5;

  public static readonly ZOMBIE_BASE_DAMAGE = {
    [ZombieType.BASIC]: 10,
    [ZombieType.FAST]: 8,
    [ZombieType.TANK]: 20,
    [ZombieType.EXPLODER]: 50,
    [ZombieType.INVISIBLE]: 12,
    [ZombieType.SPITTER]: 15,
  };

  public static readonly ZOMBIE_MUTATION_DAMAGE_BOOST = 1.5;

  public static readonly ZOMBIE_BASE_SPEED = {
    [ZombieType.BASIC]: 1,
    [ZombieType.FAST]: 2,
    [ZombieType.TANK]: 0.5,
    [ZombieType.EXPLODER]: 1.5,
    [ZombieType.INVISIBLE]: 2,
    [ZombieType.SPITTER]: 1,
  };

  public static readonly ZOMBIE_MUTATION_SPEED_BOOST = 1.5;

  public static readonly ZOMBIE_COLLIDER_SEPARATION_DISTANCE = 1.2;
  public static readonly ZOMBIE_COLLIDER_SEPARATION_STRENGTH = 2.0;

  public static GET_ZOMBIE_GENERATION_NUMBER(waveNumber: number): number {
    return Math.min(5 + waveNumber * 2, 50);
  }

  public static GET_ZOMBIE_TYPES_FOR_WAVE(waveNumber: number): ZombieType[] {
    const types: ZombieType[] = [ZombieType.BASIC];

    if (waveNumber >= 3) types.push(ZombieType.FAST);
    if (waveNumber >= 5) types.push(ZombieType.TANK);
    if (waveNumber >= 7) types.push(ZombieType.EXPLODER);
    if (waveNumber >= 10) types.push(ZombieType.INVISIBLE);
    if (waveNumber >= 12) types.push(ZombieType.SPITTER);

    return types;
  }

  public static GET_ZOMBIE_MUTATIONS_FOR_WAVE(waveNumber: number): ZombieMutation[] {
    const mutations: ZombieMutation[] = [];

    if (waveNumber >= 4) mutations.push(ZombieMutation.SPEED_BOOST);
    if (waveNumber >= 6) mutations.push(ZombieMutation.HEALTH_BOOST);
    if (waveNumber >= 8) mutations.push(ZombieMutation.DAMAGE_BOOST);
    if (waveNumber >= 10) mutations.push(ZombieMutation.REGENERATION);

    return mutations;
  }

  //#endregion

  //#region Zombie Rewards
  public static readonly ONE_ZOMBIE_KILL_SCORE_INCREMENT = 1;
  public static readonly ONE_ZOMBIE_KILL_XP_INCREMENT = 5;
  public static readonly ONE_ZOMBIE_KILL_COIN_INCREMENT = 10;
  //#endregion

  //#region Shop
  public static readonly SHOP_POSITION = { x: 0, y: 0, z: 0 };
  public static readonly SHOP_COLLIDER_TRIGGER_OPTIONS = {
    type: ColliderType.SPHERE,
    radius: 2.2,
    isTrigger: true,
  };

  public static readonly SHOP_CUBE_SIZE = 1.8;
  public static readonly SHOP_CUBE_MATERIAL = new THREE.MeshStandardMaterial({
    color: 0xffdd00,
    metalness: 0.1,
    roughness: 0.6,
  });

  public static readonly SHOP_CANVAS_WIDTH = 256;
  public static readonly SHOP_CANVAS_HEIGHT = 128;

  //#endregion

  //#region Player
  public static readonly PLAYER_COLLIDER_OPTIONS = { type: ColliderType.BOX } as ColliderOptions;

  public static readonly PLAYER_DEFAULT_MIN_CAMERA_ANGLE_Y = -Math.PI / 4; // -45 degrees
  public static readonly PLAYER_DEFAULT_MAX_CAMERA_ANGLE_Y = Math.PI / 3; // 60 degrees

  public static readonly PLAYER_WALK_SPEED = 8;
  //public static readonly PLAYER_RUN_SPEED = 12;

  public static readonly PLAYER_CAMERA_DISTANCE = 6;
  // Player eye height
  public static readonly PLAYER_CAMERA_HEIGHT = 1.5;

  public static readonly PLAYER_DEATH_COLOR = 0x666666;
  public static readonly PLAYER_DEATH_EMISSION_COLOR = 0x000000;

  public static readonly PLAYER_CAMERA_FOV = 75;
  public static readonly PLAYER_CAMERA_NEAR = 0.1;
  public static readonly PLAYER_CAMERA_FAR = 1000;
  public static readonly PLAYER_CAMERA_SENSITIVITY = 0.002;
  public static readonly PLAYER_CAMERA_DEFAULT_DISTANCE = 5;
  public static readonly PLAYER_CAMERA_DEFAULT_HEIGHT = 2;
  public static readonly PLAYER_DEFAULT_GEOMETRY = new THREE.BoxGeometry(1, 1.8, 0.5);
  public static readonly PLAYER_DEFAULT_MATERIAL = new THREE.MeshStandardMaterial({
    color: 0x00ff88,
    emissive: 0x001100,
  });

  //#endregion

  //#region Lighting

  public static readonly AMBIENT_LIGHT = new THREE.AmbientLight(0x404040, 0.6);

  public static readonly DIRECTIONAL_LIGHT = new THREE.DirectionalLight(0xffffff, 0.8);
  public static readonly DIRECTIONAL_LIGHT_POSITION = new THREE.Vector3(10, 20, 10);
  public static readonly DIRECTIONAL_LIGHT_SHADOW_MAP_SIZE = 2048;

  //#endregion

  //#region Game Events
  public static GET_SPECIAL_EVENTS_FOR_WAVE(waveNumber: number): GameEvent[] {
    const events: GameEvent[] = [];

    if (waveNumber >= 5 && Math.random() < 0.3) {
      events.push({
        id: `fog_${Date.now()}`,
        type: EventType.FOG,
        duration: 60,
        intensity: 0.5,
        description: 'Thick fog reduces visibility',
        effects: [{ type: 'visibility', value: -0.5, target: 'environment' }],
      });
    }

    if (waveNumber >= 8 && Math.random() < 0.2) {
      events.push({
        id: `acid_rain_${Date.now()}`,
        type: EventType.ACID_RAIN,
        duration: 45,
        intensity: 0.3,
        description: 'Acid rain damages players over time',
        effects: [{ type: 'damage_over_time', value: 1, target: 'player' }],
      });
    }

    return events;
  }

  //#endregion

  //#region Weapons
  public static readonly WEAPON_DEFAULT_PROJECTILE_SPEED = 0;
  public static readonly WEAPON_DEFAULT_RANGE = 0;

  // Weapon templates - immutable templates that describe weapons
  // Use local constants for magazine sizes so we can compute derived values
  // Keep immutable weapon templates here and produce fresh clones for
  // runtime ownership. This prevents shared mutable ammo state across players.
  public static readonly PISTOL_MAG = 12;
  public static readonly PISTOL_TEMPLATE: WeaponDefinition = {
    id: 'pistol',
    name: 'Pistol',
    damage: 25,
    fireRate: 2,
    range: 30,
    magazineSize: Config.PISTOL_MAG,
    totalAmmo: Config.PISTOL_MAG * 5,
    reloadTime: 2,
    unlocked: true,
    cost: 0,
    description: 'Standard issue sidearm',
    shootSound: { url: 'sounds/effects/pistol_shot.mp3', volume: 100, maxDistance: 100 } as Sound,
    isProjectile: true,
    projectileSpeed: 50,
    maxProjectileDistance: 5000,
    available: true,
  };

  public static readonly PISTOL_FAST_MAG = 15;
  public static readonly PISTOL_FAST_TEMPLATE: WeaponDefinition = {
    id: 'pistol2',
    name: 'Pistol2',
    damage: 30,
    fireRate: 4,
    range: 50,
    magazineSize: Config.PISTOL_FAST_MAG,
    totalAmmo: Config.PISTOL_FAST_MAG * 5,
    reloadTime: 2,
    unlocked: false,
    cost: 100,
    description: 'Standard issue sidearm',
    shootSound: { url: 'sounds/effects/pistol_2_shot.wav', volume: 100, maxDistance: 100 } as Sound,
    isProjectile: true,
    projectileSpeed: 50,
    maxProjectileDistance: 5000,
    available: true,
  };

  public static readonly TEMPLATE_MAP: Record<string, WeaponDefinition> = {
    [Config.PISTOL_TEMPLATE.id]: Config.PISTOL_TEMPLATE,
    [Config.PISTOL_FAST_TEMPLATE.id]: Config.PISTOL_FAST_TEMPLATE,
  };

  //#endregion

  //#region Bullets
  public static readonly BULLET_GEOMETRY = new THREE.SphereGeometry(0.1, 8, 8);
  public static readonly BULLET_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xffff00 });
  
  //#endregion

    public static readonly MENU_CAMERA_FOV = 75;
  public static readonly MENU_CAMERA_NEAR = 0.1;
  public static readonly MENU_CAMERA_FAR = 1000;

  public static readonly MENU_CAMERA_POSITION = new THREE.Vector3(0, 15, 20);
}
