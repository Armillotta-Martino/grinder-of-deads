import * as THREE from 'three';
import { Vector3 } from '../../../shared/types/game';
import { Config } from '../config';

export class ShopInstance {
  private _mesh: THREE.Object3D;
  get mesh(): THREE.Object3D {
    return this._mesh;
  }
  set mesh(value: THREE.Object3D) {
    this._mesh = value;
  }

  private _position: Vector3;
  get position(): Vector3 {
    return this._position;
  }
  set position(p: Vector3) {
    this._position = p;
  }

  // Cube dimensions chosen to be clearly visible in the arena
  private _cubeSize = Config.SHOP_CUBE_SIZE;
  private _baseGeo = new THREE.BoxGeometry(this._cubeSize, this._cubeSize, this._cubeSize);
  private _baseMat = Config.SHOP_CUBE_MATERIAL


  constructor(scene: THREE.Scene, position: Vector3 = { x: 0, y: 0, z: 0 }, size: Vector3 | undefined = undefined) {
    this._position = position;

    if (size)
      this._baseGeo = new THREE.BoxGeometry(
        size.x > 0 ? size.x : this._cubeSize,
        size.y > 0 ? size.y : this._cubeSize,
        size.z > 0 ? size.z : this._cubeSize
      );

    // Visual: a yellow cube as the shop with a small 'SHOP' canvas on the front face
    const group = new THREE.Group();
    group.name = 'shop_instance';

    const base = new THREE.Mesh(this._baseGeo, this._baseMat);
    // center cube on top of ground (y = half height)
    base.position.set(0, this._baseGeo.parameters.height / 2, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // small front-facing sign using canvas texture mapped to a plane slightly in front of the cube
    const canvas = document.createElement('canvas');
    canvas.width = Config.SHOP_CANVAS_WIDTH;
    canvas.height = Config.SHOP_CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // background matches cube but darker for contrast
      ctx.fillStyle = '#222';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = '36px sans-serif';
      ctx.fillStyle = '#ffeb99';
      ctx.textAlign = 'center';
      ctx.fillText('SHOP', canvas.width / 2, 78);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
    const spriteGeo = new THREE.PlaneGeometry(this._baseGeo.parameters.width * 0.9, this._baseGeo.parameters.height * 0.45);

    // Helper to create a sign at given position and rotation
    // This creates signs on all four sides of the cube
    const addSign = (pos: { x: number; y: number; z: number }, rotY: number ) => {
      const s = new THREE.Mesh(spriteGeo, spriteMat);
      s.position.set(pos.x, pos.y, pos.z);
      s.rotation.y = rotY;
      group.add(s);
    };

    const halfW = this._baseGeo.parameters.width / 2;
    const halfH = this._baseGeo.parameters.height / 2;
    const halfD = this._baseGeo.parameters.depth / 2;

    // center height for all signs
    const signY = halfH;

    // Front (+Z)
    addSign({ x: 0, y: signY, z: halfD + 0.01 }, 0);
    // Back (-Z) - rotate 180 degrees so text faces outward
    addSign({ x: 0, y: signY, z: -halfD - 0.01 }, Math.PI);
    // Right (+X) - rotate to face +X
    addSign({ x: halfW + 0.01, y: signY, z: 0 }, -Math.PI / 2);
    // Left (-X) - rotate to face -X
    addSign({ x: -halfW - 0.01, y: signY, z: 0 }, Math.PI / 2);

    group.position.set(this._position.x, this._position.y, this._position.z);
    scene.add(group);

    this._mesh = group;
  }

  public getMesh(): THREE.Object3D {
    return this.mesh;
  }

  public setPosition(p: Vector3) {
    this.position = p;
    this.mesh.position.set(p.x, p.y, p.z);
  }
}
