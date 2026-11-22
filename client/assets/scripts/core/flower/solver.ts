// 求解器：出题时找参考解、提示技能、死局提醒、机器人代打共用（docs/01 第 1.5、1.7、2.3 节）。
// 带权 A*（按「没归位的花」估距离）+ 局面去重；候选步按启发分数排：先走能收盆的，再接同色、送回自己的盆，少拆同色的串。
// 它知道问号花的真颜色（提示是付费道具，可以「偷看」）；只看屏幕的机器人在 bot.ts。
import { GameState, legalMoves, moveRaw, key, Status } from './rules';
import { Move, PARK, Rope } from './types';

export interface SolveResult {
  /** 从当前局面到过关的步；没找到是 null */
  path: Move[] | null;
  /** 搜完了全部局面（path 为 null 且 exhausted = 确定过不了） */
  exhausted: boolean;
  /** 展开了几个局面 */
  nodes: number;
}

/** 一步的启发分数（越高越先试）。after 是走完这步的局面 */
export function score(s: GameState, m: Move, after: GameState, knowHidden = true): number {
  const [from, first, to] = m;
  const src = s.ropes[from] as Rope;
  const dst = s.ropes[to] as Rope;
  const lead = src.f[first];
  const count = src.f.length - first;
  let v = (after.done - s.done) * 1000;
  // 整段是不是同色
  let breaks = 0;
  for (let i = first + 1; i < src.f.length; i++) if (src.f[i] !== src.f[i - 1]) breaks++;
  v -= breaks * 12;
  if (dst.f.length > 0) v += 60;
  if (dst.pot === lead) v += 40 + (breaks === 0 ? 20 : 0);
  if (dst.f.length === 0 && dst.pot !== lead) v -= dst.pot === PARK ? 15 : 35;
  // 拆开同色的串：上面那朵和被拿的一样
  if (first > 0 && src.f[first - 1] === lead && !src.hid[first - 1]) v -= 45;
  // 从自己颜色的盆上拿走同色的花
  if (src.pot === lead) v -= 30;
  // 拿完露出问号花
  if (first > 0 && src.hid[first - 1]) v += knowHidden ? 25 : 15;
  // 源绳拿空了
  if (first === 0) v += 10;
  v -= count;
  return v;
}

/** 明显白走的步：把一整根同色的花从自己的盆上挪走；空白绳之间整根挪 */
function pointless(s: GameState, m: Move): boolean {
  const [from, first, to] = m;
  const src = s.ropes[from] as Rope;
  const dst = s.ropes[to] as Rope;
  if (first !== 0) return false;
  const lead = src.f[0];
  const same = src.f.every((c) => c === lead);
  if (!same) return false;
  if (src.pot === lead) return true;
  if (dst.f.length === 0 && src.pot === PARK && dst.pot === PARK) return true;
  if (dst.f.length === 0 && dst.pot !== lead && src.pot === PARK) return true;
  return false;
}

/** 排好序的候选步（带走完后的局面） */
export function ordered(s: GameState, knowHidden = true): { m: Move; after: GameState; v: number }[] {
  const out: { m: Move; after: GameState; v: number }[] = [];
  for (const m of legalMoves(s)) {
    if (pointless(s, m)) continue;
    const after = s.clone();
    moveRaw(after, m[0], m[1], m[2]);
    out.push({ m, after, v: score(s, m, after, knowHidden) });
  }
  out.sort((a, b) => b.v - a.v);
  return out;
}

/**
 * 离过关还有多远的估计：场上没归位的花（归位 = 挂在自己颜色的盆下、而且上面的花都归位了）+ 还没收的盆。
 * 带权 A* 用它排队：估得不精确没关系，只影响找得快不快、路短不短
 */
export function distance(s: GameState): number {
  let h = (s.target - s.done) * 2;
  for (const r of s.ropes) {
    if (!r) continue;
    let ok = r.pot !== PARK && r.lock === -1;
    for (let i = 0; i < r.f.length; i++) {
      if (ok && (r.f[i] !== r.pot || r.hid[i])) ok = false;
      if (!ok) h += 1;
    }
  }
  return h;
}

interface SearchNode {
  s: GameState;
  g: number;
  f: number;
  parent: SearchNode | null;
  m: Move | null;
}

/** 小根堆（按 f，f 一样先出 g 大的：更深的先展开） */
class Heap {
  private a: SearchNode[] = [];
  get size(): number {
    return this.a.length;
  }
  private less(x: SearchNode, y: SearchNode): boolean {
    return x.f < y.f || (x.f === y.f && x.g > y.g);
  }
  push(n: SearchNode): void {
    const a = this.a;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop(): SearchNode {
    const a = this.a;
    const top = a[0];
    const last = a.pop() as SearchNode;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

/** 带权 A* 的权重：越大越贪心（找得快、路长一点） */
const GREED = 2.5;

/** 找一条过关的路。budget：最多展开几个局面 */
export function solve(start: GameState, budget: number): SolveResult {
  const s0 = start.clone();
  s0.status = Status.PLAYING;
  if (s0.done >= s0.target) return { path: [], exhausted: false, nodes: 0 };
  const best = new Map<string, number>();
  const open = new Heap();
  open.push({ s: s0, g: 0, f: GREED * distance(s0), parent: null, m: null });
  best.set(key(s0), 0);
  let nodes = 0;
  while (open.size > 0) {
    if (nodes >= budget) return { path: null, exhausted: false, nodes };
    const n = open.pop();
    if ((best.get(key(n.s)) ?? Infinity) < n.g) continue;
    nodes++;
    for (const c of ordered(n.s)) {
      const g = n.g + 1;
      const child: SearchNode = { s: c.after, g, f: g + GREED * distance(c.after), parent: n, m: c.m };
      if (c.after.done >= c.after.target) {
        const path: Move[] = [];
        for (let x: SearchNode | null = child; x && x.m; x = x.parent) path.push(x.m);
        return { path: path.reverse(), exhausted: false, nodes };
      }
      const k = key(c.after);
      if ((best.get(k) ?? Infinity) <= g) continue;
      best.set(k, g);
      open.push(child);
    }
  }
  return { path: null, exhausted: true, nodes };
}

/**
 * 提示：先在预算内找过关的路，给第一步；找不到就给启发分最高的一步。没有合法的步返回 null
 */
export function hint(s: GameState, budget: number): Move | null {
  if (s.status !== Status.PLAYING) return null;
  const r = solve(s, budget);
  if (r.path && r.path.length > 0) return r.path[0];
  const c = ordered(s);
  if (c.length > 0) return c[0].m;
  const all = legalMoves(s);
  return all.length > 0 ? all[0] : null;
}

/** 死局：还有步可走，但在预算内搜完了全部局面也过不了（docs/01 1.5：不判输，只提醒） */
export function deadEnd(s: GameState, budget: number): boolean {
  if (s.status !== Status.PLAYING) return false;
  const r = solve(s, budget);
  return r.path === null && r.exhausted;
}
