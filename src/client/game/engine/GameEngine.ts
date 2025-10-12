import * as THREE from 'three';
import {
  GameState,
  Player,
  Zombie,
  Wave,
  GamePhase,
  Vector3,
  ZombieType,
  ZombieMutation,
} from '../../../shared/types/game';
import { dbg } from '../../../shared/debug';
import { colliderManager } from './Collider';
import { PlayerInstance } from '../instances/PlayerInstance';
import { ZombieInstance } from '../instances/ZombieInstance';
import { ArenaInstance } from '../instances/ArenaInstance';
import { ShopInstance } from '../instances/ShopInstance';
import { Config } from '../config';

export class GameEngine {
  private _scene: THREE.Scene;
  private _camera: THREE.PerspectiveCamera;
  private _renderer: THREE.WebGLRenderer;
  private _gameState: GameState;

  private _players: Map<string, PlayerInstance> = new Map();
  private _zombies: Map<string, ZombieInstance> = new Map();
  private _shop?: ShopInstance;

  private _lastUpdateTime: number = 0;
  private _animationId: number = 0;
  // number of zombies that have been scheduled to spawn but not yet spawned
  private _pendingSpawns: number = 0;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer) {
    this._scene = scene;
    this._camera = camera;
    this._renderer = renderer;
    this._gameState = this._createInitialGameState();

    // Use Arena class (Arena creates plane + walls)
    new ArenaInstance(this._scene, Config.ARENA_SIZE);
    // create shop instance in the center of the arena
    this._shop = new ShopInstance(this._scene, Config.SHOP_POSITION);
    // attach a trigger collider for proximity checks
    colliderManager.attach(this._shop.getMesh(), Config.SHOP_COLLIDER_OPTIONS);

    this._setupLighting();
  }

  public getShopInstance(): ShopInstance | undefined {
    return this._shop;
  }

  private _createInitialGameState(): GameState {
    return Config.INITIAL_GAME_STATE;
  }

  // Arena is constructed by the Arena helper class; no local arena creation needed here.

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
    this._scene.add(directionalLight);

    // Enable shadows
    this._renderer.shadowMap.enabled = true;
    this._renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  public addPlayer(player: Player): void {
    this._gameState.players.push(player);
    this._createPlayerEntity(player);
    dbg('player added', { id: player.id, pos: player.position });
  }

  private _createPlayerEntity(player: Player): void {
    // TODO Not used now. I will use it in the future
    const instance = new PlayerInstance(player, this._scene);
    this._players.set(player.id, instance);
    // Attach collider to player mesh
    colliderManager.attach(instance.getMesh(), Config.PLAYER_COLLIDER_OPTIONS);
  }

  public spawnZombie(zombie: Zombie): void {
    this._gameState.zombies.push(zombie);
    this._createZombieEntity(zombie);
    dbg('zombie spawned', { id: zombie.id, type: zombie.type, pos: zombie.position });
  }

  private _createZombieEntity(zombie: Zombie): void {
    // TODO Not used now. I will use it in the future
    const instance = new ZombieInstance(zombie, this._scene);
    this._zombies.set(zombie.id, instance);
    colliderManager.attach(instance.getMesh(), Config.ZOMBIE_COLLIDER_OPTIONS);
  }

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

  private _spawnWaveZombies(): void {
    const { currentWave } = this._gameState;

    for (let i = 0; i < currentWave.zombieCount; i++) {
      setTimeout(() => {
        this._spawnSingleZombie();
      }, i * Config.ZOMBIE_SPAWN_INTERVAL_MS);
    }
  }

  private _spawnSingleZombie(): void {
    const { currentWave } = this._gameState;
    const zombieType =
      currentWave.zombieTypes[Math.floor(Math.random() * currentWave.zombieTypes.length)];
    const mutations = this._getRandomMutations(currentWave.mutations);

    const spawnPosition = this._getRandomSpawnPosition();

    const zombie: Zombie = {
      id: `zombie_${Date.now()}_${Math.random()}`,
      type: zombieType ?? ZombieType.BASIC,
      position: spawnPosition,
      rotation: { x: 0, y: 0, z: 0 },
      health: this._getZombieHealth(zombieType ?? ZombieType.BASIC, mutations),
      maxHealth: this._getZombieHealth(zombieType ?? ZombieType.BASIC, mutations),
      speed: this._getZombieSpeed(zombieType ?? ZombieType.BASIC, mutations),
      damage: this._getZombieDamage(zombieType ?? ZombieType.BASIC, mutations),
      mutations,
      isAlive: true,
    };

    this.spawnZombie(zombie);
    // One less pending spawn since we've just created one
    if (this._pendingSpawns > 0) this._pendingSpawns--;
  }

  private _getRandomSpawnPosition(): Vector3 {
    const angle = Math.random() * Math.PI * 2;
    const distance = Config.ZOMBIE_SPAWN_DISTANCE + Math.random() * 10;

    return {
      x: Math.cos(angle) * distance,
      y: 0,
      z: Math.sin(angle) * distance,
    };
  }

  private _getRandomMutations(availableMutations: ZombieMutation[]): ZombieMutation[] {
    const mutations: ZombieMutation[] = [];
    const numMutations = Math.floor(Math.random() * 3); // 0-2 mutations

    for (let i = 0; i < numMutations; i++) {
      const mutation = availableMutations[Math.floor(Math.random() * availableMutations.length)];
      if (!mutations.includes(mutation ?? ZombieMutation.SPEED_BOOST)) {
        mutations.push(mutation ?? ZombieMutation.SPEED_BOOST);
      }
    }

    return mutations;
  }

  private _getZombieHealth(type: ZombieType, mutations: ZombieMutation[]): number {
    const baseHealth = Config.ZOMBIE_BASE_HEALTH;

    let health = baseHealth[type];
    if (mutations.includes(ZombieMutation.HEALTH_BOOST)) {
      health *= Config.ZOMBIE_MUTATION_HEALTH_BOOST;
    }

    return health;
  }

  private _getZombieSpeed(type: ZombieType, mutations: ZombieMutation[]): number {
    const baseSpeed = Config.ZOMBIE_BASE_SPEED;

    let speed = baseSpeed[type];
    if (mutations.includes(ZombieMutation.SPEED_BOOST)) {
      speed *= Config.ZOMBIE_MUTATION_SPEED_BOOST;
    }

    return speed;
  }

  private _getZombieDamage(type: ZombieType, mutations: ZombieMutation[]): number {
    const baseDamage = Config.ZOMBIE_BASE_DAMAGE;

    let damage = baseDamage[type];
    if (mutations.includes(ZombieMutation.DAMAGE_BOOST)) {
      damage *= Config.ZOMBIE_MUTATION_DAMAGE_BOOST;
    }

    return damage;
  }

  public update(deltaTime: number): void {
    this._updatePlayers(deltaTime);
    this._updateZombies(deltaTime);
    this._updateGameState(deltaTime);
    this._updateAnimations(deltaTime);
  }
  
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

  private _updatePlayers(_deltaTime: number): void {
    this._gameState.players.forEach((player) => {
      if (!player.isAlive) return;
      const entity = this._players.get(player.id);
      if (entity) {
        entity.updateFromState();
      }
    });
  }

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
        const myMesh = myEntity ? myEntity.getMesh() : undefined;
        all.forEach((otherCol) => {
          if (!otherCol) return;
          const otherMesh = otherCol.mesh as THREE.Object3D;
          if (!otherMesh || otherMesh === myMesh) return;
          // find zombie entity that owns this mesh
          const otherZombieEntry = Array.from(this._zombies.entries()).find(
            ([, entity]) => entity.getMesh() === otherMesh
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
          entity.updateFromState(this._camera);
        }
      }
    });
  }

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

  private _calculateDistance(a: Vector3, b: Vector3): number {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dz * dz);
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
        (inst) => inst.zombie && inst.zombie.isAlive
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

  public getGameState(): GameState {
    return this._gameState;
  }

  /**
   * Retrieve the PlayerInstance for a given player id, if present.
   */
  public getPlayerInstance(playerId: string): PlayerInstance | undefined {
    return this._players.get(playerId);
  }

  public start(): void {
    this._animate();
  }

  public stop(): void {
    if (this._animationId) {
      cancelAnimationFrame(this._animationId);
    }
  }

  private _animate(): void {
    this._animationId = requestAnimationFrame(() => this._animate());

    const currentTime = performance.now();
    const deltaTime = (currentTime - this._lastUpdateTime) / 1000;
    this._lastUpdateTime = currentTime;

    this.update(deltaTime);
    this._renderer.render(this._scene, this._camera);
  }
}
