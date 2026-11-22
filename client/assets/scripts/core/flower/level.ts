// 出题（docs/01 第 2 节）：按 config/levels.json 的参数离线生成题面，求解器找到参考解才收下。
// 工具 tools/level/gen.ts 调它写出 config/levels/level_XXXX.json，游戏只读文件，不在玩家手机上出题。
// 做法：定好每一盆的颜色（每盆正好「容量」朵同色花）→ 花打乱分到开局的绳和各次换绳 → 加问号花、藤蔓锁 → 求解。
import type { LevelsConfig, LevelParams } from '../config';
import { Rng } from '../rng/rng';
import { clampi, lerpf, roundi } from '../util';
import { GameState, hasMove } from './rules';
import { solve } from './solver';
import { FlowerLevel, LevelKind, Move, PARK, RopeDef } from './types';

/** 第 id 关是哪一种 */
export function kindOf(cfg: LevelsConfig, id: number): LevelKind {
  if (cfg.bossEvery > 0 && id % cfg.bossEvery === 0) return 'boss';
  if (cfg.hardEvery > 0 && id % cfg.hardEvery === 0) return 'hard';
  return 'normal';
}

/** 第 id 关的参数：前面的关逐关写死（fixed），后面按段插值，再按关卡类型、难关后放松调整 */
export function paramsFor(cfg: LevelsConfig, id: number): LevelParams {
  const fixed = cfg.fixed.find((p) => p.id === id);
  if (fixed) return { ...fixed };
  const segs = cfg.segments;
  let i = 0;
  while (i + 1 < segs.length && id >= segs[i + 1].from) i++;
  const s = segs[i];
  const to = i + 1 < segs.length ? segs[i + 1].from - 1 : cfg.total;
  const t = to > s.from ? clampi((id - s.from) / (to - s.from), 0, 1) : 0;
  const L = (r: [number, number]): number => roundi(lerpf(r[0], r[1], t));
  const p: LevelParams = {
    id,
    ropes: L(s.ropes),
    cap: L(s.cap),
    colors: L(s.colors),
    target: L(s.target),
    free: L(s.free),
    hidden: L(s.hidden),
    locks: L(s.locks),
    emptyPark: s.emptyPark,
  };
  const kind = kindOf(cfg, id);
  const mod = kind === 'boss' ? cfg.boss : kind === 'hard' ? cfg.hard : null;
  if (mod) {
    p.free += mod.free;
    p.colors += mod.colors;
    p.target += mod.target;
    p.emptyPark = false;
  } else if (id > 1 && kindOf(cfg, id - 1) !== 'normal') {
    p.free += cfg.release.free;
  }
  return p;
}

