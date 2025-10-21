// Menu UI - lightweight overlay

/**
 * Callback type for menu actions
 */
export type MenuCallback = () => void;

/**
 * Options for configuring the MenuUI
 */
export interface MenuOptions {
  onStart?: MenuCallback;
  onSettings?: MenuCallback;
  onCredits?: MenuCallback;
}

/**
 * MenuUI
 *
 * Lightweight HTML-based menu overlay. Non-invasive styling so it matches the
 * simple HUD look in `GameUI`. Buttons call back into the host to perform
 * actions (start game, open settings, show credits).
 */
export class MenuUI {
  /* UI Elements */
  private _container: HTMLElement;
  private _overlay: HTMLElement;
  private _btnStart: HTMLButtonElement;
  private _btnSettings: HTMLButtonElement;
  private _btnCredits: HTMLButtonElement;
  private _visible: boolean = false;
  private _opts: MenuOptions;

  /**
   * Creates an instance of the MenuUI
   * @param opts Options for configuring the MenuUI
   */
  constructor(opts: MenuOptions = {}) {
    this._opts = opts;

    this._container = document.createElement('div');
    this._container.id = 'menu-ui';
    this._container.style.cssText = `
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 3000;
      pointer-events: none; /* enable only when visible */
      font-family: 'Arial', sans-serif;
    `;

    this._overlay = document.createElement('div');
    this._overlay.style.cssText = `
      width: 520px;
      padding: 24px;
      background: rgba(0,0,0,0.85);
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.6);
      display: flex;
      flex-direction: column;
      gap: 12px;
      align-items: center;
      pointer-events: auto;
    `;

    const title = document.createElement('div');
    title.textContent = 'My Arena';
    title.style.cssText = `
      font-size: 28px;
      font-weight: 800;
      color: #fff;
      margin-bottom: 6px;
    `;

    this._btnStart = document.createElement('button');
    this._btnStart.textContent = 'Start Game';
    this._btnStart.style.cssText = this._buttonStyle();
    this._btnStart.onclick = () => {
      if (this._opts.onStart) this._opts.onStart();
    };

    this._btnSettings = document.createElement('button');
    this._btnSettings.textContent = 'Settings';
    this._btnSettings.style.cssText = this._buttonStyle();
    this._btnSettings.onclick = () => {
      if (this._opts.onSettings) this._opts.onSettings();
    };

    this._btnCredits = document.createElement('button');
    this._btnCredits.textContent = 'Credits';
    this._btnCredits.style.cssText = this._buttonStyle();
    this._btnCredits.onclick = () => {
      if (this._opts.onCredits) this._opts.onCredits();
    };

    this._overlay.appendChild(title);
    this._overlay.appendChild(this._btnStart);
    this._overlay.appendChild(this._btnSettings);
    this._overlay.appendChild(this._btnCredits);

    this._container.appendChild(this._overlay);

    // start hidden
    this.hide();

    document.body.appendChild(this._container);
  }

  /**
   * Returns the CSS styles for a button element
   * @returns The CSS styles as a string
   */
  private _buttonStyle(): string {
    return `
      background: linear-gradient(180deg, #4CAF50, #2E7D32);
      color: white;
      border: none;
      padding: 10px 18px;
      border-radius: 8px;
      font-size: 16px;
      cursor: pointer;
      min-width: 220px;
    `;
  }

  /**
   * Show the menu UI
   */
  public show(): void {
    this._container.style.display = 'flex';
    this._container.style.pointerEvents = 'auto';
    this._visible = true;
  }

  /**
   * Hide the menu UI
   */
  public hide(): void {
    this._container.style.display = 'none';
    this._container.style.pointerEvents = 'none';
    this._visible = false;
  }

  /**
   * Toggle the menu UI visibility
   */
  public toggle(): void {
    if (this._visible) this.hide();
    else this.show();
  }
}
