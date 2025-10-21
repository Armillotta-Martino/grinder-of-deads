import { GameState, Player, GamePhase, ShopItemType, ShopItem } from '../../../shared/types/game';
import { dbg } from '../../../shared/debug';
import { ShopUI } from './ShopUI';
import { Config } from '../config';
import { UtilsUI } from './UtilsUI';

/**
 * Game UI manager
 */
export class GameUI {
  /** The current game state */
  private _gameState: GameState;
  /** The local player instance */
  private _localPlayer?: Player;

  /* HUD Elements */
  private _hudContainer!: HTMLElement;
  private _xpDisplay!: HTMLElement;
  private _coinsDisplay!: HTMLElement;
  private _killsDisplay!: HTMLElement;
  private _healthBar!: HTMLElement;
  private _ammoDisplay!: HTMLElement;
  private _playerList!: HTMLElement;
  private _reloadAnimationPanel!: HTMLElement;

  /* UI Elements */
  private _uiContainer!: HTMLElement;
  private _waveInfo!: HTMLElement;
  private _gameOverPanel!: HTMLElement;

  /* Shop UI */
  private _shopUI!: ShopUI;

  /**
   * Creates an instance of the GameUI
   * @param gameState The current game state
   */
  constructor(gameState: GameState) {
    this._gameState = gameState;
    this._createUI();
  }

  /**
   * Creates the main UI container and its components
   */
  private _createUI(): void {
    // Create main UI container
    this._uiContainer = document.createElement('div');
    this._uiContainer.id = 'game-ui';
    this._uiContainer.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 1000;
      font-family: 'Arial', sans-serif;
      color: white;
    `;

    // Create health bar
    this._createHealthBar();

    // Create ammo display
    this._createAmmoDisplay();

    // Create wave info
    this._createWaveInfo();

    // Create player list
    this._createPlayerList();

    // Create shop UI component (attached to this.uiContainer)
    this._shopUI = new ShopUI(
      this._uiContainer,
      (item) => this.buyItem(item),
      () => this._localPlayer
    );

    // Create game over panel
    this._createGameOverPanel();

    // Create reload animation
    this._createReloadAnimation();

    document.body.appendChild(this._uiContainer);

    // Create a compact HUD (XP / Coins / Kills) in the top-right so it doesn't overlap the life bar
    this._hudContainer = document.createElement('div');
    this._hudContainer.style.cssText = `
      position: absolute;
      top: 50px;
      right: 12px;
      display: flex;
      gap: 8px;
      pointer-events: none;
      z-index: 1200;
      align-items: center;
    `;

    this._xpDisplay = document.createElement('div');
    this._coinsDisplay = document.createElement('div');
    this._killsDisplay = document.createElement('div');

    // Compact styling
    [this._xpDisplay, this._coinsDisplay, this._killsDisplay].forEach((el) => {
      el.style.cssText = `
        background: linear-gradient(180deg, rgba(255,255,255,0.04), rgba(0,0,0,0.25));
        padding: 6px 8px;
        border-radius: 8px;
        font-weight: 700;
        color: #fff;
        pointer-events: none;
        min-width: 60px;
        font-size: 12px;
        display: flex;
        align-items: center;
        gap: 6px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.45);
      `;
    });

    // Use small icons (emoji placeholders) for quick visuals
    this._xpDisplay.innerHTML = `<span style="font-size:12px">⭐</span><span id="xp-val">0</span>`;
    this._coinsDisplay.innerHTML = `<span style="font-size:12px">🪙</span><span id="coins-val">0</span>`;
    this._killsDisplay.innerHTML = `<span style="font-size:12px">☠️</span><span id="kills-val">0</span>`;

    this._hudContainer.appendChild(this._xpDisplay);
    this._hudContainer.appendChild(this._coinsDisplay);
    this._hudContainer.appendChild(this._killsDisplay);
    document.body.appendChild(this._hudContainer);
  }

  /**
   * Opens the in-game shop UI
   */
  public openShop(): void {
    this._shopUI.openShop();
  }

  /**
   * Closes the in-game shop UI
   */
  public closeShop(): void {
    this._shopUI.closeShop();
  }

  /**
   * Buys an item from the shop
   * @param item The shop item to buy
   */
  public buyItem(item: ShopItem): void {
    this._handleBuyItem(item);
  }

  /**
   * Handles buying an item from the shop
   * @param item The shop item to buy
   * @returns 
   */
  private _handleBuyItem(item: ShopItem): void {
    console.log('GameUI.handleBuyItem called for', item);
    if (!this._localPlayer) {
      console.warn('No local player available for purchase');
      return;
    }

    const cost = item.cost || 0;
    const coins = this._localPlayer.coins ?? 0;
    if (coins < cost) {
      console.warn('Not enough coins');
      return;
    }

    this._localPlayer.coins = coins - cost;

    // Apply item effects
    const localPlayer = this._localPlayer!; // captured to avoid TS narrowing issues inside closure
    item.effects.forEach((effect) => {
      if (effect.type === ShopItemType.HEALTH) {
        // Heal player by 50, capped at maxHealth
        localPlayer.health = Math.min(
          localPlayer.maxHealth,
          (localPlayer.health || 0) + 50
        );
      } else if (effect.type === ShopItemType.AMMO) {
        // Refill ammo for current weapon
        const ws = localPlayer.weapon;
        if (ws) {
          const templateWeapon = Config.TEMPLATE_MAP[ws.definitionId];
          if (templateWeapon) {
            // Set ammo to magazine size and carriedAmmo to remaining total (totalAmmo excludes magazine)
            const mag = templateWeapon.magazineSize ?? 0;
            const total = templateWeapon.totalAmmo ?? 0;
            ws.ammo = mag;
            // carriedAmmo represents ammo outside the magazine, so subtract the magazine amount
            ws.carriedAmmo = Math.max(0, total - mag);
          }
        }
      } else if (effect.type === ShopItemType.WEAPON) {
        console.log(`Unlocked weapon: ${item.name}`);
      }
    });

    // Update UI
    this._updateHUD(this._localPlayer);
    this._updateHealthBar(this._localPlayer);
    this._updateAmmoDisplay(this._localPlayer);

    // Close shop after purchase and show toast
    this._shopUI.closeShop();
    UtilsUI.showToast(`${item.name} purchased for $${item.cost}`);
  }

  /**
   * Creates the health bar UI element
   */
  private _createHealthBar(): void {
    const healthContainer = document.createElement('div');
    healthContainer.style.cssText = `
      position: absolute;
      top: 20px;
      left: 20px;
      width: 200px;
      height: 30px;
      background: rgba(0, 0, 0, 0.7);
      border: 2px solid #333;
      border-radius: 5px;
      pointer-events: auto;
    `;

    this._healthBar = document.createElement('div');
    this._healthBar.style.cssText = `
      width: 100%;
      height: 100%;
      background: linear-gradient(90deg, #ff4444 0%, #ffaa44 50%, #44ff44 100%);
      border-radius: 3px;
      transition: width 0.3s ease;
    `;

    const healthText = document.createElement('div');
    healthText.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-weight: bold;
      text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
      pointer-events: none;
    `;
    healthText.textContent = '100/100';

    healthContainer.appendChild(this._healthBar);
    healthContainer.appendChild(healthText);
    this._uiContainer.appendChild(healthContainer);
  }

