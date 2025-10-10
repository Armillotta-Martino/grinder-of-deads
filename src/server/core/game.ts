// removed unused devvit server imports to satisfy type-check
import { 
  JoinGameRequest, 
  JoinGameResponse, 
  UpdatePlayerRequest, 
  UpdatePlayerResponse,
  SpawnZombieRequest,
  SpawnZombieResponse,
  DamageZombieRequest,
  DamageZombieResponse,
  StartWaveRequest,
  StartWaveResponse,
  BuyShopItemRequest,
  BuyShopItemResponse,
  GetPlayerProgressRequest,
  GetPlayerProgressResponse,
  UpdatePlayerProgressRequest,
  UpdatePlayerProgressResponse
} from '../../shared/types/api';
import { 
  GameState, 
  Player, 
  Zombie, 
  Wave, 
  GamePhase, 
  PlayerProgress,
  WeaponState,
  ZombieType,
  ZombieMutation,
  ShopItemType,
  WeatherType
} from '../../shared/types/game';

// In-memory game state (in production, this would be stored in Redis)
const activeGames = new Map<string, GameState>();
const playerProgress = new Map<string, PlayerProgress>();

export async function joinGame(req: JoinGameRequest): Promise<JoinGameResponse> {
  try {
    const { username, playerId } = req;
    
    // Find or create a game
    let gameState = findAvailableGame();
    if (!gameState) {
      gameState = createNewGame();
    }
    
    // Create player
    const player: Player = {
      id: playerId,
      username,
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      health: 100,
      maxHealth: 100,
      // Initialize a minimal WeaponState for the player (server stores runtime state only)
      weapon: {
        definitionId: 'pistol',
        ammo: 12,
        carriedAmmo: 0,
        lastShotAt: 0,
        reloadRemaining: 0,
        powerUps: [],
      } as WeaponState,
      level: 1,
      xp: 0,
      coins: 100,
      isAlive: true,
      kills: 0,
      damageDealt: 0
    };
    
    // Add player to game
    gameState.players.push(player);
    
    // Store game state
    activeGames.set(gameState.gameId, gameState);
    
    return {
      success: true,
      gameId: gameState.gameId,
      playerId,
      gameState
    };
  } catch (error) {
    console.error('Error joining game:', error);
    return {
      success: false,
      gameId: '',
      playerId: '',
      gameState: {} as GameState
    };
  }
}

export async function updatePlayer(req: UpdatePlayerRequest): Promise<UpdatePlayerResponse> {
  try {
    const { playerId, position, health, weapon } = req;
    
    // Find the game containing this player
    const gameState = findGameByPlayerId(playerId);
    if (!gameState) {
      return {
        success: false,
        gameState: {} as GameState
      };
    }
    
    // Update player
    const player = gameState.players.find(p => p.id === playerId);
    if (player) {
      player.position = position;
      player.health = health;
      player.weapon = weapon;
    }
    
    return {
      success: true,
      gameState
    };
  } catch (error) {
    console.error('Error updating player:', error);
    return {
      success: false,
      gameState: {} as GameState
    };
  }
}

export async function spawnZombie(req: SpawnZombieRequest): Promise<SpawnZombieResponse> {
  try {
    const { gameId, zombieType, position, mutations } = req;
    
    const gameState = activeGames.get(gameId);
    if (!gameState) {
      return {
        success: false,
        zombieId: ''
      };
    }
    
    const zombie: Zombie = {
      id: `zombie_${Date.now()}_${Math.random()}`,
      type: zombieType,
      position,
      rotation: { x: 0, y: 0, z: 0 },
      health: getZombieHealth(zombieType, mutations),
      maxHealth: getZombieHealth(zombieType, mutations),
      speed: getZombieSpeed(zombieType, mutations),
      damage: getZombieDamage(zombieType, mutations),
      mutations,
      isAlive: true
    };
    
    gameState.zombies.push(zombie);
    
    return {
      success: true,
      zombieId: zombie.id
    };
  } catch (error) {
    console.error('Error spawning zombie:', error);
    return {
      success: false,
      zombieId: ''
    };
  }
}

