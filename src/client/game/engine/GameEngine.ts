import * as THREE from 'three';
import {
  GameState,
  Player,
  Zombie,
  Wave,
  GamePhase,
  Vector3,
  ZombieType,
} from '../../../shared/types/game';
import { dbg } from '../../../shared/debug';
import { ColliderInstance } from './collider/ColliderInstance';
import { colliderManager } from './collider/ColliderManager';
import { PlayerInstance } from '../instances/PlayerInstance';
import { ZombieInstance } from '../instances/ZombieInstance';
import { BulletInstance } from '../instances/BulletInstance';
import { ArenaInstance } from '../instances/ArenaInstance';
import { ShopInstance } from '../instances/ShopInstance';
import { AudioManager } from './audio/AudioManager';
import { Config } from '../config';
import { ZombieUtils } from './zombie/ZombieUtils';

/**
 * GameEngine singleton class
 */
export class GameEngine {
  /** Singleton instance of the GameEngine */
  private static _instance: GameEngine;
    /**
   * Get the singleton instance of the GameEngine
   * @param scene - The Three.js scene
   * @param camera - The Three.js camera
   * @param renderer - The Three.js renderer
   * @returns The singleton instance of the GameEngine
   */
  public static getInstance(
    scene?: THREE.Scene,
    camera?: THREE.PerspectiveCamera,
    renderer?: THREE.WebGLRenderer
  ): GameEngine {
    if (!GameEngine._instance) {
      if (!scene || !camera || !renderer) {
        throw new Error(
          'GameEngine not initialized: scene, camera and renderer must be provided on first getInstance() call'
        );
      }
      GameEngine._instance = new GameEngine(scene, camera, renderer);
    }
    return GameEngine._instance;
  }

  /** Three.js scene instance */
  private _scene: THREE.Scene;
  /** Menu camera for the game */
  private _menuCamera: THREE.PerspectiveCamera;
  /** Game renderer */
  private _renderer: THREE.WebGLRenderer;
  /** Current game state */
  private _gameState: GameState;
  get gameState(): GameState {
    return this._gameState;
  }

  /** Flag indicating if the game has started */
  private _isGameStarted: boolean = false;
  /** Get if the game has started */
  get isGameStarted(): boolean {
    return this._isGameStarted;
  }
  /** Set if the game has started */
  set isGameStarted(value: boolean) {
    this._isGameStarted = value;
  }

  /** Flag indicating if the game is paused */
  private _isGamePaused: boolean = false;
  /** Get if the game is paused */
  get isGamePaused(): boolean {
    return this._isGamePaused;
  }
  /**
   * Pause the game
   */
  public pause(): void {
    this._isGamePaused = true;
  }
  /**
   * Resume the game
   */
  public resume(): void {
    this._isGamePaused = false;
  }

  /** Flag indicating if the game is over */
  private _isGameOver: boolean = false;
  /** Get if the game is over */
  get isGameOver(): boolean {
    return this._isGameOver;
  }
  /** Set if the game is over */
  set isGameOver(value: boolean) {
    this._isGameOver = value;
  }

  // #region Instance Maps

  /** Map of player instances */
  private _players: Map<string, PlayerInstance> = new Map();
  /**
   * Add a player to the game
   * @param player Player to add
   */
  public addPlayer(player: Player): void {
    this._gameState.players.push(player);

    const instance = new PlayerInstance(player, this._scene);
    this._players.set(player.id, instance);
    // Set the active camera to the new player instance's camera
    this._activeCamera = instance.camera;

    dbg('player added', { id: player.id, pos: player.position });
  }
  /**
   * Get the active player instance
   * @returns Active player instance or undefined if not found
   */
  public getActivePlayerInstance(): PlayerInstance | undefined {
    return Array.from(this._players.values()).find((p) => p.camera === this._activeCamera);
  }

  /** Map of zombie instances */
  private _zombies: Map<string, ZombieInstance> = new Map();
  /**
   * Spawn a zombie in the game
   * @param zombie Zombie to spawn
   */
  public spawnZombie(zombie: Zombie): void {
    this._gameState.zombies.push(zombie);
    
    const instance = new ZombieInstance(zombie, this._scene);
    this._zombies.set(zombie.id, instance);

    dbg('zombie spawned', { id: zombie.id, type: zombie.type, pos: zombie.position });
  }

