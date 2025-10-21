/**
 * Utility UI functions
 */
export class UtilsUI {
    /**
   * Shows a toast notification
   * @param text The text to display
   * @param duration The duration to display the toast for (in ms)
   */
  public static showToast(text: string, duration: number = 2000): void {
    const t = document.createElement('div');
    t.textContent = text;
    t.style.cssText = `
      position: fixed;
      left: 50%;
      bottom: 20px;
      transform: translateX(-50%);
      background: rgba(0,0,0,0.8);
      color: #fff;
      padding: 8px 12px;
      border-radius: 6px;
      z-index: 2000;
      pointer-events: none;
    `;
    document.body.appendChild(t);
    setTimeout(() => {
      if (t.parentElement) t.parentElement.removeChild(t);
    }, duration);
  }
}