export async function damageZombie(req: DamageZombieRequest): Promise<DamageZombieResponse> {
  try {
    const { zombieId, damage, playerId } = req;
    
    // Find the game containing this zombie
    const gameState = findGameByZombieId(zombieId);
    if (!gameState) {
      return {
        success: false,
        zombieHealth: 0,
        zombieKilled: false,
        xpGained: 0,
        coinsGained: 0
      };
    }
    
    const zombie = gameState.zombies.find(z => z.id === zombieId);
    if (!zombie || !zombie.isAlive) {
      return {
        success: false,
        zombieHealth: 0,
        zombieKilled: false,
        xpGained: 0,
        coinsGained: 0
      };
    }
    
    zombie.health -= damage;
    const zombieKilled = zombie.health <= 0;
    
    if (zombieKilled) {
      zombie.isAlive = false;
      gameState.totalKills++;
      
      // Award XP and coins to player
      const player = gameState.players.find(p => p.id === playerId);
      if (player) {
        player.kills = (player.kills || 0) + 1;
        player.xp = (player.xp || 0) + 10;
        player.coins = (player.coins || 0) + 5;
      }
    }
    
    return {
      success: true,
      zombieHealth: Math.max(0, zombie.health),
      zombieKilled,
      xpGained: zombieKilled ? 10 : 0,
      coinsGained: zombieKilled ? 5 : 0
    };
  } catch (error) {
    console.error('Error damaging zombie:', error);
    return {
      success: false,
      zombieHealth: 0,
      zombieKilled: false,
      xpGained: 0,
      coinsGained: 0
    };
  }
}

export async function startWave(req: StartWaveRequest): Promise<StartWaveResponse> {
  try {
    const { gameId, waveNumber } = req;
    
    const gameState = activeGames.get(gameId);
    if (!gameState) {
      return {
        success: false,
        wave: {} as Wave
      };
    }
    
    const wave: Wave = {
      number: waveNumber,
      zombieCount: Math.min(5 + waveNumber * 2, 50),
      zombieTypes: getZombieTypesForWave(waveNumber),
      mutations: getMutationsForWave(waveNumber),
      isActive: false,
      timeRemaining: 30,
      specialEvents: []
    };
    
    gameState.currentWave = wave;
    gameState.gamePhase = GamePhase.PREPARATION;
    
    return {
      success: true,
      wave
    };
  } catch (error) {
    console.error('Error starting wave:', error);
    return {
      success: false,
      wave: {} as Wave
    };
  }
}

