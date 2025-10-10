import * as THREE from 'three';
import { GameEngine } from './game/engine/GameEngine';
import { PlayerController } from './game/PlayerController';
import { GameUI } from './game/ui/GameUI';
import { Player, GamePhase } from '../shared/types/game';
import { setDebug } from '../shared/debug';
import { WeaponsManager } from './game/Weapons';
import { colliderManager, ColliderType } from './game/engine/Collider';
import { Config } from './game/config';

// Game setup
const _canvas = document.getElementById('bg') as HTMLCanvasElement;
const _scene = new THREE.Scene();
_scene.background = new THREE.Color(0x0a0a0a); // Darker background for zombie game

const _camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
_camera.position.set(0, 15, 20);

const _renderer = new THREE.WebGLRenderer({ antialias: true, canvas: _canvas });
_renderer.setPixelRatio(window.devicePixelRatio ?? 1);
_renderer.setSize(window.innerWidth, window.innerHeight);
_renderer.setClearColor(0x0a0a0a, 1);
_renderer.shadowMap.enabled = true;
_renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Resize handler
window.addEventListener('resize', () => {
  const { innerWidth, innerHeight } = window;
  _camera.aspect = innerWidth / innerHeight;
  _camera.updateProjectionMatrix();
  _renderer.setSize(innerWidth, innerHeight);
});

// Initialize game systems
const _gameEngine = new GameEngine(_scene, _camera, _renderer);

// Toggle debug logs here
setDebug(true);

// Create local player
const _localPlayer: Player = {
  id: `player_${Date.now()}`,
  username: 'Player1',
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  health: 100,
  maxHealth: 100,
  // Initialize weapon state from the current WeaponInstance
  weapon: new WeaponsManager().currentWeapon.state,
  level: 1,
  xp: 0,
  coins: 100,
  isAlive: true,
  kills: 0,
  damageDealt: 0,
};

// Add player to game
_gameEngine.addPlayer(_localPlayer);

// Create player controller and UI
const _gameUI = new GameUI(_gameEngine.getGameState());

// Retrieve the PlayerInstance that GameEngine created when addPlayer() was called.
const _playerInstance = _gameEngine.getPlayerInstance(_localPlayer.id);
if (!_playerInstance) throw new Error('PlayerInstance not found after addPlayer');

const _playerController = new PlayerController(
  _playerInstance,
  _camera,
  _scene,
  _gameUI,
  _gameEngine
);

// Create (or reuse) a collider for the player's mesh. Use the instance.getMesh() reference.
let _playerCollider = colliderManager.getByMesh(_playerInstance.getMesh());
if (!_playerCollider) {
  _playerCollider = colliderManager.attach(_playerInstance.getMesh(), {
    type: ColliderType.SPHERE,
    radius: 0.9,
    isTrigger: false,
  });
}

// Start the first wave
setTimeout(() => {
  _gameEngine.startWave(1);
}, 2000);

// Game loop
let _lastTime = performance.now();

function _gameLoop(): void {
  requestAnimationFrame(_gameLoop);

  const currentTime = performance.now();
  const deltaTime = Math.min((currentTime - _lastTime) / 1000, 0.05);
  _lastTime = currentTime;

  // Update game systems
  _gameEngine.update(deltaTime);
  _playerController.update(deltaTime);

  // Update UI
  _gameUI.update(_gameEngine.getGameState(), _localPlayer);

  // Handle bullet-zombie collisions
  _handleBulletCollisions();
  // Handle zombie-player collisions / attacks
  _handleZombieAttacks(deltaTime);

  // Check for game over
  if (_gameEngine.getGameState().gamePhase === GamePhase.GAME_OVER) {
    // Game over logic is handled by UI
  }
}

function _handleBulletCollisions(): void {
  const bullets = _playerController.getBullets();
  const gameState = _gameEngine.getGameState();

  bullets.forEach((bullet) => {
    const bulletData = bullet.userData;
    const bulletPos = bullet.position;

    gameState.zombies.forEach((zombie) => {
      if (!zombie.isAlive) return;

      const distance = Math.sqrt(
        Math.pow(bulletPos.x - zombie.position.x, 2) + Math.pow(bulletPos.z - zombie.position.z, 2)
      );

      if (distance < 1) {
        // Collision detected
        // Damage zombie
        zombie.health -= bulletData.damage;

        // Remove bullet
        _playerController.removeBullet(bullet);

        // Update player stats
        _localPlayer.damageDealt += bulletData.damage;

        if (zombie.health <= 0) {
          zombie.isAlive = false;
          _localPlayer.kills = (_localPlayer.kills || 0) + Config.ONE_ZOMBIE_KILL_SCORE_INCREMENT;
          _localPlayer.xp = (_localPlayer.xp || 0) + Config.ONE_ZOMBIE_KILL_XP_INCREMENT;
          _localPlayer.coins = (_localPlayer.coins || 0) + Config.ONE_ZOMBIE_KILL_COIN_INCREMENT;

          // Remove zombie mesh
          const zombieMesh = _scene.getObjectByName(`zombie_${zombie.id}`) as THREE.Mesh;
          if (zombieMesh) {
            _scene.remove(zombieMesh);
          }
          // Remove collider for this zombie (search by mesh)
          if (zombieMesh) {
            const col = colliderManager.getByMesh(zombieMesh);
            if (col) colliderManager.removeById(col.id);
          }
        }
      }
    });
  });
}

// Track last attack timestamps per zombie so they respect a cooldown
const _zombieLastAttack = new Map<string, number>();

function _handleZombieAttacks(_deltaTime: number): void {
  const now = performance.now();
  // We'll use colliders to detect intersection
  const attackCooldown = 1000; // ms between zombie attacks

  const gameState = _gameEngine.getGameState();
  // Map colliders to zombie IDs to avoid repeated scene lookups
  const colliders = colliderManager.getAll();
  colliders.forEach((col) => {
    // We only care about sphere colliders that look like zombies (mesh name startsWith 'zombie_')
    const mesh = col.mesh as THREE.Object3D;
    if (!mesh || !mesh.name.startsWith('zombie_')) return;
    const zombieId = mesh.name.replace('zombie_', '');
    const zombie = gameState.zombies.find((z) => z.id === zombieId);
    if (!zombie || !zombie.isAlive) return;

    if (!_playerCollider) return;
    if (col.intersects(_playerCollider)) {
      const last = _zombieLastAttack.get(zombie.id) ?? 0;
      if (now - last >= attackCooldown) {
        const damage = zombie.damage ?? 5;
        _zombieLastAttack.set(zombie.id, now);

        // Apply damage using PlayerController API if available
        if (typeof _playerController.takeDamage === 'function') {
          _playerController.takeDamage(damage);
        } else {
          _localPlayer.health = Math.max(0, _localPlayer.health - damage);
        }
      }
    }
  });
}

// Start the game
_gameEngine.start();
_gameLoop();

// Debug toggle for colliders - press 'c' to toggle
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'c') {
    colliderManager.setDebug(!colliderManager.debugEnabled);
  }
});