/** 按参数摆一次题（不保证有解）；摆不出来返回 null */
export function layout(p: LevelParams, rng: Rng): Omit<FlowerLevel, 'ref' | 'kind'> | null {
  const cap = p.cap;
  const P = p.ropes - 1; // 开局的彩色绳，另有 1 根白绳
  const T = Math.max(p.target, P);
  const K = Math.max(p.colors, 1);
  if (K < P) return null;
  // 每一盆的颜色：开局的 P 盆各不相同；全部颜色至少出现一次
  const colors = Array.from({ length: K }, (_, c) => c);
  rng.shuffle(colors);
  const pots: number[] = colors.slice(0, P);
  const rest = colors.slice(P);
  while (pots.length < T) {
    if (rest.length > 0) pots.push(rest.shift() as number);
    else pots.push(rng.rangeI(0, K - 1));
  }
  const tail = pots.slice(P);
  rng.shuffle(tail);
  pots.splice(P, tail.length, ...tail);
  // 换绳表：先是 T−P 个新盆，中间插 1 根白绳（有换绳的关才有），之后退场
  const potWaves = T - P;
  const waveKinds: ('pot' | 'park')[] = Array.from({ length: potWaves }, () => 'pot' as const);
  if (potWaves > 0) waveKinds.splice(rng.rangeI(Math.min(1, potWaves), potWaves), 0, 'park');
  // 花：每盆 cap 朵同色
  const flowers: number[] = [];
  for (const c of pots) for (let k = 0; k < cap; k++) flowers.push(c);
  rng.shuffle(flowers);
  const openCap = (P + 1) * cap;
  const waveRoom = waveKinds.length * (cap - 1);
  const total = flowers.length;
  const open = clampi(openCap - p.free, total - waveRoom, Math.min(total, openCap));
  if (total - open > waveRoom) return null;
  // 开局：彩色绳先挂满，再随机挖掉 free 个位置（白绳开局是空的就整根空着）
  const fill = Array.from({ length: P + 1 }, () => cap);
  let holes = openCap - open;
  if (p.emptyPark && holes >= cap) {
    fill[P] = 0;
    holes -= cap;
  }
  const canDig = (i: number): boolean => fill[i] > 0 && (i < P || !p.emptyPark || fill[P] > 0);
  let guard = 0;
  while (holes > 0 && guard++ < 10000) {
    const i = rng.rangeI(0, P);
    if (!canDig(i)) continue;
    // 彩色绳至少留 1 朵（开局整根空的绳让题面太散）
    if (i < P && fill[i] <= 1) continue;
    fill[i]--;
    holes--;
  }
  if (holes > 0) return null;
  let k = 0;
  const ropes: RopeDef[] = fill.map((n, i) => {
    const f = flowers.slice(k, k + n);
    k += n;
    return { cap, pot: i < P ? pots[i] : PARK, f };
  });
  // 换绳带的花：均匀地随机分
  const wf = flowers.slice(k);
  const counts = waveKinds.map(() => 0);
  for (let j = 0; j < wf.length; j++) {
    const room = counts.map((c, i) => (c < cap - 1 ? i : -1)).filter((i) => i >= 0);
    const min = Math.min(...room.map((i) => counts[i]));
    const pick = rng.pick(room.filter((i) => counts[i] <= min + 1));
    counts[pick]++;
  }
  let wk = 0;
  let pi = P;
  const waves: (RopeDef | null)[] = waveKinds.map((kind, i) => {
    const f = wf.slice(wk, wk + counts[i]);
    wk += counts[i];
    return { cap, pot: kind === 'pot' ? pots[pi++] : PARK, f };
  });
  // 问号花：开局彩色绳上不在绳尾的花
  const spots: [number, number][] = [];
  ropes.forEach((r, i) => {
    if (i < P) for (let j = 0; j < r.f.length - 1; j++) spots.push([i, j]);
  });
  rng.shuffle(spots);
  for (const [i, j] of spots.slice(0, p.hidden)) (ropes[i].hid ??= []).push(j);
  for (const r of ropes) r.hid?.sort((a, b) => a - b);
  // 藤蔓锁：锁在开局的彩色绳上，要收的颜色是开局另一根绳的盆色
  const lockable = ropes.map((_, i) => i).filter((i) => i < P);
  rng.shuffle(lockable);
  for (const i of lockable.slice(0, p.locks)) {
    const others = pots.slice(0, P).filter((c) => c !== ropes[i].pot && !ropes.some((r) => r.lock === c));
    if (others.length === 0) return null;
    ropes[i].lock = rng.pick(others);
  }
  return { id: p.id, colors: K, target: T, ropes, waves };
}

export interface GenResult {
  level: FlowerLevel;
  /** 试了几次才摆出有解的题 */
  tries: number;
  /** 找参考解展开了几个局面（难度的粗略参考） */
  nodes: number;
}

/** 生成第 id 关：同一关号每次一样（种子 = 关卡号 × 1000 + 第几次尝试） */
export function generate(cfg: LevelsConfig, id: number): GenResult {
  const p = paramsFor(cfg, id);
  for (let t = 0; t < cfg.maxTries; t++) {
    const rng = new Rng((id * 1000 + t) * 2654435761);
    const lv = layout(p, rng);
    if (!lv) continue;
    const full: FlowerLevel = { ...lv, kind: kindOf(cfg, id), ref: [] };
    const s = GameState.fromLevel(full);
    // 开局就能收盆、开局就卡住的不要
    if (s.done > 0 || !hasMove(s)) continue;
    const r = solve(s, cfg.solveBudget);
    if (!r.path) continue;
    full.ref = r.path.map((m) => [m[0], m[1], m[2]] as Move);
    return { level: full, tries: t + 1, nodes: r.nodes };
  }
  throw new Error(`第 ${id} 关试了 ${cfg.maxTries} 次都没摆出有解的题，参数太紧：${JSON.stringify(p)}`);
}

/** 估算这一关打完要几秒（拖动次数 × tapSec + 收盆次数 × doneSec） */
export function estimateSeconds(cfg: LevelsConfig, lv: FlowerLevel): number {
  return lv.ref.length * cfg.pace.tapSec + lv.target * cfg.pace.doneSec;
}

export function paceLimit(cfg: LevelsConfig, kind: LevelKind): number {
  return cfg.pace[kind];
}