  /**
   * Creates the ammo display UI element
   */
  private _createAmmoDisplay(): void {
    const ammoContainer = document.createElement('div');
    ammoContainer.style.cssText = `
      position: absolute;
      top: 60px;
      left: 20px;
      background: rgba(0, 0, 0, 0.7);
      padding: 10px;
      border-radius: 5px;
      pointer-events: auto;
    `;

    this._ammoDisplay = document.createElement('div');
    this._ammoDisplay.style.cssText = `
      font-size: 18px;
      font-weight: bold;
      text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    `;
    this._ammoDisplay.textContent = '12/12';

    ammoContainer.appendChild(this._ammoDisplay);
    this._uiContainer.appendChild(ammoContainer);
  }

  /**
   * Creates the wave info UI element
   */
  private _createWaveInfo(): void {
    const waveContainer = document.createElement('div');
    waveContainer.style.cssText = `
      position: absolute;
      top: 20px;
      right: 20px;
      background: rgba(0, 0, 0, 0.7);
      padding: 15px;
      border-radius: 5px;
      pointer-events: auto;
    `;

    this._waveInfo = document.createElement('div');
    this._waveInfo.style.cssText = `
      font-size: 16px;
      font-weight: bold;
      text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    `;

    waveContainer.appendChild(this._waveInfo);
    this._uiContainer.appendChild(waveContainer);
  }

