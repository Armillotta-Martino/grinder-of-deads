import * as THREE from 'three';
import { dbg } from '../../shared/debug';
import { GameUI } from './ui/GameUI';
import { Settings } from './Settings';
import { PlayerInstance } from './instances/PlayerInstance';
import { colliderManager } from './engine/collider/ColliderManager';
import { Config } from './config';
import { ShopItem } from '../../shared/types/game';
import { BulletInstance } from './instances/BulletInstance';
import { AudioInstance } from './engine/audio/AudioInstance';

/**
 * PlayerController
 *
 * Handles input, camera control, shooting and syncing the local Player state
 * with visual representations (PlayerInstance / Mesh). Responsibilities:
 * - Translate keyboard/mouse input into player movement (camera-relative)
 * - Orbit camera with right-button drag
 * - Create and update bullets
 * - Expose simple API used by external systems (takeDamage, heal, reload)
 *
 * Note: rendering and collision are handled by other modules; this class
 * focuses on direct player interactions and local view.
 */
export class PlayerController {
  /** The player instance being controlled */
  private _instance: PlayerInstance;

  /** The scene the player is in */
  private _scene: THREE.Scene;
  /** The set of currently pressed keys */
  private _keys: Set<string> = new Set();
  /** The current mouse position in normalized device coordinates (-1 to +1) */
  private _mousePosition: THREE.Vector2 = new THREE.Vector2();
  
  /** The game UI instance */
  private _gameUI: GameUI;

  /** Whether the player is currently dragging the mouse */
  private _isDragging: boolean = false;
  /** Whether the player is currently shooting */
  private _isShooting: boolean = false;

  /** The player's camera */
  get camera(): THREE.PerspectiveCamera {
    return this._instance.camera;
  }

  /** The audio instance for shooting sounds */
  private _audioInstanceShoot : AudioInstance;

  /** The player's camera angle */
  private _cameraAngleX: number = 0;
  private _cameraAngleY: number = 0;
  // Camera elevation limits (radians). Prevent camera from going too far up/down.
  private readonly r_minCameraAngleY: number = Config.PLAYER_DEFAULT_MIN_CAMERA_ANGLE_Y;
  private readonly r_maxCameraAngleY: number = Config.PLAYER_DEFAULT_MAX_CAMERA_ANGLE_Y;

  /**
   * Creates an instance of the PlayerController
   * @param instance The player instance being controlled
   * @param scene The scene the player is in
   * @param gameUI The game UI instance
   */
  constructor(instance: PlayerInstance, scene: THREE.Scene, gameUI: GameUI) {
    this._instance = instance;
    this._scene = scene;
    this._gameUI = gameUI;
    this._setupInput();

    // Init the shoot audio
    const shootSound = this._instance.equippedWeapon.shootSound;
    this._audioInstanceShoot = new AudioInstance(shootSound.url, { owner: this });
  }

