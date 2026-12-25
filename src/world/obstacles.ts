import type { Vector3 } from 'three';
import type { Layout, Log, Rock } from './layout';
import { floorHeight } from './terrain';

/**
 * 水底・岩・流木までの距離を返す。中にいるときは負の値になる。
 * 面から大きく離れた場所では、実際より短めの値を返すことがある。
 * 衝突、カメラの遮り、視線の判定に共通で使う。
 */
export interface Obstacles {
  distance(x: number, y: number, z: number): number;
  /** 水底を除いた、岩と流木までの距離 */
  solidDistance(x: number, y: number, z: number): number;
  /** 最も近い面から離れる向きを out に入れる */
  normal(p: Vector3, out: Vector3): Vector3;
  /** from から to へ半径 radius の球を動かし、岩と流木に当たらず進める割合（0〜1）を返す */
  sweep(from: Vector3, to: Vector3, radius: number): number;
}

/** 岸の傾きを見込んで、これだけ割れば実際の距離を超えない */
const STEEPEST = 3.2;

function floorDistance(x: number, y: number, z: number): number {
  const e = 0.2;
  const h = floorHeight(x, z);
  if (y - h > 12) return (y - h) / STEEPEST;
  const dx = (floorHeight(x + e, z) - h) / e;
  const dz = (floorHeight(x, z + e) - h) / e;
  return (y - h) / Math.sqrt(1 + dx * dx + dz * dz);
}

interface Solid {
  distance(x: number, y: number, z: number): number;
  /** 全体を囲む球。遠いものの計算を省くために使う */
  readonly center: readonly [number, number, number];
  readonly reach: number;
}

function rockSolid(rock: Rock): Solid {
  const [cx, cy, cz] = rock.center;
  const [rx, ry, rz] = rock.radii;
  const cos = Math.cos(rock.yaw);
  const sin = Math.sin(rock.yaw);
  const distance = (x: number, y: number, z: number) => {
    const dx = x - cx;
    const dz = z - cz;
    const px = (cos * dx - sin * dz) / rx;
    const py = (y - cy) / ry;
    const pz = (sin * dx + cos * dz) / rz;
    // 楕円体までの距離の近似
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    const k1 = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2);
    return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  };
  return { distance, center: rock.center, reach: Math.max(rx, ry, rz) };
}

function logSolid(log: Log): Solid {
  const [ax, ay, az] = log.from;
  const bx = log.to[0] - ax;
  const by = log.to[1] - ay;
  const bz = log.to[2] - az;
  const lengthSq = bx * bx + by * by + bz * bz;
  const distance = (x: number, y: number, z: number) => {
    const px = x - ax;
    const py = y - ay;
    const pz = z - az;
    const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / lengthSq));
    return Math.sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - log.radius;
  };
  return {
    distance,
    center: [ax + bx / 2, ay + by / 2, az + bz / 2],
    reach: Math.sqrt(lengthSq) / 2 + log.radius,
  };
}

/** 岩や流木を振り分けておく区画の大きさと、これより遠いものは調べず、この距離とみなす長さ */
const PLOT = 4;
const HORIZON = 8;

export function createObstacles(layout: Pick<Layout, 'rocks' | 'logs'> & Partial<Layout>): Obstacles {
  const solids = [...layout.rocks.map(rockSolid), ...layout.logs.map(logSolid)];
  // 毎秒何万回も調べるので、囲む球を平らな配列に並べ（x, y, z, 半径）、区画ごとに、近くにあるものの番号を持っておく
  const bounds = new Float64Array(solids.flatMap((s) => [...s.center, s.reach]));
  const plots = new Map<number, number[]>();
  const plotAt = (x: number, z: number) => Math.floor(x / PLOT) * 4096 + Math.floor(z / PLOT);
  solids.forEach(({ center: [cx, , cz], reach }, i) => {
    const far = reach + HORIZON;
    for (let px = Math.floor((cx - far) / PLOT); px <= Math.floor((cx + far) / PLOT); px++) {
      for (let pz = Math.floor((cz - far) / PLOT); pz <= Math.floor((cz + far) / PLOT); pz++) {
        const key = px * 4096 + pz;
        const plot = plots.get(key);
        if (plot) plot.push(i);
        else plots.set(key, [i]);
      }
    }
  });

  /** within より近いものがあればその距離を、なければ within を返す。HORIZON より遠いものは見ない */
  const nearest = (x: number, y: number, z: number, within: number) => {
    let d = Math.min(within, HORIZON);
    const plot = plots.get(plotAt(x, z));
    if (!plot) return d;
    for (let n = 0; n < plot.length; n++) {
      const i = plot[n]!;
      const b = i * 4;
      const dx = x - bounds[b]!;
      const dy = y - bounds[b + 1]!;
      const dz = z - bounds[b + 2]!;
      const far = d + bounds[b + 3]!;
      if (far > 0 && dx * dx + dy * dy + dz * dz > far * far) continue;
      d = Math.min(d, solids[i]!.distance(x, y, z));
    }
    return d;
  };
  const solidDistance = (x: number, y: number, z: number) => nearest(x, y, z, Infinity);
  const distance = (x: number, y: number, z: number) => nearest(x, y, z, floorDistance(x, y, z));

  return {
    distance,
    solidDistance,
    normal(p, out) {
      const e = 0.05;
      const { x, y, z } = p;
      return out
        .set(
          distance(x + e, y, z) - distance(x - e, y, z),
          distance(x, y + e, z) - distance(x, y - e, z),
          distance(x, y, z + e) - distance(x, y, z - e),
        )
        .normalize();
    },
    sweep(from, to, radius) {
      const length = from.distanceTo(to);
      if (length < 1e-6) return 1;
      const dx = (to.x - from.x) / length;
      const dy = (to.y - from.y) / length;
      const dz = (to.z - from.z) / length;
      // 出発点が面のすぐそばでも動けるよう、最初は細く見る
      const gapAt = (t: number) =>
        solidDistance(from.x + dx * t, from.y + dy * t, from.z + dz * t) - Math.min(radius, 0.14 + t * 0.25);
      let safe = 0;
      let gap = gapAt(0);
      while (safe < length) {
        const t = Math.min(length, safe + Math.max(0.03, gap * 0.8));
        gap = gapAt(t);
        if (gap >= 0) {
          if (t === length) return 1;
          safe = t;
          continue;
        }
        // 距離は近似なので行き過ぎることがある。ぶつかる手前まで戻す
        let blocked = t;
        for (let i = 0; i < 6; i++) {
          const middle = (safe + blocked) / 2;
          if (gapAt(middle) >= 0) safe = middle;
          else blocked = middle;
        }
        return safe / length;
      }
      return 1;
    },
  };
}
