/**
 * Callback type for pause menu actions
 */
export type PauseCallback = () => void;

/**
 * Options for configuring the Pause UI
 */
export interface PauseOptions {
  onResume?: PauseCallback;
  onSettings?: PauseCallback;
  onQuit?: PauseCallback;
}

/**
 * Pause UI class
 */
export class PauseUI {
  /* UI Elements */
  private _container: HTMLElement;
  private _overlay: HTMLElement;
  private _visible: boolean = false;
  private _opts: PauseOptions;

  /**
   * Creates an instance of the PauseUI
   * @param opts Options for configuring the Pause UI
   */
  constructor(opts: PauseOptions = {}) {
    this._opts = opts;

    this._container = document.createElement('div');
    this._container.id = 'pause-ui';
    this._container.style.cssText = `
      position: fixed;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 3200;
      pointer-events: none;
      font-family: 'Arial', sans-serif;
    `;

    this._overlay = document.createElement('div');
    this._overlay.style.cssText = `
      width: 420px;
      padding: 20px;
      background: rgba(0,0,0,0.9);
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      align-items: stretch;
      pointer-events: auto;
      color: #fff;
    `;

    const title = document.createElement('div');
    title.textContent = 'Paused';
    title.style.cssText = `font-size: 20px; font-weight: 800; text-align: center;`;

    const resumeBtn = document.createElement('button');
    resumeBtn.textContent = 'Resume';
    resumeBtn.style.cssText = this._buttonStyle('#4CAF50', '#2E7D32');
    resumeBtn.onclick = () => { if (this._opts.onResume) this._opts.onResume(); this.hide(); };

    const settingsBtn = document.createElement('button');
    settingsBtn.textContent = 'Settings';
    settingsBtn.style.cssText = this._buttonStyle('#2196F3', '#1565C0');
    settingsBtn.onclick = () => { if (this._opts.onSettings) this._opts.onSettings(); };

    const quitBtn = document.createElement('button');
    quitBtn.textContent = 'Quit to Menu';
    quitBtn.style.cssText = this._buttonStyle('#FF4444', '#B71C1C');
    quitBtn.onclick = () => { if (this._opts.onQuit) this._opts.onQuit(); this.hide(); };

    this._overlay.appendChild(title);
    this._overlay.appendChild(resumeBtn);
    this._overlay.appendChild(settingsBtn);
    this._overlay.appendChild(quitBtn);

    this._container.appendChild(this._overlay);
    document.body.appendChild(this._container);
  }

  /**
   * Returns the CSS styles for a button element
   * @param c1 The first color for the button gradient
   * @param c2 The second color for the button gradient
   * @returns The CSS styles as a string
   */
  private _buttonStyle(c1: string, c2: string): string {
    return `
      background: linear-gradient(180deg, ${c1}, ${c2});
      color: white;
      border: none;
      padding: 10px 12px;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 700;
    `;
  }

  /**
   * Show the pause UI
   */
  public show(): void {
    this._container.style.display = 'flex';
    this._visible = true;
  }

  /**
   * Hide the pause UI
   */
  public hide(): void {
    this._container.style.display = 'none';
    this._visible = false;
  }

  /**
   * Toggle the pause UI visibility
   */
  public toggle(): void {
    if (this._visible) this.hide(); else this.show();
  }
}
