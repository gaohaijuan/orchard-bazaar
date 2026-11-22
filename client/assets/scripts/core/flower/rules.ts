// 花串串的规则（docs/01 第 1 节）。纯逻辑：不碰节点、时间、存储、Math.random。
// 界面调 move / addRope / revive / tick，拿回事件列表照着播动画；规则立即结算。
import { cloneRope, emptyPark, FlowerLevel, Move, NO_LOCK, PARK, Rope, RopeDef, ropeFromDef } from './types';

export enum Status {
  PLAYING,
  WON,
  LOST,
}

export enum LoseReason {
  NONE,
  /** 没有合法的一步 */
  STUCK,
  /** 限时关时间到 */
  CLOCK,
}

export type GameEvent =
  | { type: 'move'; from: number; first: number; to: number; count: number }
  | { type: 'reveal'; rope: number; cell: number; color: number }
  | { type: 'collect'; rope: number; color: number; count: number }
  | { type: 'replace'; rope: number; next: Rope | null }
  | { type: 'unlock'; rope: number }
  | { type: 'addRope'; rope: number }
  | { type: 'win' }
  | { type: 'lose'; reason: LoseReason };

export class GameState {
  /** 绳位；退场的是 null（下标不变） */
  ropes: (Rope | null)[] = [];
  /** 题面的换绳表（只读，不随局面复制） */
  waves: readonly (RopeDef | null)[] = [];
  /** 收过的盆（颜色，按先后） */
  collected: number[] = [];
  target = 0;
  status = Status.PLAYING;
  loseReason = LoseReason.NONE;
  /** 复活过了吗（每关一次） */
  revived = false;
  /** 用过加绳技能了吗（每关一次） */
  ropeAdded = false;
  /** 整关倒计时剩几秒；Infinity = 不限时 */
  clock = Infinity;

  /** 按题面开局。extra：开局多给几根空白绳（连输降档、调试页） */
  static fromLevel(lv: FlowerLevel, extra = 0): GameState {
    const s = new GameState();
    s.ropes = lv.ropes.map(ropeFromDef);
    const cap = maxCap(s);
    for (let i = 0; i < extra; i++) s.ropes.push(emptyPark(cap));
    s.waves = lv.waves;
    s.target = lv.target;
    resolve(s);
    return s;
  }

  clone(): GameState {
    const s = new GameState();
    s.ropes = this.ropes.map((r) => (r ? cloneRope(r) : null));
    s.waves = this.waves;
    s.collected = this.collected.slice();
    s.target = this.target;
    s.status = this.status;
    s.loseReason = this.loseReason;
    s.revived = this.revived;
    s.ropeAdded = this.ropeAdded;
    s.clock = this.clock;
    return s;
  }

  /** 已收几盆 */
  get done(): number {
    return this.collected.length;
  }
}

export function maxCap(s: GameState): number {
  return s.ropes.reduce((m, r) => (r ? Math.max(m, r.cap) : m), 0);
}

/** 这一朵（及以下的整段）能拿起来吗：绳在、没锁、这一朵和它下面没有问号花（问号花和它上面的都拿不动） */
export function canGrab(s: GameState, rope: number, first: number): boolean {
  const r = s.ropes[rope];
  if (!r || r.lock !== NO_LOCK || first < 0 || first >= r.f.length) return false;
  for (let i = first; i < r.f.length; i++) if (r.hid[i]) return false;
  return true;
}

/** 这一段能放到 to 绳吗：放得下整段；非空时绳尾和被拿的那朵同色 */
export function canDrop(s: GameState, from: number, first: number, to: number): boolean {
  if (from === to) return false;
  const src = s.ropes[from];
  const dst = s.ropes[to];
  if (!src || !dst || dst.lock !== NO_LOCK) return false;
  const count = src.f.length - first;
  if (dst.f.length + count > dst.cap) return false;
  if (dst.f.length === 0) return true;
  return dst.f[dst.f.length - 1] === src.f[first];
}

export function canMove(s: GameState, from: number, first: number, to: number): boolean {
  return s.status === Status.PLAYING && canGrab(s, from, first) && canDrop(s, from, first, to);
}

/** 走一步：挪一段，然后结算翻花、收盆、换绳、解锁，最后判胜负。走不了返回 [] */
export function move(s: GameState, from: number, first: number, to: number): GameEvent[] {
  if (!canMove(s, from, first, to)) return [];
  const ev = moveRaw(s, from, first, to);
  return ev.concat(check(s));
}

/** 只挪、只结算，不判输（求解器用：它自己判） */
export function moveRaw(s: GameState, from: number, first: number, to: number): GameEvent[] {
  const src = s.ropes[from] as Rope;
  const dst = s.ropes[to] as Rope;
  const count = src.f.length - first;
  dst.f.push(...src.f.splice(first));
  dst.hid.push(...src.hid.splice(first));
  const ev: GameEvent[] = [{ type: 'move', from, first, to, count }];
  return ev.concat(resolve(s));
}

