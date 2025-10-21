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
import { ColliderInstance } from './collider/ColliderInstance';
import { colliderManager } from './collider/ColliderManager';
import { PlayerInstance } from '../instances/PlayerInstance';
import { ZombieInstance } from '../instances/ZombieInstance';
import { BulletInstance } from '../instances/BulletInstance';
import { ArenaInstance } from '../instances/ArenaInstance';
import { ShopInstance } from '../instances/ShopInstance';
import { AudioManager } from './audio/AudioManager';
import { Config } from '../config';

export class GameEngine {
  private static _instance: GameEngine;

  private _scene: THREE.Scene;
  private _menuCamera: THREE.PerspectiveCamera;
  private _renderer: THREE.WebGLRenderer;
  private _gameState: GameState;

  // States of the game
  private _isGameStarted: boolean = false;
  get isGameStarted(): boolean {
    return this._isGameStarted;
  }
  set isGameStarted(value: boolean) {
    this._isGameStarted = value;
  }

  private _isGamePaused: boolean = false;
  get isGamePaused(): boolean {
    return this._isGamePaused;
  }

  private _isGameOver: boolean = false;
  get isGameOver(): boolean {
    return this._isGameOver;
  }
  set isGameOver(value: boolean) {
    this._isGameOver = value;
  }

  private _players: Map<string, PlayerInstance> = new Map();
  private _zombies: Map<string, ZombieInstance> = new Map();
  private _bullets: Set<BulletInstance> = new Set();
  private _shop?: ShopInstance;

  private _lastUpdateTime: number = 0;
  private _animationId: number = 0;
  // debug group for transient bullet debug points
  private _bulletDebugGroup?: THREE.Group;
  private _bulletDebugEnabled: boolean = false;
  // number of zombies that have been scheduled to spawn but not yet spawned
  private _pendingSpawns: number = 0;

  // Camera currently used for rendering (can be menu camera or a player camera)
  private _activeCamera!: THREE.PerspectiveCamera;

  constructor(
    scene: THREE.Scene,
    menuCamera: THREE.PerspectiveCamera,
    renderer: THREE.WebGLRenderer
  ) {
    this._scene = scene;
    this._menuCamera = menuCamera;
    this._renderer = renderer;
    this._gameState = this._createInitialGameState();

    // create bullet debug group
    this._bulletDebugGroup = new THREE.Group();
    this._bulletDebugGroup.name = 'bullet_debug_group';
    this._bulletDebugGroup.visible = this._bulletDebugEnabled;
    this._scene.add(this._bulletDebugGroup);

    // start with the menu camera as the active camera
    this._activeCamera = this._menuCamera;

    // Use Arena class (Arena creates plane + walls)
    new ArenaInstance(this._scene, Config.ARENA_SIZE);
    // create shop instance in the center of the arena
    this._shop = new ShopInstance(this._scene, Config.SHOP_POSITION);

    this._setupLighting();
  }

  public addBullet(bullet: BulletInstance): void {
    this._bullets.add(bullet);
  }

  public addBulletDebugPoint(obj: THREE.Object3D): void {
    if (!this._bulletDebugGroup) return;
    this._bulletDebugGroup.add(obj);
  }

  public removeBulletDebugPoint(obj: THREE.Object3D): void {
    if (!this._bulletDebugGroup) return;
    this._bulletDebugGroup.remove(obj);
  }

  public setBulletDebugEnabled(enabled: boolean): void {
    this._bulletDebugEnabled = enabled;
    if (this._bulletDebugGroup) this._bulletDebugGroup.visible = enabled;
  }

  public getBulletDebugEnabled(): boolean {
    return this._bulletDebugEnabled;
  }

  public removeBullet(bullet: BulletInstance): void {
    this._bullets.delete(bullet);
  }

  public getShopInstance(): ShopInstance | undefined {
    return this._shop;
  }

  public getActivePlayerInstance(): PlayerInstance | undefined {
    return Array.from(this._players.values()).find((p) => p.camera === this._activeCamera);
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
    // Set the active camera to the new player instance's camera
    this._activeCamera = instance.camera;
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

  public pause(): void {
    this._isGamePaused = true;
  }

  public resume(): void {
    this._isGamePaused = false;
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
      const delay = i * Config.ZOMBIE_SPAWN_INTERVAL_MS;
      setTimeout(() => {
        this._spawnSingleZombie();
      }, delay);
    }
  }

  private _spawnSingleZombie(): void {
    const { currentWave } = this._gameState;
    const zombieType =
      currentWave.zombieTypes[Math.floor(Math.random() * currentWave.zombieTypes.length)];
    const mutations = this._getRandomMutations(currentWave.mutations);

    const zombie: Zombie = {
      id: `zombie_${Date.now()}_${Math.random()}`,
      type: zombieType ?? ZombieType.BASIC,
      position: this._getRandomSpawnPosition(),
      rotation: { x: 0, y: 0, z: 0 },
      health: this._getZombieHealth(zombieType ?? ZombieType.BASIC, mutations),
      maxHealth: this._getZombieHealth(zombieType ?? ZombieType.BASIC, mutations),
      speed: this._getZombieSpeed(zombieType ?? ZombieType.BASIC, mutations),
      damage: this._getZombieDamage(zombieType ?? ZombieType.BASIC, mutations),
      idleSound: Config.ZOMBIE_IDLE_SOUND,
      mutations,
      isAlive: true,
    };

    this.spawnZombie(zombie);
    // One less pending spawn since we've just created one
    if (this._pendingSpawns > 0) this._pendingSpawns--;
  }

