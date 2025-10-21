import { Config } from './config';

/**
 * Game settings interface
 */
export interface GameSettings {
  cameraSensitivity: number;
  playerWalkSpeed: number;
}

/**
 * Loads the game settings from local storage
 * @returns The loaded game settings
 */
function load(): GameSettings {
  try {
    const raw = localStorage.getItem(Config.STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        cameraSensitivity:
          typeof parsed.cameraSensitivity === 'number' ? parsed.cameraSensitivity : Config.PLAYER_CAMERA_SENSITIVITY,
        playerWalkSpeed:
          typeof parsed.playerWalkSpeed === 'number' ? parsed.playerWalkSpeed : Config.PLAYER_WALK_SPEED,
      };
    }
  } catch (e) {
    // ignore parse errors
  }

  return {
    cameraSensitivity: Config.PLAYER_CAMERA_SENSITIVITY,
    playerWalkSpeed: Config.PLAYER_WALK_SPEED,
  };
}

/**
 * Saves the game settings to local storage
 * @param s The game settings to save
 */
function save(s: GameSettings): void {
  try {
    localStorage.setItem(Config.STORAGE_KEY, JSON.stringify(s));
  } catch (e) {
    // ignore storage errors
  }
}

/**
 * The singleton settings object
 */
const settings: GameSettings = load();

/**
 * Game settings interface
 */
export const Settings = {
  get cameraSensitivity() {
    return settings.cameraSensitivity;
  },
  set cameraSensitivity(v: number) {
    settings.cameraSensitivity = v;
    save(settings);
  },
  get playerWalkSpeed() {
    return settings.playerWalkSpeed;
  },
  set playerWalkSpeed(v: number) {
    settings.playerWalkSpeed = v;
    save(settings);
  },
  export() {
    return { ...settings };
  },
};

// Expose to window for quick debugging in the console
declare global {
  interface Window {
    gameSettings?: GameSettings;
  }
}
window.gameSettings = Settings.export();