/** 结算：反复「绳尾的问号花翻开 → 收满了的盆 → 换绳 → 解锁」，直到没有可收的 */
export function resolve(s: GameState): GameEvent[] {
  const ev: GameEvent[] = [];
  for (;;) {
    reveal(s, ev);
    if (s.done >= s.target) break;
    const i = s.ropes.findIndex((r) => r !== null && ready(r));
    if (i < 0) break;
    const r = s.ropes[i] as Rope;
    s.collected.push(r.pot);
    ev.push({ type: 'collect', rope: i, color: r.pot, count: s.done });
    const w = s.waves[s.done - 1];
    const next = w ? ropeFromDef(w) : null;
    s.ropes[i] = next;
    ev.push({ type: 'replace', rope: i, next: next ? cloneRope(next) : null });
    s.ropes.forEach((o, k) => {
      if (o && o.lock === r.pot) {
        o.lock = NO_LOCK;
        ev.push({ type: 'unlock', rope: k });
      }
    });
  }
  return ev;
}

function reveal(s: GameState, ev: GameEvent[]): void {
  s.ropes.forEach((r, i) => {
    if (!r || r.f.length === 0) return;
    const t = r.f.length - 1;
    if (r.hid[t]) {
      r.hid[t] = false;
      ev.push({ type: 'reveal', rope: i, cell: t, color: r.f[t] });
    }
  });
}

/** 彩色绳挂满、全是盆色、没有问号花、没锁 → 能收 */
export function ready(r: Rope): boolean {
  if (r.pot === PARK || r.lock !== NO_LOCK || r.f.length !== r.cap) return false;
  for (let i = 0; i < r.f.length; i++) if (r.f[i] !== r.pot || r.hid[i]) return false;
  return true;
}

function check(s: GameState): GameEvent[] {
  if (s.status !== Status.PLAYING) return [];
  if (s.done >= s.target) {
    s.status = Status.WON;
    return [{ type: 'win' }];
  }
  if (!hasMove(s)) return lose(s, LoseReason.STUCK);
  return [];
}

function lose(s: GameState, reason: LoseReason): GameEvent[] {
  s.status = Status.LOST;
  s.loseReason = reason;
  return [{ type: 'lose', reason }];
}

/** 全部合法的步（每根空白绳只算第一根：几根空白绳是一样的） */
export function legalMoves(s: GameState): Move[] {
  const out: Move[] = [];
  const n = s.ropes.length;
  for (let from = 0; from < n; from++) {
    const r = s.ropes[from];
    if (!r || r.lock !== NO_LOCK) continue;
    for (let first = r.f.length - 1; first >= 0 && !r.hid[first]; first--) {
      let parkSeen = false;
      for (let to = 0; to < n; to++) {
        const d = s.ropes[to];
        if (d && d.pot === PARK && d.f.length === 0 && d.lock === NO_LOCK) {
          if (parkSeen) continue;
          if (canDrop(s, from, first, to)) parkSeen = true;
        }
        if (canDrop(s, from, first, to)) out.push([from, first, to]);
      }
    }
  }
  return out;
}

export function hasMove(s: GameState): boolean {
  const n = s.ropes.length;
  for (let from = 0; from < n; from++) {
    const r = s.ropes[from];
    if (!r || r.lock !== NO_LOCK) continue;
    for (let first = r.f.length - 1; first >= 0 && !r.hid[first]; first--) {
      for (let to = 0; to < n; to++) if (canDrop(s, from, first, to)) return true;
    }
  }
  return false;
}

/** 加绳技能：最右边加一根空的白色暂存绳（容量同本关最大的绳），每关一次 */
export function addRope(s: GameState): GameEvent[] {
  if (s.status !== Status.PLAYING || s.ropeAdded) return [];
  s.ropeAdded = true;
  s.ropes.push(emptyPark(maxCap(s)));
  return [{ type: 'addRope', rope: s.ropes.length - 1 }];
}

/** 复活：卡住了送一根空白绳；时间到加 30 秒 */
export function revive(s: GameState): GameEvent[] {
  if (s.status !== Status.LOST) return [];
  const reason = s.loseReason;
  s.revived = true;
  s.status = Status.PLAYING;
  s.loseReason = LoseReason.NONE;
  if (reason === LoseReason.CLOCK) {
    s.clock = 30;
    return [];
  }
  s.ropes.push(emptyPark(maxCap(s)));
  return [{ type: 'addRope', rope: s.ropes.length - 1 }];
}

/** 时间走 dt 秒（只有限时关会输） */
export function tick(s: GameState, dt: number): GameEvent[] {
  if (s.status !== Status.PLAYING || s.clock === Infinity) return [];
  s.clock = Math.max(0, s.clock - dt);
  return s.clock <= 0 ? lose(s, LoseReason.CLOCK) : [];
}

/** 局面的指纹（求解器去重用）：已收几盆 + 每根绳的盆、锁、花（问号花带 ?） */
export function key(s: GameState): string {
  let k = String(s.done);
  for (const r of s.ropes) {
    if (!r) {
      k += '|x';
      continue;
    }
    k += `|${r.pot},${r.lock}:`;
    for (let i = 0; i < r.f.length; i++) k += (r.hid[i] ? '?' : '') + r.f[i] + '.';
  }
  return k;
}