  private _getRandomSpawnPosition(): Vector3 {
    // Spawn on the arena border (inside) so zombies can enter the arena
    // Use the configured arena size and place the spawn point at the edge
    // with a small inward margin to avoid being exactly on geometry.
    const halfArena = Config.ARENA_SIZE / 2;
    const margin = 0.5; // units inside the wall; tweak if needed
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.max(0, halfArena - margin);

    // Spawn height (above ground)
    const spawnHeight = Config.ZOMBIE_SPAWN_HEIGHT;

    return {
      x: Math.cos(angle) * radius,
      y: spawnHeight,
      z: Math.sin(angle) * radius,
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
    // Skip updates if the game is paused
    if (this.isGamePaused) return;

    // Apply gravity first so vertical positions are up-to-date
    this._applyGravity(deltaTime);

    this._updatePlayers(deltaTime);
    this._updateBullets(deltaTime);
    this._updateZombies(deltaTime);
    this._updateGameState(deltaTime);
    this._updateAnimations(deltaTime);
    this._updateAudio();

    // Perform collision resolution to prevent overlap
    this._resolveCollisions();
  }

  private _updateAudio(): void {
    // Update audio attenuation for active looping sources based on the active camera (listener)
    try {
      // Prefer the player mesh position when the active camera belongs to a PlayerInstance.
      // Find a player instance whose camera is the active camera and use its mesh position
      let listenerPos: { x: number; y: number; z: number } | undefined;

      try {
        const playerEntry = this.getActivePlayerInstance();
        if (playerEntry) {
          const mesh = playerEntry.getMesh();
          listenerPos = { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z };
        }
      } catch (_err) {
        // ignore
      }

      // fallback to camera position
      if (!listenerPos && this._activeCamera) {
        const c = this._activeCamera.position;
        listenerPos = { x: c.x, y: c.y, z: c.z };
      }

      if (listenerPos) {
        // Update all registered AudioInstances so looped sounds recompute their gain
        AudioManager.getInstance().updateAll(listenerPos);
      }
    } catch (e) {
      // ignore audio update failures
    }
  }

  private _applyGravity(deltaTime: number): void {
    // Apply gravity only to colliders that opted in (affectedByGravity)
    const all = colliderManager.getAll();
    for (const col of all) {
      if (!col) continue;
      if (!col.affectedByGravity) continue;
      if (col.isStatic) continue;
      if (col.isTrigger) continue;

      // integrate vertical velocity (per-collider)
      let vy = col.vy;
      vy += Config.GRAVITY * deltaTime;
      if (vy < Config.TERMINAL_VELOCITY) vy = Config.TERMINAL_VELOCITY;
      col.vy = vy;

      // apply vertical movement to attached mesh
      try {
        const mesh = col.mesh as THREE.Object3D;
        mesh.position.y += vy * deltaTime;

        // clamp to ground
        if (mesh.position.y <= Config.GROUND_Y) {
          mesh.position.y = Config.GROUND_Y;
          col.vy = 0;
        }

        // sync into game state if this mesh belongs to a player or zombie
        const playerEntry = Array.from(this._players.entries()).find(
          ([, inst]) => inst.getMesh() === mesh
        );
        if (playerEntry) {
          const pid = playerEntry[0];
          const player = this._gameState.players.find((p) => p.id === pid);
          if (player) player.position.y = mesh.position.y;
        }

        const zombieEntry = Array.from(this._zombies.entries()).find(
          ([, inst]) => inst.getMesh() === mesh
        );
        if (zombieEntry) {
          const zid = zombieEntry[0];
          const zombie = this._gameState.zombies.find((z) => z.id === zid);
          if (zombie) zombie.position.y = mesh.position.y;
        }
      } catch (e) {
        // ignore gravity errors per-collider
      }
    }
  }

  /**
   * Iterate registered colliders and apply a simple positional separation
   * so non-trigger, non-static colliders do not overlap. This is a
   * conservative, per-frame correction suitable for lightweight arcade
   * physics in this project.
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

  // Compute a conservative minimum translation vector in world-space that will
  // separate collider a from collider b. Returns a THREE.Vector3 pointing from
  // a -> b that should be added to a to move it out of penetration. For
  // simplicity this supports sphere-sphere and AABB overlaps (box approximated
  // in world-space using halfSize).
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

  // Translate the collider's attached mesh by the given world-space vector.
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
        ([, inst]) => inst.getMesh() === mesh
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
        ([, inst]) => inst.getMesh() === mesh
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

  public getGameState(): GameState {
    return this._gameState;
  }

  /**
   * Replace the active camera used by the renderer. Useful when switching from
   * a menu camera to a player camera after player initialization.
   */
  public setActiveCamera(camera: THREE.PerspectiveCamera): void {
    this._activeCamera = camera;
  }

  public getActiveCamera(): THREE.PerspectiveCamera {
    return this._activeCamera;
  }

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

  /**
   * Retrieve the PlayerInstance for a given player id, if present.
   */
  public getPlayerInstance(playerId: string): PlayerInstance | undefined {
    return this._players.get(playerId);
  }

  public start(): void {
    // Start the game and resume loop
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
    this._renderer.render(this._scene, this._activeCamera);
  }
}
