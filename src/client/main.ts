import * as THREE from 'three';
import { GameEngine } from './game/engine/GameEngine';
import { PlayerController } from './game/PlayerController';
import { GameUI } from './game/ui/GameUI';
import { MenuUI } from './game/ui/MenuUI';
import { SettingsUI } from './game/ui/SettingsUI';
import { PauseUI } from './game/ui/PauseUI';
import { AudioManager } from './game/engine/audio/AudioManager';
import { Player, GamePhase } from '../shared/types/game';
import { setDebug } from '../shared/debug';
import { WeaponsManager } from './game/engine/weapon/WeaponManager';
import { colliderManager } from './game/engine/collider/ColliderManager';
import { BulletInstance } from './game/instances/BulletInstance';
import { Config } from './game/config';

// Game setup
const _canvas = document.getElementById('bg') as HTMLCanvasElement;
const _scene = new THREE.Scene();
_scene.background = new THREE.Color(0x0a0a0a); // Darker background for zombie game

// #region Menu camera
/**
 * Menu camera
 */

// Menu camera setup
const _menuCamera: THREE.PerspectiveCamera = new THREE.PerspectiveCamera(
  Config.MENU_CAMERA_FOV,
  window.innerWidth / window.innerHeight,
  Config.MENU_CAMERA_NEAR,
  Config.MENU_CAMERA_FAR
);
_menuCamera.position.set(
  Config.MENU_CAMERA_POSITION.x,
  Config.MENU_CAMERA_POSITION.y,
  Config.MENU_CAMERA_POSITION.z
);

// #endregion

const _renderer = new THREE.WebGLRenderer({ antialias: true, canvas: _canvas });
_renderer.setPixelRatio(window.devicePixelRatio ?? 1);
_renderer.setSize(window.innerWidth, window.innerHeight);
_renderer.setClearColor(0x0a0a0a, 1);
_renderer.shadowMap.enabled = true;
_renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Initialize game systems
const _gameEngine = GameEngine.getInstance(_scene, _menuCamera, _renderer);

// Initialize BulletInstance debug group now that the scene and engine exist
try {
  BulletInstance.initDebugGroup(_scene);
} catch (e) {
  // ignore if init fails
}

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

// #region UI

/**
 * UI
 */

/**
 * Game UI
 */

// Create player controller and UI
const _gameUI = new GameUI(_gameEngine.getGameState());

/**
 * Settings UI
 */

// Settings panel (singleton for this page)
const settingsUI = new SettingsUI((newSettings) => {
  // propagate to global window copy for quick access; PlayerController can read window.gameSettings
  try {
    window.gameSettings = { ...newSettings };
  } catch (e) {
    // ignore
  }
});

// When settings panel is closed, return to menu
settingsUI.setOnClose(() => {
  _menu.show();
});

/**
 * Menu UI
 */

// Create main menu and wire basic callbacks
const _menu = new MenuUI({
  onStart: () => {
    _menu.hide();
    // Start the game
    _gameEngine.isGameStarted = true;
    _gameEngine.start();
    // Kick off the first wave after a short delay so the player sees the UI
    setTimeout(() => _gameEngine.startWave(1), 500);
  },
  onSettings: () => {
    _menu.hide();
    try {
      settingsUI.show();
    } catch (e) {
      alert('Settings: Adjust your preferences here');
    }
  },
  onCredits: () => {
    alert('Credits: Created by the team');
  },
});

/**
 * Pause UI
 */

// Pause UI (shown when game is running)
const pauseUI = new PauseUI({
  onResume: () => {
    // unpause engine
    try {
      _gameEngine.resume();
    } catch (e) {
      console.warn('Failed to resume engine', e);
    }
  },
  onSettings: () => {
    pauseUI.hide();
    settingsUI.show();
  },
  onQuit: () => {
    // stop game and return to main menu
    try {
      _gameEngine.pause();
    } catch (e) {
      console.warn('Failed to pause engine on quit', e);
    }
    _menu.show();
  },
});

// Show menu on startup
_menu.show();

// #endregion

// Retrieve the PlayerInstance that GameEngine created when addPlayer() was called.
const _playerInstance = _gameEngine.getPlayerInstance(_localPlayer.id);
if (!_playerInstance) throw new Error('PlayerInstance not found after addPlayer');

// Create player controller to handle inputs and camera
const _playerController = new PlayerController(_playerInstance, _scene, _gameUI);

// Switch the engine to render from the player's camera now that it's initialized
_gameEngine.setActiveCamera(_playerInstance.camera);

// Game loop
let _lastTime = performance.now();

function _gameLoop(): void {
  requestAnimationFrame(_gameLoop);

  const currentTime = performance.now();
  const deltaTime = Math.min((currentTime - _lastTime) / 1000, 0.05);
  _lastTime = currentTime;

  // Render only the menu camera so the menu remains responsive
  try {
    _renderer.render(_scene, _menuCamera);
  } catch (e) {
    // ignore render errors
  }

  // Check if the game has started and is not paused
  if (_gameEngine.isGameStarted && !_gameEngine.isGamePaused) {
    // Update game systems only after the player pressed Start
    _gameEngine.update(deltaTime);
    _playerController.update(deltaTime);
  }

  // Keep UI alive so e.g. menu visual state can be refreshed if needed
  _gameUI.update(_gameEngine.getGameState(), _localPlayer);

  // Check for game over
  if (_gameEngine.getGameState().gamePhase === GamePhase.GAME_OVER) {
    // Game over logic is handled by UI
  }
}

// Start the game
_gameEngine.start();
_gameLoop();


// #region Window Events

// Ensure AudioContext starts after first user gesture (unlocked state in browsers)
const _ensureAudioOnce = async (): Promise<void> => {
  try {
    await AudioManager.getInstance().ensureStarted();
  } catch (e) {
    console.warn('Audio unlock failed', e);
  } finally {
    window.removeEventListener('click', _ensureAudioOnce as EventListenerOrEventListenerObject);
    window.removeEventListener('keydown', _ensureAudioOnce as EventListenerOrEventListenerObject);
  }
};
window.addEventListener('click', _ensureAudioOnce as EventListenerOrEventListenerObject);
window.addEventListener('keydown', _ensureAudioOnce as EventListenerOrEventListenerObject);

// Debug toggle for colliders - press 'c' to toggle
window.addEventListener('keydown', (e) => {
  // Toggle collider debug meshes and bullet debug with 'c'
  if (e.key.toLowerCase() === 'c') {
  const newState = !colliderManager.debugEnabled;
  colliderManager.debugEnabled = newState;

    try {
      // Toggle bullet debug on the BulletInstance static helper
      BulletInstance.setDebugEnabled(newState);
    } catch (err) {
      // ignore if engine not initialized yet
    }
  }

  // Toggle main menu with ESC
  if (e.key === 'Escape') {
    // Pause or resume the game when toggling the menu
    if (_gameEngine.isGamePaused) {
      _gameEngine.resume();
    } else {
      _gameEngine.pause();
    }

    // Show or hide the pause menu UI
    pauseUI.toggle();
  }
});

// Update active camera on resize
window.addEventListener('resize', () => {
  const { innerWidth, innerHeight } = window;
  try {
    const active = _gameEngine.getActiveCamera();
    active.aspect = innerWidth / innerHeight;
    active.updateProjectionMatrix();
    _renderer.setSize(innerWidth, innerHeight);
  } catch (e) {
    // ignore if engine not initialized
  }
});

// #endregion