export async function buyShopItem(req: BuyShopItemRequest): Promise<BuyShopItemResponse> {
  try {
    const { playerId, itemId } = req;
    
    // Find the game containing this player
    const gameState = findGameByPlayerId(playerId);
    if (!gameState) {
      return {
        success: false,
        newCoins: 0,
        item: {
          id: '',
          name: '',
          description: '',
          cost: 0,
          type: ShopItemType.PERK,
          effects: [],
          unlocked: false,
        }
      };
    }
    
    const player = gameState.players.find(p => p.id === playerId);
    if (!player) {
      return {
        success: false,
        newCoins: 0,
        item: {
          id: '',
          name: '',
          description: '',
          cost: 0,
          type: ShopItemType.PERK,
          effects: [],
          unlocked: false,
        }
      };
    }
    
    // Simple shop logic
    const shopItems = {
      'health_pack': { cost: 100, effect: 'heal', value: 50 },
      'ammo_pack': { cost: 50, effect: 'reload', value: 0 },
      'assault_rifle': { cost: 500, effect: 'weapon', value: 0 }
    };
    
    const item = shopItems[itemId as keyof typeof shopItems];
    if (!item || (player.coins || 0) < item.cost) {
      return {
        success: false,
        newCoins: player.coins || 0,
        item: {
          id: itemId,
          name: '',
          description: '',
          cost: 0,
          type: ShopItemType.PERK,
          effects: [],
          unlocked: false,
        }
      };
    }
    
    player.coins = (player.coins || 0) - item.cost;
    
    // Apply item effect
    if (item.effect === 'heal') {
      player.health = Math.min(player.maxHealth, player.health + item.value);
    } else if (item.effect === 'reload') {
      // If player.weapon is a WeaponState, set ammo to max based on a conservative estimate
      if (player.weapon) {
        // If maxAmmo exists (legacy), use it; otherwise approximate using carriedAmmo + ammo
        // Keep server-side WeaponState minimal: set ammo = carriedAmmo + ammo observed
        player.weapon.ammo = (player.weapon.ammo || 0) + (player.weapon.carriedAmmo || 0);
        player.weapon.carriedAmmo = 0;
      }
    }
    
    return {
      success: true,
      newCoins: player.coins || 0,
      item: {
        id: itemId,
        name: itemId.replace('_', ' '),
        description: `Item effect: ${item.effect}`,
        cost: item.cost,
        type: ShopItemType.WEAPON,
        effects: [],
        unlocked: true,
      }
    };
  } catch (error) {
    console.error('Error buying shop item:', error);
    return {
      success: false,
      newCoins: 0,
      item: {
        id: '',
        name: '',
        description: '',
        cost: 0,
        type: ShopItemType.WEAPON,
        effects: [],
        unlocked: false,
      }
    };
  }
}

export async function getPlayerProgress(req: GetPlayerProgressRequest): Promise<GetPlayerProgressResponse> {
  try {
    const { playerId } = req;
    
    let progress = playerProgress.get(playerId);
    if (!progress) {
      // Create default progress
      progress = {
        playerId,
        totalXp: 0,
        level: 1,
        totalKills: 0,
        totalDamage: 0,
        gamesPlayed: 0,
        bestWave: 0,
        unlockedWeapons: ['pistol'],
        unlockedSkins: ['default'],
        achievements: [],
        coins: 100
      };
      playerProgress.set(playerId, progress);
    }
    
    return {
      success: true,
      progress
    };
  } catch (error) {
    console.error('Error getting player progress:', error);
    return {
      success: false,
      progress: {} as PlayerProgress
    };
  }
}

export async function updatePlayerProgress(req: UpdatePlayerProgressRequest): Promise<UpdatePlayerProgressResponse> {
  try {
    const { playerId, xpGained, coinsGained, kills, damage, waveReached } = req;
    
    let progress = playerProgress.get(playerId);
    if (!progress) {
      progress = {
        playerId,
        totalXp: 0,
        level: 1,
        totalKills: 0,
        totalDamage: 0,
        gamesPlayed: 0,
        bestWave: 0,
        unlockedWeapons: ['pistol'],
        unlockedSkins: ['default'],
        achievements: [],
        coins: 100
      };
    }
    
    // Update progress
    progress.totalXp += xpGained;
    progress.totalKills += kills;
    progress.totalDamage += damage;
    progress.coins += coinsGained;
    progress.gamesPlayed++;
    progress.bestWave = Math.max(progress.bestWave, waveReached);
    
    // Calculate new level
  const newLevel = Math.floor(progress.totalXp / 1000) + 1;
  progress.level = newLevel;
    
    // Check for achievements
    const achievementsUnlocked: string[] = [];
    if (progress.totalKills >= 100 && !progress.achievements.includes('zombie_slayer')) {
      achievementsUnlocked.push('zombie_slayer');
      progress.achievements.push('zombie_slayer');
    }
    if (progress.bestWave >= 10 && !progress.achievements.includes('wave_master')) {
      achievementsUnlocked.push('wave_master');
      progress.achievements.push('wave_master');
    }
    
    playerProgress.set(playerId, progress);
    
    return {
      success: true,
      newLevel: progress.level,
      newXp: progress.totalXp,
      newCoins: progress.coins,
      achievementsUnlocked
    };
  } catch (error) {
    console.error('Error updating player progress:', error);
    return {
      success: false,
      newLevel: 1,
      newXp: 0,
      newCoins: 0,
      achievementsUnlocked: []
    };
  }
}

