import * as THREE from 'three';
import { GameEngine } from './game/engine/GameEngine';
import { PlayerController } from './game/PlayerController';
import { GameUI } from './game/ui/GameUI';
import { Player, GamePhase } from '../shared/types/game';
import { setDebug } from '../shared/debug';
import { WeaponsManager } from './game/Weapons';
import { colliderManager } from './game/engine/Collider';
import { Config } from './game/config';

// Game setup
const _canvas = document.getElementById('bg') as HTMLCanvasElement;
const _scene = new THREE.Scene();
_scene.background = new THREE.Color(0x0a0a0a); // Darker background for zombie game

const _menuCamera: THREE.PerspectiveCamera = new THREE.PerspectiveCamera(
    Config.MENU_CAMERA_FOV,
    window.innerWidth / window.innerHeight,
    Config.MENU_CAMERA_NEAR,
    Config.MENU_CAMERA_FAR
  );
_menuCamera.position.set(Config.MENU_CAMERA_POSITION.x, Config.MENU_CAMERA_POSITION.y, Config.MENU_CAMERA_POSITION.z);

const _renderer = new THREE.WebGLRenderer({ antialias: true, canvas: _canvas });
_renderer.setPixelRatio(window.devicePixelRatio ?? 1);
_renderer.setSize(window.innerWidth, window.innerHeight);
_renderer.setClearColor(0x0a0a0a, 1);
_renderer.shadowMap.enabled = true;
_renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Resize handler
window.addEventListener('resize', () => {
  const { innerWidth, innerHeight } = window;
  _menuCamera.aspect = innerWidth / innerHeight;
  _menuCamera.updateProjectionMatrix();
  _renderer.setSize(innerWidth, innerHeight);
});

// Initialize game systems
const _gameEngine = GameEngine.getInstance(_scene, _menuCamera, _renderer);

// Toggle debug logs here
setDebug(true);

// Create local player
const _localPlayer: Player = {
  id: `player_${Date.now()}`,
  username: 'Player1',
  // I put the player a bit above ground to avoid mesh under the floor
  position: { x: 0, y: 15, z: 0 },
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

// Create player controller to handle inputs and camera
const _playerController = new PlayerController(
  _playerInstance,
  _scene,
  _gameUI
);

// Switch the engine to render from the player's camera now that it's initialized
_gameEngine.setActiveCamera(_playerInstance.camera);

// Also update active camera on resize
window.addEventListener('resize', () => {
  const { innerWidth, innerHeight } = window;
  try {
    const active = _gameEngine.getActiveCamera();
    active.aspect = innerWidth / innerHeight;
    active.updateProjectionMatrix();
  } catch (e) {
    // ignore if engine not initialized
  }
});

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

  // Check for game over
  if (_gameEngine.getGameState().gamePhase === GamePhase.GAME_OVER) {
    // Game over logic is handled by UI
  }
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
