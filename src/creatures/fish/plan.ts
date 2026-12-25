import * as THREE from 'three';
import type { Dresser, Level, Part } from '../shoal';
import { anatomy, RELIEF_MAIN, type ScaleSize } from './anatomy';
import { createBody, createFins, createPattern, type Detail, type Shape } from './form';
import { thinFilm, type WaterLight } from './light';
import { createFinMaterial, createSkinMaterial, type Build, type Finish, type FishSkin } from './material';
import { paintLayers } from './paint';

/** 魚種の見た目。種ごとに、これを一つ作る */
export interface FishPlan {
  /** シェーダーを使い回すための、種ごとに違う名前 */
  readonly key: string;
  readonly shape: Shape;
  /** 面の細かさ。群れる魚は SHOALING、単独の魚は LONE */
  readonly details: Readonly<Record<Level, Detail>>;
  readonly build: Build;
  readonly finish: Finish;
  readonly scales: ScaleSize;
  /** 肌の絵の GLSL。shared は float relief(vec4 q) と vec2 finish(vec4 q) を含む。plain と dress は vec3 を返す式。装いのない魚は dress を省く */
  readonly coat: { readonly shared: string; readonly plain: string; readonly dress?: string };
  readonly look: Dresser;
}

/** 映る大きさごとの細かさ。模様は絵なので、粗くしても残る */
export const SHOALING: Readonly<Record<Level, Detail>> = {
  near: { rings: 56, around: 16, eyes: [18, 8], mouth: [4, 8], fins: { between: 2, rows: 6, sheet: true } },
  mid: { rings: 20, around: 8, eyes: [6, 3], mouth: [1, 4], fins: { between: 1, rows: 2, sheet: true } },
  far: { rings: 10, around: 4, eyes: null, mouth: null, fins: { between: 0.34, rows: 1, sheet: true } },
};
/** 単独の魚は数が少なく、大きく映るので細かくする */
export const LONE: Readonly<Record<Level, Detail>> = {
  near: { rings: 90, around: 24, eyes: [22, 10], mouth: [6, 10], fins: { between: 3, rows: 8, sheet: false } },
  mid: { rings: 30, around: 10, eyes: [8, 4], mouth: [2, 6], fins: { between: 1, rows: 3, sheet: true } },
  far: { rings: 12, around: 5, eyes: null, mouth: null, fins: { between: 0.25, rows: 1, sheet: true } },
};

function paintCoat(renderer: THREE.WebGLRenderer, { shape, scales, coat }: FishPlan): FishSkin {
  const shared = `${anatomy(shape, scales)}\n${coat.shared}`;
  const color = (body: string) => ({ shader: `${shared}\nvoid main() { gl_FragColor = vec4(${body}, 1.0); }`, colorSpace: THREE.SRGBColorSpace });
  return paintLayers(renderer, createPattern(shape), [1024, 512], {
    plain: color(coat.plain),
    dress: color(coat.dress ?? coat.plain),
    relief: { shader: `${shared}\n${RELIEF_MAIN}`, colorSpace: THREE.NoColorSpace },
  });
}

export function fishParts(renderer: THREE.WebGLRenderer, plan: FishPlan, surroundings: THREE.Texture, light: WaterLight): readonly Part[] {
  const { key, shape, details, finish, build } = plan;
  const skin = paintCoat(renderer, plan);
  const film = createFinMaterial(key, skin, finish, build, shape, surroundings, light);
  thinFilm(film, false);
  return [
    { material: createSkinMaterial(key, skin, finish, build, shape, surroundings, light), geometry: (level) => createBody(shape, details[level]) },
    { material: film, geometry: (level) => createFins(shape, details[level]) },
  ];
}
