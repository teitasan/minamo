import * as THREE from 'three';
import { createBassParts } from './creatures/blackbass/model';
import { VIEWS } from './creatures/plans';
import { createStudio } from './creatures/portraits';
import { SPECIES } from './creatures/species';
import { createShoal } from './ecosystem/view';

/**
 * docs/wiki/ の図鑑に載せる写真を、ゲームの形から撮って保存する画面。開発サーバーの /wiki-photos.html だけで使い、公開版には入れない。
 * 種を足したり形を変えたりしたら、この画面を開き直す。受け取る側は vite.config.ts にある。
 */

const main = document.querySelector('main')!;
const renderer = new THREE.WebGLRenderer({ antialias: true });
const light = { time: { value: 0 }, web: { value: new THREE.Texture() }, glow: { value: 1 } };
const { surroundings } = createBassParts(renderer);
const studio = createStudio(renderer);

let saved = 0;
for (const species of SPECIES) {
  const shape = createShoal(renderer, species, surroundings, light).portrait();
  // シェーダーができる前に撮ると、体が抜けた絵になる
  await studio.warm(shape);
  const { color } = studio.shoot(shape, VIEWS[species.id]);
  const image = Object.assign(new Image(), { src: color, alt: species.name });
  await image.decode();
  main.append(image);
  const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight });
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  const photo = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.86));
  const reply = await fetch(`/__wiki-photo/${species.id}`, { method: 'POST', body: photo });
  if (!reply.ok) throw new Error(`${species.name}の写真を保存できない（${reply.status}）`);
  document.title = `${++saved} / ${SPECIES.length} 種を保存`;
}
