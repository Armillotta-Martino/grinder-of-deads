import { Player, ShopItem, ShopItemType } from '../../../shared/types/game';

/**
 * Shop UI class
 */
export class ShopUI {
  /** UI container element */
  private _uiContainer: HTMLElement;
  private _shopPanel!: HTMLElement;
  private _isShopOpen: boolean = false;
  /** 
   * Callback when an item is bought 
   * This should stay here even if unused
  */
  private _onBuy: (item: ShopItem) => void;
  /** 
   * Get the local player object
   * This should stay here even if unused as it is a callback
   * --- IGNORE ---
   */
  private _getLocalPlayer: () => Player | undefined;

  /**
   * Shop UI constructor
   * @param uiContainer The UI container element
   * @param onBuy Callback when an item is bought
   * @param getLocalPlayer Function to get the local player object
   */
  constructor(
    uiContainer: HTMLElement,
    onBuy: (item: ShopItem) => void,
    getLocalPlayer: () => Player | undefined
  ) {
    this._uiContainer = uiContainer;
    this._onBuy = onBuy;
    this._getLocalPlayer = getLocalPlayer;
    this._createShopPanel();
  }

  /**
   * Creates the shop panel UI
   */
  private _createShopPanel(): void {
    this._shopPanel = document.createElement('div');
    this._shopPanel.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 600px;
      height: 400px;
      background: rgba(0, 0, 0, 0.9);
      border: 2px solid #444;
      border-radius: 10px;
      padding: 20px;
      display: none;
      pointer-events: auto;
      overflow-y: auto;
    `;

    const title = document.createElement('div');
    title.style.cssText = `
      font-size: 24px;
      font-weight: bold;
      text-align: center;
      margin-bottom: 20px;
      color: #ffaa44;
    `;
    title.textContent = 'Shop';

    const shopContent = document.createElement('div');
    shopContent.id = 'shop-content';
    shopContent.style.cssText = `
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 15px;
    `;

    this._shopPanel.appendChild(title);
    this._shopPanel.appendChild(shopContent);
    this._uiContainer.appendChild(this._shopPanel);
  }

  /**
   * Toggle the shop UI visibility
   */
  public toggleShop(): void {
    this._isShopOpen = !this._isShopOpen;
    this._shopPanel.style.display = this._isShopOpen ? 'block' : 'none';
    this._uiContainer.style.pointerEvents = this._isShopOpen ? 'auto' : 'none';

    if (this._isShopOpen) this.populateShop();
  }

  /**
   * Opens the shop UI
   * @returns
   */
  public openShop(): void {
    if (this._isShopOpen) return;
    this._isShopOpen = true;
    this._shopPanel.style.display = 'block';
    this._uiContainer.style.pointerEvents = 'auto';
    this.populateShop();
  }

  /**
   * Closes the shop UI
   * @returns
   */
  public closeShop(): void {
    this._isShopOpen = false;
    this._shopPanel.style.display = 'none';
    this._uiContainer.style.pointerEvents = 'none';
  }

  /**
   * Populates the shop UI with available items
   * @returns
   */
  private populateShop(): void {
    const shopContent = this._shopPanel.querySelector('#shop-content');
    if (!shopContent) return;

    shopContent.innerHTML = '';

    // TODO I can add shop items dynamically later based on player objects
    // Example the price of the ammo for the Assault Rifle could be higher
    const shopItems: ShopItem[] = [
      {
        name: 'Health Pack',
        description: 'Restore 50 health',
        cost: 100,
        id: 'health_pack',
        effects: [{ type: ShopItemType.HEALTH, value: 50 }],
        unlocked: true,
      },
      {
        name: 'Ammo Pack',
        description: 'Reload weapon',
        cost: 50,
        id: 'ammo_pack',
        effects: [{ type: ShopItemType.AMMO, value: 1 }],
        unlocked: true,
      },
      {
        name: 'Assault Rifle',
        description: 'High damage, fast fire rate',
        cost: 500,
        id: 'assault_rifle',
        effects: [{ type: ShopItemType.WEAPON, value: 'assault_rifle' }],
        unlocked: true,
      },
      {
        name: 'Shotgun',
        description: 'High damage, short range',
        cost: 400,
        id: 'shotgun',
        effects: [{ type: ShopItemType.WEAPON, value: 'shotgun' }],
        unlocked: true,
      },
    ];

    shopItems.forEach((item) => {
      const itemElement = document.createElement('div');
      itemElement.style.cssText = `
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid #444;
        border-radius: 5px;
        padding: 15px;
        cursor: pointer;
        pointer-events: auto;
        transition: background 0.2s;
      `;

      itemElement.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 5px;">${item.name}</div>
        <div style="font-size: 12px; margin-bottom: 10px; color: #ccc;">${item.description}</div>
        <div style="color: #ffaa44; font-weight: bold;">$${item.cost}</div>
      `;

      itemElement.addEventListener('click', (ev) => {
        ev.stopPropagation();
        // Check affordability
        const player = this._getLocalPlayer ? this._getLocalPlayer() : undefined;
        const playerCoins = player ? (player.coins ?? 0) : 0;
        if (playerCoins < item.cost) {
          // Optionally show a quick flash or deny sound
          itemElement.style.opacity = '0.6';
          return;
        }
        this._onBuy(item);
      });
      itemElement.addEventListener(
        'mouseover',
        () => (itemElement.style.background = 'rgba(255, 255, 255, 0.2)')
      );
      itemElement.addEventListener(
        'mouseout',
        () => (itemElement.style.background = 'rgba(255, 255, 255, 0.1)')
      );

      shopContent.appendChild(itemElement);
    });
  }
}
