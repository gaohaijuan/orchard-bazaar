// 只看屏幕的「随手玩」机器人（docs/02 第 6 节：随手点的定难度、想清楚的守住公平），难度体检 client/tools/tuner/audit.ts 用。
// 代表普通玩家：看不到纸袋里的颜色；每步先「想几步」——用窄而浅的集束（solver.nextPot）找收下一盆的路、照路走第一步；
// 按 err 的机会走神，改用只看一两步的挑法（求解器的启发分数按温度随机挑，走回见过的局面扣分）。
// 不用道具：卡住（没有合法的一步）或走满步数上限就算输。同一 (关卡, 种子, 参数) 每次结果一样。参数还没和真人对过（docs/02 第 6 节）。
import { Rng } from '../rng/rng';
import { GameState, hasMove, key, move, Status } from './rules';
import { nextPot, ordered } from './solver';
import type { FlowerLevel, Move, Rope } from './types';

/** 拿起的一段里换了几次颜色 */
function breaks(s: GameState, m: Move): number {
  const r = s.ropes[m[0]] as Rope;
  let n = 0;
  for (let i = m[1] + 1; i < r.f.length; i++) if (r.f[i] !== r.f[i - 1]) n++;
  return n;
}

/** 玩家眼里的局面：问号花（纸袋）颜色不知道，换成谁都接不上的颜色 */
function blind(s: GameState): GameState {
  const b = s.clone();
  let k = 0;
  for (const r of b.ropes) if (r) r.f = r.f.map((c, i) => (r.hid[i] ? -100 - k++ : c));
  return b;
}

/** 随手玩眼里一步值几分 */
function value(s: GameState, c: { m: Move; after: GameState; v: number }, p: CasualParams, seen: Set<string>): number {
  let v = c.v - p.mixed * breaks(s, c.m);
  if (seen.has(key(c.after))) v -= p.repeat;
  if (p.look > 0 && c.after.done < c.after.target) {
    if (!hasMove(c.after)) v -= p.dead;
    else {
      const next = ordered(c.after, false, true);
      if (next.length) v += p.look * Math.max(...next.map((n) => n.v - p.mixed * breaks(c.after, n.m)));
    }
  }
  return v;
}

export interface CasualParams {
  /** 温度：分差多少分时，差的那步被挑中的机会降到 1/e。越大越随手 */
  temp: number;
  /** 走回见过的局面扣几分 */
  repeat: number;
  /** 步数上限 = max(minSteps, 参考解步数 × stepsOfRef)；走满算输（兜圈子出不来，真人会放弃或重开） */
  stepsOfRef: number;
  minSteps: number;
  /** 拿起的一段里每多一种颜色再扣几分（真人多半只拿绳尾同色的一截） */
  mixed: number;
  /** 往前看一步：这步的分 + look × 走完后最好那步的分（0 = 只看一步）；走完就没路可走（卡死）扣 dead */
  look: number;
  dead: number;
  /** 想几步：每步先用窄而浅的集束（solver.nextPot，宽 planWidth、深 planDepth）找收下一盆的路，照路走第一步；
   *  按 err 的机会走神，改用上面只看一两步的挑法。planDepth = 0 关掉（纯随手点） */
  planWidth: number;
  planDepth: number;
  err: number;
}

export const CASUAL: CasualParams = { temp: 18, repeat: 60, stepsOfRef: 4, minSteps: 60, mixed: 0, look: 0.5, dead: 300, planWidth: 6, planDepth: 10, err: 0.3 };

export interface BotResult {
  won: boolean;
  /** 走了几步 */
  moves: number;
  /** 收了几成的盆（0..1） */
  progress: number;
}

/** 在局面 s 上按随手玩挑一步的下标（cands 已按分数从高到低排好） */
function pick(vals: number[], temp: number, rng: Rng): number {
  const top = vals[0];
  const w = vals.map((v) => Math.exp((v - top) / Math.max(1e-6, temp)));
  let r = rng.randf() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    r -= w[i];
    if (r <= 0) return i;
  }
  return w.length - 1;
}

/** 随手玩打一局（不用道具） */
export function playCasual(lv: FlowerLevel, seed: number, p: CasualParams = CASUAL): BotResult {
  const s = GameState.fromLevel(lv, 0);
  const rng = new Rng(seed);
  const seen = new Set<string>([key(s)]);
  const cap = Math.max(p.minSteps, Math.round((lv.ref?.length ?? 0) * p.stepsOfRef));
  let steps = 0;
  while (s.status === Status.PLAYING && steps < cap) {
    const cands = ordered(s, false, true);
    if (cands.length === 0) {
      // 剪掉白走的步以后没得走：真人会走那些白走的步，退回不剪的候选
      const all = ordered(s, false, false);
      if (all.length === 0) break;
      cands.push(...all);
    }
    let m: Move | null = null;
    if (p.planDepth > 0 && rng.randf() >= p.err) {
      const plan = nextPot(blind(s), p.planWidth, p.planDepth);
      if (plan && plan.length) m = plan[0];
    }
    if (!m) {
      const vals = cands.map((c) => value(s, c, p, seen));
      const order = vals.map((_, i) => i).sort((a, b) => vals[b] - vals[a]);
      m = cands[order[pick(order.map((k) => vals[k]), p.temp, rng)]].m;
    }
    const [a, b, c] = m;
    if (move(s, a, b, c).length === 0) break;
    seen.add(key(s));
    steps++;
  }
  return { won: s.status === Status.WON, moves: steps, progress: s.target > 0 ? Math.min(1, s.done / s.target) : 0 };
}