  /**
   * Creates the player list UI element
   */
  private _createPlayerList(): void {
    const playerContainer = document.createElement('div');
    playerContainer.style.cssText = `
      position: absolute;
      bottom: 20px;
      left: 20px;
      background: rgba(0, 0, 0, 0.7);
      padding: 10px;
      border-radius: 5px;
      min-width: 200px;
      pointer-events: auto;
    `;

    const title = document.createElement('div');
    title.style.cssText = `
      font-weight: bold;
      margin-bottom: 5px;
      text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    `;
    title.textContent = 'Players';

    this._playerList = document.createElement('div');
    this._playerList.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 3px;
    `;

    playerContainer.appendChild(title);
    playerContainer.appendChild(this._playerList);
    this._uiContainer.appendChild(playerContainer);
  }

  /**
   * Creates the game over panel UI element
   */
  private _createGameOverPanel(): void {
    this._gameOverPanel = document.createElement('div');
    this._gameOverPanel.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 500px;
      height: 300px;
      background: rgba(0, 0, 0, 0.95);
      border: 2px solid #ff4444;
      border-radius: 10px;
      padding: 30px;
      display: none;
      pointer-events: auto;
      text-align: center;
    `;

    const title = document.createElement('div');
    title.style.cssText = `
      font-size: 32px;
      font-weight: bold;
      color: #ff4444;
      margin-bottom: 20px;
    `;
    title.textContent = 'Game Over';

    const stats = document.createElement('div');
    stats.id = 'game-over-stats';
    stats.style.cssText = `
      font-size: 16px;
      margin-bottom: 20px;
      line-height: 1.5;
    `;

    const restartButton = document.createElement('button');
    restartButton.style.cssText = `
      background: #44ff44;
      color: white;
      border: none;
      border-radius: 5px;
      padding: 10px 20px;
      font-size: 16px;
      cursor: pointer;
      margin-right: 10px;
    `;
    restartButton.textContent = 'Restart';
    restartButton.onclick = () => this.restartGame();

    const quitButton = document.createElement('button');
    quitButton.style.cssText = `
      background: #ff4444;
      color: white;
      border: none;
      border-radius: 5px;
      padding: 10px 20px;
      font-size: 16px;
      cursor: pointer;
    `;
    quitButton.textContent = 'Quit';
    quitButton.onclick = () => this._quitGame();

    this._gameOverPanel.appendChild(title);
    this._gameOverPanel.appendChild(stats);
    this._gameOverPanel.appendChild(restartButton);
    this._gameOverPanel.appendChild(quitButton);
    this._uiContainer.appendChild(this._gameOverPanel);
  }

