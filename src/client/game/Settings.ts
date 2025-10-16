import { Config } from './config';

export interface GameSettings {
  cameraSensitivity: number;
  playerWalkSpeed: number;
}

const STORAGE_KEY = 'devvit_game_settings_v1';

function load(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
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

function save(s: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch (e) {
    // ignore storage errors
  }
}

const settings: GameSettings = load();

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
