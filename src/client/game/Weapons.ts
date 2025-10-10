import { WeaponDefinition } from '../../shared/types/game';
import { Config } from './config';
import { WeaponInstance } from './instances/WeaponInstance';

/**
 * WeaponsManager
 * Manages weapon templates and the currently equipped weapon
 * 
 * Note: This class does not handle weapon firing, reloading, or ammo management
 */

export class WeaponsManager {
  private _templates = Config.TEMPLATE_MAP;
  private _equipped: WeaponInstance = new WeaponInstance(Config.PISTOL_TEMPLATE);

  // Returns the currently equipped weapon instance
  public get currentWeapon(): WeaponInstance {
    return this._equipped;
  }
  public set currentWeapon(weapon : WeaponInstance) {
    this._equipped = weapon;
  }

  // Equip by weapon id (if available/unlocked)
  public equip(weapon: WeaponDefinition): boolean {
    const t = this._templates[weapon.id];
    if (!t) return false;
    if (!t.unlocked) return false;
    this._equipped = new WeaponInstance(t);
    return true;
  }

  // List available weapon templates (read-only)
  public listTemplates(): WeaponDefinition[] {
    return Object.values(this._templates).filter(w => w.available).map(w => ({ ...w }));
  }
}