  /** Set of bullet instances */
  private _bullets: Set<BulletInstance> = new Set();
  /**
   * Add a bullet instance to the game
   * @param bullet Bullet instance
   */
  public addBullet(bullet: BulletInstance): void {
    this._bullets.add(bullet);
  }
  /**
   * Remove a bullet instance from the game
   * @param bullet Bullet instance
   */
  public removeBullet(bullet: BulletInstance): void {
    this._bullets.delete(bullet);
  }

  /** Shop instance */
  private _shop?: ShopInstance;
  /**
   * Get the shop instance
   * @returns Shop instance or undefined if not created
   */
  public getShopInstance(): ShopInstance | undefined {
    return this._shop;
  }

  // #endregion

  /** Last update time */
  private _lastUpdateTime: number = 0;
  /** Animation frame ID */
  private _animationId: number = 0;

  /** Number of zombies pending spawn */
  private _pendingSpawns: number = 0;

  /** Camera currently used for rendering (can be menu camera or a player camera) */
  private _activeCamera!: THREE.PerspectiveCamera;
  /** Get the active camera */
  get activeCamera(): THREE.PerspectiveCamera {
    return this._activeCamera;
  }
  /** Set the active camera */
  set activeCamera(camera: THREE.PerspectiveCamera) {
    this._activeCamera = camera;
  }

  /**
   * Constructor for the GameEngine
   * @param scene Three.js scene
   * @param menuCamera Menu camera
   * @param renderer WebGL renderer
   */
  constructor(
    scene: THREE.Scene,
    menuCamera: THREE.PerspectiveCamera,
    renderer: THREE.WebGLRenderer
  ) {
    this._scene = scene;
    this._menuCamera = menuCamera;
    this._renderer = renderer;
    this._gameState = this._createInitialGameState();

    // start with the menu camera as the active camera
    this._activeCamera = this._menuCamera;

    // Use Arena class (Arena creates plane + walls)
    new ArenaInstance(this._scene, Config.ARENA_SIZE);
    // Create shop instance in the center of the arena
    this._shop = new ShopInstance(this._scene, Config.SHOP_POSITION);

    // Setup lighting
    this._setupLighting();
  }

  /**
   * Create the initial game state
   * @returns Initial game state
   */
  private _createInitialGameState(): GameState {
    return Config.INITIAL_GAME_STATE;
  }