  /**
   * Sets up input event listeners for the player
   */
  private _setupInput(): void {
    // Keyboard input
    window.addEventListener('keydown', (e) => {
      this._keys.add(e.key.toLowerCase());

      // Manual reload on 'r'
      if (e.key.toLowerCase() === 'r') {
        dbg('manual reload requested');
        this._startReload();
      }
    });

    window.addEventListener('keyup', (e) => {
      this._keys.delete(e.key.toLowerCase());
    });

    // Mouse input
    // Prevent default context menu so right-click can be used for camera dragging
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (this._isDragging) {
        // Handle camera rotation when isDragging (read live sensitivity)
        this._cameraAngleX -=
          e.movementX * (Settings.cameraSensitivity ?? this._instance.cameraSensitivity);
        this._cameraAngleY -=
          e.movementY * (Settings.cameraSensitivity ?? this._instance.cameraSensitivity);

        // Clamp vertical rotation to a user-friendly range
        this._cameraAngleY = Math.max(
          this.r_minCameraAngleY,
          Math.min(this.r_maxCameraAngleY, this._cameraAngleY)
        );
      }

      this._mousePosition.x = (e.clientX / window.innerWidth) * 2 - 1;
      this._mousePosition.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });

    window.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        // Only start shooting if the game can accept input (window has focus
        // and no input-like element currently has focus). This prevents
        // accidental shooting while typing in UI fields or when the window
        // is unfocused.
        if (this._canShoot()) {
          this._isShooting = true;
          dbg('mousedown left -> shooting start');
        } else {
          dbg('mousedown ignored due to focus/visibility');
        }
      } else if (e.button === 2) {
        this._isDragging = true;
        // visual feedback
        try {
          document.body.style.cursor = 'grabbing';
        } catch (err) {
          console.error('unable to set cursor grabbing', err);
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this._isShooting = false;
        dbg('mouseup left -> shooting stop');

        // on click release, perform a raycast to detect shop sign clicks
        try {
          // mousePosition is already normalized in mousemove handler
          const mouse = new THREE.Vector2(this._mousePosition.x, this._mousePosition.y);
          const raycaster = new THREE.Raycaster();
          raycaster.setFromCamera(mouse, this._instance.camera);
          const intersects = raycaster.intersectObjects(this._scene.children, true);
          for (const inter of intersects) {
            const obj = inter.object as THREE.Object3D & { userData?: { shopItem?: ShopItem } };
            if (obj && obj.userData && obj.userData.shopItem) {
              // Ensure player is in proximity (shop UI already opens only when in range)
              this._gameUI.buyItem(obj.userData.shopItem);
              break;
            }
          }
        } catch (err) {
          console.error('error during shop click raycast', err);
        }
      } else if (e.button === 2) {
        this._isDragging = false;
        try {
          document.body.style.cursor = 'default';
        } catch (err) {
          console.error('unable to reset cursor', err);
        }
      }
    });
  }

  /**
   * Update the player controller
   * @param deltaTime - The time since the last update
   */
  public update(deltaTime: number): void {
    // Update player movement based on input
    this._handleMovement(deltaTime);
    // Update camera orientation and position
    this._updateCamera();

    this._handleShooting();
    // Check if player is near the shop to open/close the shop UI
    this._checkShopProximity();
  }

  /**
   * Checks if the player can shoot
   * @returns True if the player can shoot, false otherwise
   */
  private _canShoot(): boolean {
    try {
      // If the window/document is not focused, don't shoot
      if (typeof document !== 'undefined' && !document.hasFocus()) return false;

      const ae = document.activeElement as HTMLElement | null;
      if (!ae) return true;

      const tag = ae.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return false;
      if (ae.isContentEditable) return false;

      return true;
    } catch (e) {
      // Fail open: if anything goes wrong, allow shooting
      return true;
    }
  }

  /**
   * Checks if the player is in proximity to a shop
   * @returns True if the player is near a shop, false otherwise
   */
  private _checkShopProximity(): void {
    // If player not alive or no mesh, do nothing
    if (!this._instance.isAlive) return;

    // find any collider that belongs to the shop (we named its group 'shop_instance')
    const all = colliderManager.getAll();
    const playerMesh = this._instance.getMesh ? this._instance.getMesh() : this._instance.mesh;
    const playerCollider = colliderManager.getByMesh(playerMesh);
    if (!playerCollider) return;

    const shopCollider = all.find(
      (c) =>
        c.mesh &&
        (c.mesh.name === 'shop_instance' || c.mesh.parent?.name === 'shop_instance') &&
        c.isTrigger
    );

    if (shopCollider && shopCollider.intersects(playerCollider)) {
      // open shop UI
      this._gameUI.openShop();
    } else {
      // close if open
      this._gameUI.closeShop();
    }
  }

  /**
   * Handles player movement input
   * @param deltaTime The time since the last update
   * @returns 
   */
  private _handleMovement(deltaTime: number): void {
    if (!this._instance.isAlive) return;

    // Read live movement speed so Settings changes apply immediately
    const moveSpeed = Settings.playerWalkSpeed ?? Config.PLAYER_WALK_SPEED;
    const velocity = new THREE.Vector3(0, 0, 0);

    // WASD movement
    if (this._keys.has('w')) velocity.z += 1;
    if (this._keys.has('s')) velocity.z -= 1;
    if (this._keys.has('a')) velocity.x -= 1;
    if (this._keys.has('d')) velocity.x += 1;

    // Normalize diagonal movement
    if (velocity.lengthSq() > 0) {
      velocity.normalize().multiplyScalar(moveSpeed * deltaTime);

      // ---- CAMERA-BASED MOVEMENT ----
      // Get the camera's forward and right vectors
      const cameraDirection = new THREE.Vector3();
      this._instance.camera.getWorldDirection(cameraDirection);
      cameraDirection.y = 0; // Ignore vertical tilt
      cameraDirection.normalize();

      const cameraRight = new THREE.Vector3();
      cameraRight.crossVectors(cameraDirection, new THREE.Vector3(0, 1, 0)).normalize();

      // Combine WASD with camera orientation
      const moveDir = new THREE.Vector3();
      moveDir.addScaledVector(cameraDirection, velocity.z);
      moveDir.addScaledVector(cameraRight, velocity.x);
      // Use raw direction for rotation (don't multiply by delta here)
      const moveDirFlat = moveDir.clone();
      moveDir.normalize().multiplyScalar(moveSpeed * deltaTime);

      // Update player position
      this._instance.position.x += moveDir.x;
      this._instance.position.z += moveDir.z;
      dbg('move', { x: this._instance.position.x, z: this._instance.position.z });

      // Keep player within arena bounds: GameEngine places arena centered at origin with width = ARENA_SIZE
      // so the usable range along each axis is +/- ARENA_SIZE/2. Subtract a padding equal to the player's half-width
      // so the mesh doesn't overlap the walls.
      const arenaHalf = Config.ARENA_SIZE / 2;
      // Half of player mesh width. Use a Box3 around the mesh so we account for
      // geometry, scale and any transforms. This is general and works for
      // BufferGeometry / BoxGeometry / grouped meshes.
      const tempBox = new THREE.Box3().setFromObject(this._instance.mesh);
      const playerHalfWidth = tempBox.getSize(new THREE.Vector3()).x / 2;
      const minPos = -arenaHalf + playerHalfWidth;
      const maxPos = arenaHalf - playerHalfWidth;
      const clamped = this._instance.position;
      clamped.x = Math.max(minPos, Math.min(maxPos, clamped.x));
      clamped.z = Math.max(minPos, Math.min(maxPos, clamped.z));
      this._instance.position = clamped;

      // Rotate player to face movement direction
      if (moveDirFlat.lengthSq() > 0.0001) {
        // atan2 expects (x,z) order to compute rotation around Y
        const targetYaw = Math.atan2(moveDirFlat.x, moveDirFlat.z);
        // Update underlying Player rotation
        this._instance.rotation.y = targetYaw;
      }
    }
  }

  /**
   * Handles player shooting
   * @returns 
   */
  private _handleShooting(): void {
    if (!this._instance.isAlive || !this._isShooting) return;
    if (!this._canShoot()) return;

    // If weapon can fire, delegate to shoot() which will call EquippedWeapon.fire()
    if (this._instance.equippedWeapon.canFire()) {
      const result = this._instance.equippedWeapon.fire();
      if (result.success) {
        // spawn bullet with returned damage
        this._shoot();
        dbg('shot fired', { ammo: this._instance.equippedWeapon.ammo });
      }
    } else {
      // No ammo or can't fire: start reload if not already reloading
      if (
        this._instance.equippedWeapon.ammo <= 0 &&
        !this._instance.equippedWeapon.isReloading &&
        this._instance.equippedWeapon.carriedAmmo > 0
      ) {
        dbg('no ammo or weapon cooling -> start reload');
        this._startReload();
      }
    }
  }

  /**
   * Starts reloading the weapon
   * @returns 
   */
  private _startReload(): void {
    if (this._instance.equippedWeapon.isReloading) return;

    this._gameUI.showLoadingPanel();

    // Ask weapon instance to start reload (it will manage reloadRemaining)
    this._instance.equippedWeapon.startReload();

    setTimeout(() => {
      this._instance.equippedWeapon.reloadImmediate();
      this._gameUI.hideLoadingPanel();
    }, this._instance.equippedWeapon.reloadTime * 1000);
  }

  /**
   * Handles player shooting
   */
  private _shoot(): void {
    // Create a BulletInstance class aimed at the mouse cursor.
    // Build a ray from the camera through the normalized mouse coordinates to determine the aiming target,
    // but originate the shot from the player's mesh position so the shot direction is correct relative to the player.
    const mouse = new THREE.Vector2(this._mousePosition.x, this._mousePosition.y);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, this._instance.camera);

    // Choose a target point along the camera ray. Prefer the first world hit, otherwise pick a distant point.
    const intersects = raycaster.intersectObjects(this._scene.children, true);
    let targetPoint: THREE.Vector3;
    if (intersects && intersects.length > 0) {
      targetPoint = intersects[0]!.point.clone();
    } else {
      // no hit: use a far-away point along the camera ray
      targetPoint = raycaster.ray.origin
        .clone()
        .add(raycaster.ray.direction.clone().multiplyScalar(1000));
    }

    // Player world position (use mesh world position so it matches collider/visuals)
    const playerWorldPos = new THREE.Vector3();
    this._instance.getMesh().getWorldPosition(playerWorldPos);

    // Direction from player to target
    const dir = targetPoint.clone().sub(playerWorldPos).normalize();

    // Flatten direction to horizontal (XZ) so bullet height remains constant
    const horizontalDir = new THREE.Vector3(dir.x, 0, dir.z).normalize();

    // Spawn the bullet at the player's head/eye level slightly in front of the player to avoid self-collision
    const spawnOffset = 0.6; // meters forward from player position
    const startPos = {
      x: playerWorldPos.x + horizontalDir.x * spawnOffset,
      // Shoot from about 10% of player height (to avoid to shoot from the feet but still low enough to hit the enemy)
      y: playerWorldPos.y + this._instance.size.y * 0.1,
      z: playerWorldPos.z + horizontalDir.z * spawnOffset,
    };

    const bullet = new BulletInstance(
      this._scene,
      startPos,
      // TODO Add the weapon bullet size on the WeaponDefinition
      0.1,
      this._instance.equippedWeapon,
      horizontalDir,
      this._instance
    );
    // Orient the bullet so its local -Z axis points along the horizontal shot direction.
    try {
      const forward = new THREE.Vector3(0, 0, -1);
      // setFromUnitVectors rotates forward -> horizontalDir
      bullet.mesh.quaternion.setFromUnitVectors(forward, horizontalDir);
    } catch (e) {
      // ignore orientation errors
    }
    dbg('bullet created');

    // Play shoot sound
    this._audioInstanceShoot.play().catch((err) => {
      // non-fatal: log audio playback failures
      console.warn('audio play failed', err);
    });

    // Add to scene
    this._scene.add(bullet.mesh);
    dbg('bullet added to scene');
  }

  /**
   * Updates the player camera position and orientation
   */
  private _updateCamera(): void {
    // Camera spherical coordinates: cameraAngleX = azimuth (around Y), cameraAngleY = elevation
    const distance = Config.PLAYER_CAMERA_DISTANCE;
    const verticalOffset = Config.PLAYER_CAMERA_HEIGHT;

    // Ensure cameraAngleY stays within allowed bounds even if modified elsewhere
    this._cameraAngleY = Math.max(
      this.r_minCameraAngleY,
      Math.min(this.r_maxCameraAngleY, this._cameraAngleY)
    );

    // Convert spherical (azimuth, elevation) to Cartesian
    const x = Math.sin(this._cameraAngleX) * Math.cos(this._cameraAngleY) * distance;
    const y = Math.sin(this._cameraAngleY) * distance + verticalOffset;
    const z = Math.cos(this._cameraAngleX) * Math.cos(this._cameraAngleY) * distance;

    const targetPosition = new THREE.Vector3(
      this._instance.position.x + x,
      this._instance.position.y + y,
      this._instance.position.z + z
    );

    this._instance.camera.position.lerp(targetPosition, 0.15);

    // Make camera look at player's head/eye position
    const lookAtY = this._instance.position.y + verticalOffset;
    this._instance.camera.lookAt(this._instance.position.x, lookAtY, this._instance.position.z);
    // Update the player rotation
    //this.player.rotation = new THREE.Vector3(0, this.camera.rotation.y, 0);
    /*dbg('camera', {
      x: this._instance.camera.position.x,
      y: this._instance.camera.position.y,
      z: this._instance.camera.position.z,
    });*/
  }

  /**
   * Handles player taking damage
   * @param damage The amount of damage to apply
   * @returns 
   */
  public takeDamage(damage: number): void {
    if (!this._instance.isAlive) return;

    this._instance.health -= damage;
    dbg('player damage', { damage, health: this._instance.health });
    if (this._instance.health <= 0) {
      this._instance.health = 0;
      this._instance.isAlive = false;
      this._onPlayerDeath();
    }
  }

  /**
   * Handles player death
   */
  private _onPlayerDeath(): void {
    // Change player color to indicate death
    const mesh = this._instance.mesh as THREE.Mesh;
    const material = mesh.material as THREE.MeshStandardMaterial;
    material.color.setHex(Config.PLAYER_DEATH_COLOR);
    material.emissive.setHex(Config.PLAYER_DEATH_EMISSION_COLOR);
  }
}
