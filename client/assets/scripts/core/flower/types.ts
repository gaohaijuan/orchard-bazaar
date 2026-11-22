// 花串串的题面和局面的数据结构（docs/01 第 1–2 节）。纯数据，规则在 rules.ts，求解在 solver.ts，出题在 level.ts。

export type LevelKind = 'normal' | 'hard' | 'boss';

/** 白盆（暂存绳）的盆色 */
export const PARK = -1;
/** 没有藤蔓锁 */
export const NO_LOCK = -1;

/** 题面里的一根绳（开局的绳、换绳时换上的绳） */
export interface RopeDef {
  /** 容量：最多挂几朵 */
  cap: number;
  /** 盆色（颜色号）；PARK = 白色暂存绳 */
  pot: number;
  /** 从上到下的花（颜色号），最后一朵是绳尾 */
  f: number[];
  /** 哪几朵是问号花（f 的下标） */
  hid?: number[];
  /** 藤蔓锁：收 1 盆这种颜色才解开；不给 = 没锁 */
  lock?: number;
}

/** 一步：从 from 绳第 first 朵（从上往下数，0 起）拿到绳尾，放到 to 绳 */
export type Move = [from: number, first: number, to: number];

/** 一关的题面（config/levels/level_XXXX.json） */
export interface FlowerLevel {
  id: number;
  kind: LevelKind;
  /** 这一关一共用到几种颜色（界面取前几种花形） */
  colors: number;
  /** 过关要收几盆 */
  target: number;
  ropes: RopeDef[];
  /** 第 n 次收盆后，收走的那个绳位换成什么；null = 退场；超出长度也是退场 */
  waves: (RopeDef | null)[];
  /** 参考解：照这个顺序走一定能过（校验、演示、代打用） */
  ref: Move[];
}

/** 局面里的一根绳 */
export interface Rope {
  cap: number;
  pot: number;
  f: number[];
  /** 和 f 一一对应：这一朵还盖着吗 */
  hid: boolean[];
  /** 藤蔓锁的颜色；NO_LOCK = 没锁 */
  lock: number;
}

export function ropeFromDef(d: RopeDef): Rope {
  const hid = d.f.map(() => false);
  for (const i of d.hid ?? []) if (i >= 0 && i < hid.length) hid[i] = true;
  return { cap: d.cap, pot: d.pot, f: d.f.slice(), hid, lock: d.lock ?? NO_LOCK };
}

export function cloneRope(r: Rope): Rope {
  return { cap: r.cap, pot: r.pot, f: r.f.slice(), hid: r.hid.slice(), lock: r.lock };
}

export function emptyPark(cap: number): Rope {
  return { cap, pot: PARK, f: [], hid: [], lock: NO_LOCK };
}
