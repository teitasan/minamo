import { Frustum, MathUtils, Matrix4, Vector3, type Camera } from 'three';
import { CONFIG } from '../config';

/** 体長に対する、体のどこも出ない球の半径。脚やひげ、しなった体の分を見込む */
const GIRTH = 1.5;
/** 一番深い淵の底の高さ。影は、ここまで伸びるとみなす */
const LOWEST = -18;

/** いまの画面に、何が映るか */
export interface Sight {
  readonly eye: Vector3;
  /** カメラを動かし終えてから、描く前に一度呼ぶ */
  refresh(): void;
  /** その大きさの生き物を、どれだけの大きさで描くか（0〜1）。画面に映らなければ 0 */
  presence(at: Vector3, scale: number): number;
}

/** sunward は、水の中で日の差す向き。光の来る側を指す */
export function createSight(camera: Camera, sunward: Vector3): Sight {
  const { whole, far } = CONFIG.view.reach.creatures;
  const [frustum, toScreen, foot] = [new Frustum(), new Matrix4(), new Vector3()];
  /** 体か、体から水底へ伸びる影が、画面に入るか。入らなければ、描かなくても見た目は変わらない */
  const onScreen = (at: Vector3, radius: number): boolean => {
    foot.copy(at).addScaledVector(sunward, -Math.max(0, at.y - LOWEST) / sunward.y);
    return frustum.planes.every((plane) => Math.max(plane.distanceToPoint(at), plane.distanceToPoint(foot)) > -radius);
  };
  return {
    eye: camera.position,
    refresh() {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    },
    presence(at, scale) {
      // 遠くのものが急に現れないよう、離れるほど小さくする
      const share = 1 - MathUtils.smoothstep(at.distanceTo(camera.position), whole, far);
      return share > 0 && onScreen(at, scale * GIRTH) ? share : 0;
    },
  };
}