  /**
   * Creates the reload animation UI element
   */
  private _createReloadAnimation(): void {
    this._reloadAnimationPanel = document.createElement('div');
    this._reloadAnimationPanel.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 120px;
      height: 120px;
      background: rgba(0, 0, 0, 0.85);
      border: 1px solid #2e7d32;
      border-radius: 12px;
      display: none;
      pointer-events: none;
      box-shadow: 0 4px 16px rgba(0,0,0,0.4);
    `;

    const circle = document.createElement('div');
    circle.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 48px;
      height: 48px;
      border-radius: 50%;
      border: 4px solid #2e7d32;
      border-top-color: transparent;
      animation: gameui-spin 1s linear infinite;
    `;

    const styleId = 'gameui-loading-keyframes';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        @keyframes gameui-spin {
          from { transform: translate(-50%, -50%) rotate(0deg); }
          to   { transform: translate(-50%, -50%) rotate(360deg); }
        }
      `;
      document.head.appendChild(style);
    }

    this._reloadAnimationPanel.appendChild(circle);
    this._uiContainer.appendChild(this._reloadAnimationPanel);
  }

  /**
   * Updates the game UI elements based on the current game state
   * @param gameState The current game state
   * @param localPlayer The local player object (if available)
   */
  public update(gameState: GameState, localPlayer?: Player): void {
    this._gameState = gameState;

    // Keep reference to local player for HUD and shop interactions
    if (localPlayer) {
      this._localPlayer = localPlayer;
      this._updateHealthBar(localPlayer);
      this._updateAmmoDisplay(localPlayer);
      this._updateHUD(localPlayer);
    }

    this._updateWaveInfo();
    this._updatePlayerList();
    this._updateGameOverPanel();
  }

  /**
   * Updates the health bar UI element for the specified player
   * @param player The player object to update the health bar for
   */
  private _updateHealthBar(player: Player): void {
    const healthPercentage = (player.health / player.maxHealth) * 100;
    this._healthBar.style.width = `${healthPercentage}%`;

    const healthText = this._healthBar.parentElement?.querySelector('div:last-child');
    if (healthText) {
      healthText.textContent = `${Math.round(player.health)}/${player.maxHealth}`;
    }
  }

  /**
   * Updates the ammo display UI element for the specified player
   * @param player The player object to update the ammo display for
   */
  private _updateAmmoDisplay(player: Player): void {
    this._ammoDisplay.textContent = `${player.weapon?.ammo}/${player.weapon?.carriedAmmo}`;
  }

  /**
   * Updates the HUD UI elements for the specified player
   * @param player The player object to update the HUD for
   */
  private _updateHUD(player: Player): void {
    // Update the numeric spans inside each HUD item so icons remain visible
    const xpSpan = this._xpDisplay.querySelector('#xp-val');
    const coinsSpan = this._coinsDisplay.querySelector('#coins-val');
    const killsSpan = this._killsDisplay.querySelector('#kills-val');

    if (xpSpan) xpSpan.textContent = String(player.xp ?? 0);
    else this._xpDisplay.textContent = `XP: ${player.xp ?? 0}`;

    if (coinsSpan) coinsSpan.textContent = String(player.coins ?? 0);
    else this._coinsDisplay.textContent = `Coins: ${player.coins ?? 0}`;

    if (killsSpan) killsSpan.textContent = String(player.kills ?? 0);
    else this._killsDisplay.textContent = `Kills: ${player.kills ?? 0}`;
  }

  /**
   * Updates the wave information UI element
   */
  private _updateWaveInfo(): void {
    const wave = this._gameState.currentWave;
    let waveText = `Wave ${wave.number}`;

    if (this._gameState.gamePhase === GamePhase.PREPARATION) {
      waveText += `\nPreparation: ${Math.ceil(wave.timeRemaining)}s`;
    } else if (this._gameState.gamePhase === GamePhase.WAVE_ACTIVE) {
      const aliveZombies = this._gameState.zombies.filter((z) => z.isAlive).length;
      waveText += `\nZombies: ${aliveZombies}`;
    } else if (this._gameState.gamePhase === GamePhase.WAVE_COMPLETE) {
      waveText += `\nWave Complete!`;
    }

    this._waveInfo.textContent = waveText;
  }

  /**
   * Updates the player list UI element
   */
  private _updatePlayerList(): void {
    this._playerList.innerHTML = '';

    this._gameState.players.forEach((player) => {
      const playerElement = document.createElement('div');
      playerElement.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 2px 5px;
        background: ${player.isAlive ? 'rgba(0, 255, 0, 0.2)' : 'rgba(255, 0, 0, 0.2)'};
        border-radius: 3px;
        font-size: 12px;
      `;

      const nameElement = document.createElement('span');
      nameElement.textContent = player.username;

      const healthElement = document.createElement('span');
      healthElement.textContent = `${Math.round(player.health)}/${player.maxHealth}`;

      playerElement.appendChild(nameElement);
      playerElement.appendChild(healthElement);
      this._playerList.appendChild(playerElement);
    });
  }

  /**
   * Updates the game over panel UI element
   */
  private _updateGameOverPanel(): void {
    if (this._gameState.gamePhase === GamePhase.GAME_OVER) {
      this._gameOverPanel.style.display = 'block';

      const stats = this._gameOverPanel.querySelector('#game-over-stats');
      if (stats) {
        stats.innerHTML = `
          <div>Wave Reached: ${this._gameState.currentWave.number}</div>
          <div>Total Kills: ${this._gameState.totalKills}</div>
          <div>Total Damage: ${this._gameState.totalDamage}</div>
          <div>XP Gained: ${this._calculateXPGained()}</div>
          <div>Coins Gained: ${this._calculateCoinsGained()}</div>
        `;
      }
    } else {
      this._gameOverPanel.style.display = 'none';
    }
  }

  /**
   * Shows a loading panel with animation
   */
  public showLoadingPanel(): void {
    this._reloadAnimationPanel.style.display = 'block';
    dbg('loading panel show');
  }

  /**
   * Hides the loading panel
   */
  public hideLoadingPanel(): void {
    this._reloadAnimationPanel.style.display = 'none';
    dbg('loading panel hide');
  }

  /**
   * Calculates the XP gained by the player
   * @returns The total XP gained
   */
  private _calculateXPGained(): number {
    // Simple XP calculation based on wave reached and kills
    return this._gameState.currentWave.number * 100 + this._gameState.totalKills * 10;
  }

  /**
   * Calculates the coins gained by the player
   * @returns The total coins gained
   */
  private _calculateCoinsGained(): number {
    // Simple coin calculation
    return this._gameState.currentWave.number * 50 + this._gameState.totalKills * 5;
  }

  /**
   * Restarts the game
   */
  private restartGame(): void {
    // This would typically make an API call to restart the game
    console.log('Restarting game...');
    // TODO: Implement restart logic
  }

  /**
   * Quits the game
   */
  private _quitGame(): void {
    // This would typically navigate back to the main menu
    console.log('Quitting game...');
    // TODO: Implement quit logic
  }

  /**
   * Destroys the GameUI and removes it from the DOM
   */
  public destroy(): void {
    if (this._uiContainer.parentElement) {
      this._uiContainer.parentElement.removeChild(this._uiContainer);
    }
  }
}
