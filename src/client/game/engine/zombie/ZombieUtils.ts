import { Vector3, ZombieMutation, ZombieType } from '../../../../shared/types/game';
import { Config } from '../../config';

export class ZombieUtils {
  /**
   * Get a random spawn position for a zombie
   * @returns Random spawn position
   */
  public static getRandomSpawnPosition(): Vector3 {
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

  /**
   * Get a random set of mutations for a zombie
   * @param availableMutations List of available mutations
   * @returns Randomly selected mutations
   */
  public static getRandomMutations(availableMutations: ZombieMutation[]): ZombieMutation[] {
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

  /**
   * Get the health of a zombie
   * @param type Zombie type
   * @param mutations Zombie mutations
   * @returns Zombie health
   */
  public static getZombieHealth(type: ZombieType, mutations: ZombieMutation[]): number {
    const baseHealth = Config.ZOMBIE_BASE_HEALTH;

    let health = baseHealth[type];
    if (mutations.includes(ZombieMutation.HEALTH_BOOST)) {
      health *= Config.ZOMBIE_MUTATION_HEALTH_BOOST;
    }

    return health;
  }

  /**
   * Get the speed of a zombie
   * @param type Zombie type
   * @param mutations Zombie mutations
   * @returns Zombie speed
   */
  public static getZombieSpeed(type: ZombieType, mutations: ZombieMutation[]): number {
    const baseSpeed = Config.ZOMBIE_BASE_SPEED;

    let speed = baseSpeed[type];
    if (mutations.includes(ZombieMutation.SPEED_BOOST)) {
      speed *= Config.ZOMBIE_MUTATION_SPEED_BOOST;
    }

    return speed;
  }

  /**
   * Get the damage of a zombie
   * @param type Zombie type
   * @param mutations Zombie mutations
   * @returns Zombie damage
   */
  public static getZombieDamage(type: ZombieType, mutations: ZombieMutation[]): number {
    const baseDamage = Config.ZOMBIE_BASE_DAMAGE;

    let damage = baseDamage[type];
    if (mutations.includes(ZombieMutation.DAMAGE_BOOST)) {
      damage *= Config.ZOMBIE_MUTATION_DAMAGE_BOOST;
    }

    return damage;
  }
}