// Helper functions
function findAvailableGame(): GameState | null {
  for (const game of activeGames.values()) {
    if (game.players.length < 4 && game.gamePhase === GamePhase.LOBBY) {
      return game;
    }
  }
  return null;
}

function createNewGame(): GameState {
  const gameState: GameState = {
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
      specialEvents: []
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
      acidRain: false
    }
  };
  
  activeGames.set(gameState.gameId, gameState);
  return gameState;
}

function findGameByPlayerId(playerId: string): GameState | null {
  for (const game of activeGames.values()) {
    if (game.players.some(p => p.id === playerId)) {
      return game;
    }
  }
  return null;
}

function findGameByZombieId(zombieId: string): GameState | null {
  for (const game of activeGames.values()) {
    if (game.zombies.some(z => z.id === zombieId)) {
      return game;
    }
  }
  return null;
}

function getZombieTypesForWave(waveNumber: number): ZombieType[] {
  const types: ZombieType[] = [ZombieType.BASIC];
  
  if (waveNumber >= 3) types.push(ZombieType.FAST);
  if (waveNumber >= 5) types.push(ZombieType.TANK);
  if (waveNumber >= 7) types.push(ZombieType.EXPLODER);
  if (waveNumber >= 10) types.push(ZombieType.INVISIBLE);
  if (waveNumber >= 12) types.push(ZombieType.SPITTER);
  
  return types;
}

function getMutationsForWave(waveNumber: number): ZombieMutation[] {
  const mutations: ZombieMutation[] = [];
  
  if (waveNumber >= 4) mutations.push(ZombieMutation.SPEED_BOOST);
  if (waveNumber >= 6) mutations.push(ZombieMutation.HEALTH_BOOST);
  if (waveNumber >= 8) mutations.push(ZombieMutation.DAMAGE_BOOST);
  if (waveNumber >= 10) mutations.push(ZombieMutation.REGENERATION);
  
  return mutations;
}

function getZombieHealth(type: ZombieType, mutations: ZombieMutation[]): number {
  const baseHealth = {
    [ZombieType.BASIC]: 50,
    [ZombieType.FAST]: 30,
    [ZombieType.TANK]: 150,
    [ZombieType.EXPLODER]: 40,
    [ZombieType.INVISIBLE]: 35,
    [ZombieType.SPITTER]: 60
  };
  
  let health = baseHealth[type];
  if (mutations.includes(ZombieMutation.HEALTH_BOOST)) {
    health *= 1.5;
  }
  
  return health;
}

function getZombieSpeed(type: ZombieType, mutations: ZombieMutation[]): number {
  const baseSpeed = {
    [ZombieType.BASIC]: 2,
    [ZombieType.FAST]: 4,
    [ZombieType.TANK]: 1,
    [ZombieType.EXPLODER]: 2.5,
    [ZombieType.INVISIBLE]: 3,
    [ZombieType.SPITTER]: 1.5
  };
  
  let speed = baseSpeed[type];
  if (mutations.includes(ZombieMutation.SPEED_BOOST)) {
    speed *= 1.5;
  }
  
  return speed;
}

function getZombieDamage(type: ZombieType, mutations: ZombieMutation[]): number {
  const baseDamage = {
    [ZombieType.BASIC]: 10,
    [ZombieType.FAST]: 8,
    [ZombieType.TANK]: 20,
    [ZombieType.EXPLODER]: 50,
    [ZombieType.INVISIBLE]: 12,
    [ZombieType.SPITTER]: 15
  };
  
  let damage = baseDamage[type];
  if (mutations.includes(ZombieMutation.DAMAGE_BOOST)) {
    damage *= 1.5;
  }
  
  return damage;
}