  /**
   * Setup scene lighting
   */
  private _setupLighting(): void {
    // Ambient light
    const ambientLight = Config.AMBIENT_LIGHT;
    this._scene.add(ambientLight);

    // Main directional light
    const directionalLight = Config.DIRECTIONAL_LIGHT;
    directionalLight.position.set(
      Config.DIRECTIONAL_LIGHT_POSITION.x,
      Config.DIRECTIONAL_LIGHT_POSITION.y,
      Config.DIRECTIONAL_LIGHT_POSITION.z
    );
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = Config.DIRECTIONAL_LIGHT_SHADOW_MAP_SIZE;
    directionalLight.shadow.mapSize.height = Config.DIRECTIONAL_LIGHT_SHADOW_MAP_SIZE;
    // Add light to the scene
    this._scene.add(directionalLight);

    // Enable shadows
    this._renderer.shadowMap.enabled = true;
    this._renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  /**
   * Start a new wave of zombies
   * @param waveNumber Wave number to start
   */
  public startWave(waveNumber: number): void {
    // Initialize wave and enter preparation. The preparation countdown is
    // driven inside updateGameState so it never goes negative.
    this._gameState.currentWave = this._generateWave(waveNumber);
    this._gameState.gamePhase = GamePhase.PREPARATION;
    this._gameState.currentWave.timeRemaining = Config.WAVE_PREPARATION_TIME;
    // set pendingSpawns to the number of zombies that will be created for this wave
    this._pendingSpawns = this._gameState.currentWave.zombieCount;
    dbg('wave prep', {
      num: waveNumber,
      time: Config.WAVE_PREPARATION_TIME,
      pendingSpawns: this._pendingSpawns,
    });
  }

  /**
   * Generate a new wave of zombies
   * @param waveNumber Wave number to generate
   * @returns Generated wave
   */
  private _generateWave(waveNumber: number): Wave {
    const baseZombieCount = Config.GET_ZOMBIE_GENERATION_NUMBER(waveNumber);
    const zombieTypes = Config.GET_ZOMBIE_TYPES_FOR_WAVE(waveNumber);
    const mutations = Config.GET_ZOMBIE_MUTATIONS_FOR_WAVE(waveNumber);
    const specialEvents = Config.GET_SPECIAL_EVENTS_FOR_WAVE(waveNumber);

    return {
      number: waveNumber,
      zombieCount: baseZombieCount,
      zombieTypes,
      mutations,
      isActive: false,
      timeRemaining: Config.WAVE_PREPARATION_TIME,
      specialEvents,
    };
  }

  /**
   * Spawn all zombies for the current wave with staggered delays
   */
  private _spawnWaveZombies(): void {
    const { currentWave } = this._gameState;

    for (let i = 0; i < currentWave.zombieCount; i++) {
      const delay = i * Config.ZOMBIE_SPAWN_INTERVAL_MS;
      setTimeout(() => {
        this._spawnSingleZombie();
      }, delay);
    }
  }

  /**
   * Spawn a single zombie for the current wave
   */
  private _spawnSingleZombie(): void {
    // Get the current wave and select a random zombie type and mutations
    const { currentWave } = this._gameState;
    const zombieType =
      currentWave.zombieTypes[Math.floor(Math.random() * currentWave.zombieTypes.length)];
    const mutations = ZombieUtils.getRandomMutations(currentWave.mutations);

    // Create the zombie instance
    const zombie: Zombie = {
      id: `zombie_${Date.now()}_${Math.random()}`,
      type: zombieType ?? ZombieType.BASIC,
      position: ZombieUtils.getRandomSpawnPosition(),
      rotation: { x: 0, y: 0, z: 0 },
      health: ZombieUtils.getZombieHealth(zombieType ?? ZombieType.BASIC, mutations),
      maxHealth: ZombieUtils.getZombieHealth(zombieType ?? ZombieType.BASIC, mutations),
      speed: ZombieUtils.getZombieSpeed(zombieType ?? ZombieType.BASIC, mutations),
      damage: ZombieUtils.getZombieDamage(zombieType ?? ZombieType.BASIC, mutations),
      idleSound: Config.ZOMBIE_IDLE_SOUND,
      mutations,
      isAlive: true,
    };

    // Spawn the zombie in the game
    this.spawnZombie(zombie);
    // One less pending spawn since we've just created one
    if (this._pendingSpawns > 0) this._pendingSpawns--;
  }

  // #region Game Loop

  /**
   * Update the game state
   * @param deltaTime Time since the last update
   * @returns 
   */
  public update(deltaTime: number): void {
    // Skip updates if the game is paused
    if (this.isGamePaused) return;

    // Apply gravity first so vertical positions are up-to-date
    this._applyGravity(deltaTime);

    // Update all game systems
    this._updatePlayers(deltaTime);
    this._updateBullets(deltaTime);
    this._updateZombies(deltaTime);
    this._updateGameState(deltaTime);
    this._updateAnimations(deltaTime);
    this._updateAudio();

    // Perform collision resolution to prevent overlap
    this._resolveCollisions();
  }

  /**
   * Update audio subsystem
   * @returns
   */
  private _updateAudio(): void {
    try {
      // Determine listener position: prefer the active player instance's
      // position if available.
      let listenerPos: { x: number; y: number; z: number } | undefined;

      try {
        // Try to get the active player instance's position
        const playerEntry = this.getActivePlayerInstance();
        if (playerEntry) {
          const mesh = playerEntry.mesh;
          listenerPos = { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z };
        }
      } catch (_err) {
        // Defensive: ignore errors resolving player mesh to avoid breaking the
        // main loop; we'll fall back to the camera below.
        dbg('audio update: failed to get player mesh for listener position');
      }

      // If no player-mapped listener found, use the active camera position as
      // a reasonable global listener. This works well for top-down or shared
      // camera setups where no per-player camera exists.
      if (!listenerPos && this._activeCamera) {
        const c = this._activeCamera.position;
        listenerPos = { x: c.x, y: c.y, z: c.z };
      }

      if (listenerPos) {
        // Drive per-instance attenuation updates. AudioManager holds the
        // registry of AudioInstances created by game entities; calling
        // updateAll() lets each instance update its GainNode for the current
        // frame, keeping looped sounds in sync with moving sources/listener.
        AudioManager.getInstance().updateAll(listenerPos);
      }
    } catch (e) {
      // Keep the game loop robust: ignore audio subsystem errors here so
      // that audio failures do not crash or halt the simulation.
      dbg('audio update failed', e);
    }
  }

  /**
   * Apply gravity to all affected colliders
   * @param deltaTime Time since the last update
   */
  private _applyGravity(deltaTime: number): void {
    // Delegate gravity application to each collider instance so the logic
    // is encapsulated. After moving the mesh we still need to sync any
    // player/zombie GameState entries that belong to that mesh.
    const all = colliderManager.getAll();
    for (const col of all) {
      if (!col) continue;
      try {
        col.applyGravity(deltaTime);

        // After movement, if this collider belongs to a player or zombie
        // update the authoritative GameState so UI and networking reflect it.
        const mesh = col.mesh as THREE.Object3D;
        const playerEntry = Array.from(this._players.entries()).find(([, inst]) => inst.mesh === mesh);
        if (playerEntry) {
          const pid = playerEntry[0];
          const player = this._gameState.players.find((p) => p.id === pid);
          if (player) player.position.y = mesh.position.y;
        }

        const zombieEntry = Array.from(this._zombies.entries()).find(([, inst]) => inst.mesh === mesh);
        if (zombieEntry) {
          const zid = zombieEntry[0];
          const zombie = this._gameState.zombies.find((z) => z.id === zid);
          if (zombie) zombie.position.y = mesh.position.y;
        }
      } catch (e) {
        // per-collider failures should not halt engine
      }
    }
  }

  /**
   * Update animations for the current frame
   * @param deltaTime Time elapsed since the last frame
   */
  private _updateAnimations(deltaTime: number): void {
    // advance shop animations if any (ShopInstance exposes update)
    if (this._shop) {
      try {
        (this._shop as ShopInstance).update(deltaTime);
      } catch (e) {
        // ignore if update is not present at runtime
      }
    }
  }

  /**
   * Update the player entities
   * @param _deltaTime Time elapsed since the last frame
   */
  private _updatePlayers(_deltaTime: number): void {
    this._gameState.players.forEach((player) => {
      if (!player.isAlive) return;
      const entity = this._players.get(player.id);
      if (entity) {
        entity.updateFromState();
      }
    });
  }

  /**
   * Update the bullet entities
   * @param deltaTime Time elapsed since the last frame
   */
  private _updateBullets(deltaTime: number): void {
    // Iterate a copy to allow bullets to remove themselves during update
    const bullets = Array.from(this._bullets.values());
    for (const b of bullets) {
      try {
        b.update(deltaTime);
      } catch (e) {
        // swallow bullet update errors to avoid breaking game loop
      }
    }
  }

  /**
   * Update the zombie entities
   * @param deltaTime Time elapsed since the last frame
   */
  private _updateZombies(deltaTime: number): void {
    this._gameState.zombies.forEach((zombie) => {
      if (!zombie.isAlive) return;

      // Simple AI: move towards nearest player
      const nearestPlayer = this._findNearestPlayer(zombie.position);
      if (nearestPlayer) {
        const direction = this._calculateDirection(zombie.position, nearestPlayer.position);
        const moveDistance = zombie.speed * deltaTime;

        zombie.position.x += direction.x * moveDistance;
        zombie.position.z += direction.z * moveDistance;

        // Basic separation using colliders so zombies don't stack on top of each other
        const separationDistance = Config.ZOMBIE_COLLIDER_SEPARATION_DISTANCE;
        const separationStrength = Config.ZOMBIE_COLLIDER_SEPARATION_STRENGTH;
        const all = colliderManager.getAll();
        const myEntity = this._zombies.get(zombie.id);
        const myMesh = myEntity ? myEntity.mesh : undefined;
        all.forEach((otherCol) => {
          if (!otherCol) return;
          const otherMesh = otherCol.mesh as THREE.Object3D;
          if (!otherMesh || otherMesh === myMesh) return;
          // find zombie entity that owns this mesh
          const otherZombieEntry = Array.from(this._zombies.entries()).find(
            ([, entity]) => entity.mesh === otherMesh
          );
          if (!otherZombieEntry) return;
          const otherZombieId = otherZombieEntry[0];
          const otherZombie = this._gameState.zombies.find((z) => z.id === otherZombieId);
          if (!otherZombie || !otherZombie.isAlive) return;

          const dx = zombie.position.x - otherZombie.position.x;
          const dz = zombie.position.z - otherZombie.position.z;
          const distSq = dx * dx + dz * dz;
          if (distSq > 0 && distSq < separationDistance * separationDistance) {
            const dist = Math.sqrt(distSq);
            const overlap = separationDistance - dist;
            const nx = dist > 0 ? dx / dist : Math.random() - 0.5;
            const nz = dist > 0 ? dz / dist : Math.random() - 0.5;
            zombie.position.x += nx * overlap * separationStrength * deltaTime;
            zombie.position.z += nz * overlap * separationStrength * deltaTime;
          }
        });

        const entity = this._zombies.get(zombie.id);
        if (entity) {
          // Orient the visual to face the nearest player (yaw only) so zombies
          // point toward the player as they move.
          try {
            const yaw = Math.atan2(direction.x, direction.z);
            entity.mesh.rotation.y = yaw;
          } catch (e) {
            // defensive: if mesh not available or rotation fails, ignore
          }

          // Sync visuals and advance per-instance logic (animations, collisions)
          entity.updateFromState(this._menuCamera);
          try {
            entity.update(deltaTime);
          } catch (e) {
            // keep game loop robust if one zombie update fails
          }
        }
      }
    });
  }

    private _updateGameState(deltaTime: number): void {
    if (this._gameState.gamePhase === GamePhase.PREPARATION) {
      // Subtract and clamp to zero to avoid negative timers.
      this._gameState.currentWave.timeRemaining = Math.max(
        0,
        this._gameState.currentWave.timeRemaining - deltaTime
      );
      // When the preparation timer reaches zero, start the wave immediately.
      if (this._gameState.currentWave.timeRemaining <= 0) {
        this._gameState.gamePhase = GamePhase.WAVE_ACTIVE;
        this._spawnWaveZombies();
        dbg('wave active', { num: this._gameState.currentWave.number });
      }
    }

    // Check if wave is complete
    if (this._gameState.gamePhase === GamePhase.WAVE_ACTIVE) {
      const aliveZombiesState = this._gameState.zombies.filter((z) => z.isAlive).length;
      const aliveZombiesInstances = Array.from(this._zombies.values()).filter(
        (inst) => inst && inst.isAlive
      ).length;

      // only complete the wave if there are no alive zombies anywhere and no pending spawns
      if (aliveZombiesState === 0 && aliveZombiesInstances === 0 && this._pendingSpawns === 0) {
        this._gameState.gamePhase = GamePhase.WAVE_COMPLETE;
        dbg('wave complete', {
          num: this._gameState.currentWave.number,
          aliveZombiesState,
          aliveZombiesInstances,
          pendingSpawns: this._pendingSpawns,
        });
        // Start next wave after a delay
        setTimeout(() => {
          this.startWave(this._gameState.currentWave.number + Config.WAVE_INCREMENT_VALUE);
        }, Config.NEXT_WAVE_INTERVAL_MS);
      }
    }
  }

  // #endregion


    /**
   * Iterate registered colliders and apply a simple positional separation
   * so non-trigger, non-static colliders do not overlap. This is a
   * conservative, per-frame correction suitable for lightweight arcade
   * physics in this project
   * @returns
   */
  private _resolveCollisions(): void {
    const all = colliderManager.getAll();
    // naive O(n^2) pair check; acceptable for small numbers of colliders
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];

        if (!a || !b) continue;

        // ignore triggers
        if (a.isTrigger || b.isTrigger) continue;

        // if no intersection, continue
        if (!a.intersects(b)) continue;

        // compute a minimum translation vector (mtv) that will separate a and b
        const mtv = this._computeMTV(a, b);
        if (!mtv) continue;

        // determine which object(s) are movable
        const aStatic = a.isStatic;
        const bStatic = b.isStatic;

        // if both static, skip
        if (aStatic && bStatic) continue;

        // Move dynamic objects along mtv. If both movable, split the correction.
        if (!aStatic && !bStatic) {
          // move each half the mtv in opposite directions
          const half = mtv.clone().multiplyScalar(0.5);
          this._translateCollider(a, half);
          this._translateCollider(b, half.clone().multiplyScalar(-1));
        } else if (!aStatic) {
          this._translateCollider(a, mtv);
        } else if (!bStatic) {
          this._translateCollider(b, mtv.clone().multiplyScalar(-1));
        }
      }
    }
  }

  /**
   * Compute a conservative minimum translation vector in world-space that will
   * separate collider a from collider b. Returns a THREE.Vector3 pointing from
   * a -> b that should be added to a to move it out of penetration. For
   * simplicity this supports sphere-sphere and AABB overlaps (box approximated
   * in world-space using halfSize)
   * @param a Collider a
   * @param b Collider b
   * @returns Minimum translation vector or null if no overlap
   */
  private _computeMTV(a: ColliderInstance, b: ColliderInstance): THREE.Vector3 | null {
    // sphere-sphere
    if (a.type === 'sphere' && b.type === 'sphere') {
      const pa = a.getWorldPosition();
      const pb = b.getWorldPosition();
      const dx = pa.x - pb.x;
      const dy = pa.y - pb.y;
      const dz = pa.z - pb.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001;
      const overlap = a.radius + b.radius - dist;
      if (overlap <= 0) return null;
      // push a away from b along the normalized vector
      return new THREE.Vector3((dx / dist) * overlap, (dy / dist) * overlap, (dz / dist) * overlap);
    }

    // sphere-box (treat box as AABB)
    if (a.type === 'sphere' && b.type === 'box') {
      // find closest point on box to sphere center
      const s = a.getWorldPosition();
      const bp = b.getWorldPosition();
      const min = new THREE.Vector3(bp.x - b.halfSize.x, bp.y - b.halfSize.y, bp.z - b.halfSize.z);
      const max = new THREE.Vector3(bp.x + b.halfSize.x, bp.y + b.halfSize.y, bp.z + b.halfSize.z);
      const closest = new THREE.Vector3(
        Math.max(min.x, Math.min(max.x, s.x)),
        Math.max(min.y, Math.min(max.y, s.y)),
        Math.max(min.z, Math.min(max.z, s.z))
      );
      const dx = s.x - closest.x;
      const dy = s.y - closest.y;
      const dz = s.z - closest.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq === 0) {
        // sphere center is inside box; push out along the largest penetration axis
        const center = bp;
        const overlapX = b.halfSize.x - Math.abs(s.x - center.x);
        const overlapY = b.halfSize.y - Math.abs(s.y - center.y);
        const overlapZ = b.halfSize.z - Math.abs(s.z - center.z);
        // pick smallest absolute overlap to move out
        const minOverlap = Math.min(overlapX, overlapY, overlapZ);
        if (minOverlap <= 0) return null;
        if (minOverlap === overlapX)
          return new THREE.Vector3((s.x > center.x ? 1 : -1) * overlapX, 0, 0);
        if (minOverlap === overlapY)
          return new THREE.Vector3(0, (s.y > center.y ? 1 : -1) * overlapY, 0);
        return new THREE.Vector3(0, 0, (s.z > center.z ? 1 : -1) * overlapZ);
      }
      const dist = Math.sqrt(distSq);
      const overlap = a.radius - dist;
      if (overlap <= 0) return null;
      return new THREE.Vector3((dx / dist) * overlap, (dy / dist) * overlap, (dz / dist) * overlap);
    }

    // box-sphere: reverse and compute, then invert
    if (a.type === 'box' && b.type === 'sphere') {
      const mtv = this._computeMTV(b, a);
      if (!mtv) return null;
      return mtv.multiplyScalar(-1);
    }

    // box-box AABB overlap: compute overlap on each axis and move along smallest axis
    if (a.type === 'box' && b.type === 'box') {
      const ap = a.getWorldPosition();
      const bp = b.getWorldPosition();
      const aMin = new THREE.Vector3(ap.x - a.halfSize.x, ap.y - a.halfSize.y, ap.z - a.halfSize.z);
      const aMax = new THREE.Vector3(ap.x + a.halfSize.x, ap.y + a.halfSize.y, ap.z + a.halfSize.z);
      const bMin = new THREE.Vector3(bp.x - b.halfSize.x, bp.y - b.halfSize.y, bp.z - b.halfSize.z);
      const bMax = new THREE.Vector3(bp.x + b.halfSize.x, bp.y + b.halfSize.y, bp.z + b.halfSize.z);

      const overlapX = Math.min(aMax.x, bMax.x) - Math.max(aMin.x, bMin.x);
      const overlapY = Math.min(aMax.y, bMax.y) - Math.max(aMin.y, bMin.y);
      const overlapZ = Math.min(aMax.z, bMax.z) - Math.max(aMin.z, bMin.z);
      if (overlapX <= 0 || overlapY <= 0 || overlapZ <= 0) return null;
      // move along the smallest overlap axis
      if (overlapX <= overlapY && overlapX <= overlapZ) {
        // direction from a to b on x
        const dir = ap.x < bp.x ? -1 : 1;
        return new THREE.Vector3(dir * overlapX, 0, 0);
      }
      if (overlapY <= overlapX && overlapY <= overlapZ) {
        const dir = ap.y < bp.y ? -1 : 1;
        return new THREE.Vector3(0, dir * overlapY, 0);
      }
      const dir = ap.z < bp.z ? -1 : 1;
      return new THREE.Vector3(0, 0, dir * overlapZ);
    }

    return null;
  }

  /**
   * Translate the collider's attached mesh by the given world-space vector
   * @param collider The collider instance to translate
   * @param v The translation vector
   * @returns
   */
  private _translateCollider(collider: ColliderInstance, v: THREE.Vector3): void {
    if (!collider || !collider.mesh) return;

    // If collider is attached to a PlayerInstance or ZombieInstance, update
    // their authoritative state (GameState) if present; otherwise just move the mesh.
    try {
      const mesh = collider.mesh as THREE.Object3D;
      mesh.position.add(v);

      // Try to sync with game state players/zombies if possible
      // Players: find matching player by matching mesh reference
      const playerEntry = Array.from(this._players.entries()).find(
        ([, inst]) => inst.mesh === mesh
      );
      if (playerEntry) {
        const pid = playerEntry[0];
        const player = this._gameState.players.find((p) => p.id === pid);
        if (player) {
          player.position.x = mesh.position.x;
          player.position.y = mesh.position.y;
          player.position.z = mesh.position.z;
        }
      }

      // Zombies: do the same
      const zombieEntry = Array.from(this._zombies.entries()).find(
        ([, inst]) => inst.mesh === mesh
      );
      if (zombieEntry) {
        const zid = zombieEntry[0];
        const zombie = this._gameState.zombies.find((z) => z.id === zid);
        if (zombie) {
          zombie.position.x = mesh.position.x;
          zombie.position.y = mesh.position.y;
          zombie.position.z = mesh.position.z;
        }
      }
    } catch (e) {
      // ignore
    }
  }

  /**
   * Find the nearest alive player to the given zombie position
   * @param zombiePosition Zombie position
   * @returns The nearest alive player or null if none found
   */
  private _findNearestPlayer(zombiePosition: Vector3): Player | null {
    let nearestPlayer: Player | null = null;
    let nearestDistance = Infinity;

    this._gameState.players.forEach((player) => {
      if (!player.isAlive) return;

      const distance = this._calculateDistance(zombiePosition, player.position);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestPlayer = player;
      }
    });

    return nearestPlayer;
  }

  /**
   * Calculate the normalized direction vector from one position to another in the XZ plane
   * @param from The starting position
   * @param to The target position
   * @returns The normalized direction vector
   */
  private _calculateDirection(from: Vector3, to: Vector3): Vector3 {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.sqrt(dx * dx + dz * dz);

    if (length === 0) return { x: 0, y: 0, z: 0 };

    return {
      x: dx / length,
      y: 0,
      z: dz / length,
    };
  }

  /**
   * Calculate the distance between two points in 3D space
   * @param a The first point
   * @param b The second point
   * @returns The distance between the two points
   */
  private _calculateDistance(a: Vector3, b: Vector3): number {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  /**
   * Retrieve the PlayerInstance for a given player id, if present.
   */
  public getPlayerInstance(playerId: string): PlayerInstance | undefined {
    return this._players.get(playerId);
  }

  /**
   * Start the game engine loop
   */
  public start(): void {
    // Start the game and resume loop
    this._animate();
  }

  /**
   * Stop the game engine loop
   */
  public stop(): void {
    if (this._animationId) {
      cancelAnimationFrame(this._animationId);
    }
  }

  /**
   * Animation loop
   */
  private _animate(): void {
    this._animationId = requestAnimationFrame(() => this._animate());

    const currentTime = performance.now();
    const deltaTime = (currentTime - this._lastUpdateTime) / 1000;
    this._lastUpdateTime = currentTime;

    this.update(deltaTime);
    this._renderer.render(this._scene, this._activeCamera);
  }
}
