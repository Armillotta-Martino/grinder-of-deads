export type InitResponse = {
  type: "init";
  postId: string;
  count: number;
  username: string;
};

export type IncrementResponse = {
  type: "increment";
  postId: string;
  count: number;
};

export type DecrementResponse = {
  type: "decrement";
  postId: string;
  count: number;
};

// Game API types
export interface JoinGameRequest {
  username: string;
  playerId: string;
}

export interface JoinGameResponse {
  success: boolean;
  gameId: string;
  playerId: string;
  gameState: import('./game').GameState;
}

export interface UpdatePlayerRequest {
  playerId: string;
  position: import('./game').Vector3;
  health: number;
  weapon: import('./game').WeaponState;
}

export interface UpdatePlayerResponse {
  success: boolean;
  gameState: import('./game').GameState;
}

export interface SpawnZombieRequest {
  gameId: string;
  zombieType: import('./game').ZombieType;
  position: import('./game').Vector3;
  mutations: import('./game').ZombieMutation[];
}

export interface SpawnZombieResponse {
  success: boolean;
  zombieId: string;
}

export interface DamageZombieRequest {
  zombieId: string;
  damage: number;
  playerId: string;
}

export interface DamageZombieResponse {
  success: boolean;
  zombieHealth: number;
  zombieKilled: boolean;
  xpGained: number;
  coinsGained: number;
}

export interface StartWaveRequest {
  gameId: string;
  waveNumber: number;
}

export interface StartWaveResponse {
  success: boolean;
  wave: import('./game').Wave;
}

export interface BuyShopItemRequest {
  playerId: string;
  itemId: string;
}

export interface BuyShopItemResponse {
  success: boolean;
  newCoins: number;
  item: import('./game').ShopItem;
}

export interface GetPlayerProgressRequest {
  playerId: string;
}

export interface GetPlayerProgressResponse {
  success: boolean;
  progress: import('./game').PlayerProgress;
}

export interface UpdatePlayerProgressRequest {
  playerId: string;
  xpGained: number;
  coinsGained: number;
  kills: number;
  damage: number;
  waveReached: number;
}

export interface UpdatePlayerProgressResponse {
  success: boolean;
  newLevel: number;
  newXp: number;
  newCoins: number;
  achievementsUnlocked: string[];
}
