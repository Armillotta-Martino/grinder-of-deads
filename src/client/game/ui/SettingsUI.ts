import { Settings } from '../Settings';

/**
 * Callback type for settings changes
 */
export type SettingsCallback = (newSettings: { cameraSensitivity: number; playerWalkSpeed: number }) => void;

/**
 * UI for adjusting game settings
 */
export class SettingsUI {
  /* UI Elements */
  private _container: HTMLElement;
  private _overlay: HTMLElement;
  private _visible: boolean = false;
  private _onChange: SettingsCallback[] = [];
  private _onClose: (() => void) | undefined;

  /**
   * Creates an instance of the SettingsUI
   * @param onChange Callback for settings changes
   */
  constructor(onChange?: SettingsCallback | undefined) {
    if (onChange) this._onChange.push(onChange);

    this._container = document.createElement('div');
    this._container.id = 'settings-ui';
    this._container.style.cssText = `
      position: fixed;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 3100;
      pointer-events: none;
      font-family: 'Arial', sans-serif;
    `;

    this._overlay = document.createElement('div');
    this._overlay.style.cssText = `
      width: 520px;
      padding: 24px;
      background: rgba(8,8,8,0.92);
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      align-items: stretch;
      pointer-events: auto;
    `;

    const title = document.createElement('div');
    title.textContent = 'Settings';
    title.style.cssText = `
      font-size: 22px;
      font-weight: 800;
      color: #fff;
    `;

    // Camera sensitivity control
    const camLabel = document.createElement('label');
    camLabel.textContent = 'Camera sensitivity';
    camLabel.style.cssText = `font-size:14px;color:#ddd;`;

    const camInput = document.createElement('input');
    camInput.type = 'range';
    camInput.min = '0.0005';
    camInput.max = '0.01';
    camInput.step = '0.0005';
    camInput.value = String(Settings.cameraSensitivity);

    const camVal = document.createElement('div');
    camVal.textContent = Settings.cameraSensitivity.toFixed(4);
    camVal.style.cssText = `color:#fff;font-weight:700;`;

    camInput.oninput = () => {
      const v = parseFloat(camInput.value);
      camVal.textContent = v.toFixed(4);
    };

    camInput.onchange = () => {
      const v = parseFloat(camInput.value);
      Settings.cameraSensitivity = v;
      this._notify();
    };

    // Player walk speed control
    const speedLabel = document.createElement('label');
    speedLabel.textContent = 'Player walk speed (units/s)';
    speedLabel.style.cssText = `font-size:14px;color:#ddd;`;

    const speedInput = document.createElement('input');
    speedInput.type = 'range';
    speedInput.min = '1';
    speedInput.max = '20';
    speedInput.step = '0.5';
    speedInput.value = String(Settings.playerWalkSpeed);

    const speedVal = document.createElement('div');
    speedVal.textContent = String(Settings.playerWalkSpeed);
    speedVal.style.cssText = `color:#fff;font-weight:700;`;

    speedInput.oninput = () => {
      speedVal.textContent = speedInput.value;
    };

    speedInput.onchange = () => {
      const v = parseFloat(speedInput.value);
      Settings.playerWalkSpeed = v;
      this._notify();
    };

    const closeBtn = document.createElement('button');
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText = `
      background: linear-gradient(180deg, #2196F3, #1565C0);
      color: white;
      border: none;
      padding: 8px 12px;
      border-radius: 8px;
      cursor: pointer;
      align-self: flex-end;
    `;
    closeBtn.onclick = () => this.hide();

    // Layout
    this._overlay.appendChild(title);

    const camRow = document.createElement('div');
    camRow.style.cssText = 'display:flex;gap:12px;align-items:center;';
    camRow.appendChild(camLabel);
    camRow.appendChild(camInput);
    camRow.appendChild(camVal);
    this._overlay.appendChild(camRow);

    const speedRow = document.createElement('div');
    speedRow.style.cssText = 'display:flex;gap:12px;align-items:center;';
    speedRow.appendChild(speedLabel);
    speedRow.appendChild(speedInput);
    speedRow.appendChild(speedVal);
    this._overlay.appendChild(speedRow);

    this._overlay.appendChild(closeBtn);

    this._container.appendChild(this._overlay);
    document.body.appendChild(this._container);
  }

  /**
   * Notify all registered listeners of settings changes
   */
  private _notify() {
    for (const cb of this._onChange) {
      try {
        cb({
          cameraSensitivity: Settings.cameraSensitivity,
          playerWalkSpeed: Settings.playerWalkSpeed,
        });
      } catch (e) {
        // ignore listener errors
      }
    }
    // update exposed window copy
    try { window.gameSettings = Settings.export(); } catch (e) { /* ignore */ }
  }

  /**
   * Show the settings UI
   */
  public show(): void {
    this._container.style.display = 'flex';
    this._visible = true;
  }

  /**
   * Hide the settings UI
   */
  public hide(): void {
    this._container.style.display = 'none';
    this._visible = false;
    if (this._onClose) this._onClose();
  }

  /**
   * Toggle the visibility of the settings UI
   */
  public toggle(): void {
    if (this._visible) this.hide(); else this.show();
  }

  /**
   * Sets the callback to be called when the settings UI is closed
   * @param cb The callback to be called on close
   */
  public setOnClose(cb: () => void): void {
    this._onClose = cb;
  }
}
