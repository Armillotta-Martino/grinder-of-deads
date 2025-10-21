import { WeaponDefinition } from '../../../../shared/types/game';
import { Config } from '../../config';
import { WeaponInstance } from '../../instances/WeaponInstance';

/**
 * WeaponsManager
 * Manages weapon templates and the currently equipped weapon
 * 
 * Note: This class does not handle weapon firing, reloading, or ammo management
 */

export class WeaponsManager {
  /**
   * Map of weapon templates 
   * Those are defined in the Config file and imported here
  */
  private _templates = Config.TEMPLATE_MAP;

  /** Currently equipped weapon instance */
  private _equipped: WeaponInstance = new WeaponInstance(Config.PISTOL_TEMPLATE);
  /** Get the currently equipped weapon instance */
  public get currentWeapon(): WeaponInstance {
    return this._equipped;
  }
  /** Set the currently equipped weapon instance */
  public set currentWeapon(weapon: WeaponInstance) {
    this._equipped = weapon;
  }

  /**
   * Equip a weapon by its definition
   * @param weapon The weapon definition to equip
   * @returns True if the weapon was successfully equipped, false otherwise
   */
  public equip(weapon: WeaponDefinition): boolean {
    const t = this._templates[weapon.id];
    if (!t) return false;
    if (!t.unlocked) return false;
    this._equipped = new WeaponInstance(t);
    return true;
  }
}
