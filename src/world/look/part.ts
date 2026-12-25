import * as THREE from 'three';

/** 水草を押しのけるもの。位置と効く半径（w）、進む速さ、体の向き */
export interface Mover {
  readonly at: { value: THREE.Vector4 };
  readonly pace: { value: THREE.Vector3 };
  /** 水平の向き。長さは 1。水草を左右に分ける基準なので、前後が逆でも同じ意味になる */
  readonly heading: { value: THREE.Vector2 };
}

/** これより遅いときは、向きを変えない */
const STILL = 0.4;

export function createMover(): Mover & { brush(at: THREE.Vector3, reach: number, velocity: THREE.Vector3): void } {
  const mover: Mover = { at: { value: new THREE.Vector4(0, -100, 0, 1) }, pace: { value: new THREE.Vector3() }, heading: { value: new THREE.Vector2(0, 1) } };
  const next = new THREE.Vector2();
  return {
    ...mover,
    brush(at, reach, velocity) {
      // 急に向きを変えても葉が跳ねないよう、押す力はゆっくり追いつかせる
      mover.at.value.set(at.x, at.y, at.z, reach);
      mover.pace.value.lerp(velocity, 0.12).clampLength(0, 9);
      next.set(velocity.x, velocity.z);
      if (next.length() < STILL) return;
      next.normalize();
      const heading = mover.heading.value;
      // 後ろへ下がっても、分けた左右を入れ替えない
      if (next.dot(heading) < 0) next.negate();
      heading.lerp(next, 0.12).normalize();
    },
  };
}

/**
 * 水草を押しのける量。at は葉の表面の点ではなく、その葉や茎が立っている所を渡す。
 * 表面の点ごとに押すと、葉が左右に引き伸ばされ、虫眼鏡をのぞいたように歪む。
 */
export const PART_HEAD = /* glsl */ `
  uniform vec4 uMover;
  uniform vec3 uPace;
  uniform vec2 uHeading;
  vec2 parting(vec3 at, float seed) {
    vec2 off = at.xz - uMover.xz;
    float reach = uMover.w, over = at.y - uMover.y;
    float near = 1.0 - smoothstep(0.0, reach, length(off));
    // 魚より下は根元へ向けて戻し、上は寄せたままにする。「く」の字に折れ戻らない
    float hold = over < 0.0 ? 1.0 - smoothstep(0.0, reach * 1.4, -over) : 1.0 - 0.6 * smoothstep(0.0, reach * 3.0, over);
    // 進む向きの左右へ分ける。真正面の株も、株ごとに決まった側へよける。
    // 向きはなめらかに変わるので、通り抜ける途中で反対側へ跳ねない
    vec2 side = vec2(uHeading.y, -uHeading.x);
    vec2 way = uHeading * dot(off, uHeading) * 0.35 + side * (dot(off, side) + (seed - 0.5) * reach * 0.5);
    way /= sqrt(dot(way, way) + reach * reach * 0.04);
    return (way * reach * 0.55 + uPace.xz * 0.16) * near * hold;
  }
`;
