import type { LevelParams, LevelsConfig } from '../../assets/scripts/core/config';
import { estimateSeconds, kindOf, paceLimit, paramsFor } from '../../assets/scripts/core/flower/level';
import type { GenResult } from '../../assets/scripts/core/flower/level';
import { GameState, move, Status } from '../../assets/scripts/core/flower/rules';
import type { FlowerLevel, Move, RopeDef } from '../../assets/scripts/core/flower/types';
import { PARK } from '../../assets/scripts/core/flower/types';
import { Rng } from '../../assets/scripts/core/rng/rng';
import { clampi } from '../../assets/scripts/core/util';

type Board = (RopeDef | null)[];
type Step = { board: Board; ref: Move[] };
type Collection = { slot: number; color: number };

function reversed(board: Board, pending: number, cap: number): Step[] {
  const out: Step[] = [];
  board.forEach((receiver, to) => {
    if (!receiver || (pending >= 0 && to !== pending)) return;
    for (let cut = receiver.f.length - 1; cut >= 0; cut--) {
      if (cut > 0 && receiver.f[cut - 1] !== receiver.f[cut]) continue;
      const segment = receiver.f.slice(cut);
      board.forEach((sender, from) => {
        if (!sender || from === to || sender.f.length + segment.length > cap) return;
        const source = sender.f.concat(segment);
        if (source.length === cap && source.every((color) => color === sender.pot)) return;
        const next = board.slice();
        next[from] = { ...sender, f: source };
        next[to] = { ...receiver, f: receiver.f.slice(0, cut) };
        out.push({ board: next, ref: [[from, sender.f.length, to]] });
      });
    }
  });
  return out;
}

function scramble(board: Board, pending: number, cap: number, rng: Rng, goal: (board: Board) => number, depth: number): Step | null {
  const seen = new Set<string>();
  const quality = (candidate: Board): number => candidate.reduce((score, rail) => {
    if (!rail) return score;
    return score + new Set(rail.f).size + (rail.f[rail.f.length - 1] !== rail.pot ? 0.7 : 0);
  }, 0);
  let frontier: Step[] = [{ board, ref: [] }];
  const best: { step: Step | null; score: number } = { step: null, score: -Infinity };
  for (let turn = 0; turn < depth && frontier.length; turn++) {
    const next: { step: Step; score: number }[] = [];
    for (const entry of frontier) for (const step of reversed(entry.board, turn === 0 ? pending : -1, cap)) {
      const key = step.board.map((rail) => rail?.f.join(',') ?? '-').join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      step.ref.push(...entry.ref);
      const distance = goal(step.board);
      const variety = quality(step.board) + rng.randf() * 2.5;
      const score = variety - turn * 0.55;
      if (distance === 0 && score > best.score) {
        best.step = step;
        best.score = score;
      }
      next.push({ step, score: variety - 10 * distance });
    }
    if (best.step && turn >= best.step.ref.length + 1) break;
    next.sort((left, right) => right.score - left.score);
    frontier = next.slice(0, 20).map(({ step }) => step);
  }
  return best.step;
}

function construct(params: LevelParams, rng: Rng): Omit<FlowerLevel, 'kind'> | null {
  const { cap, ropes, colors, target } = params;
  const park = ropes - 1;
  const palette = Array.from({ length: colors }, (_, color) => color);
  rng.shuffle(palette);
  const future = palette.slice(park);
  while (future.length < target - park) future.push(rng.pick(palette));
  rng.shuffle(future);
  future.splice(rng.rangeI(1, future.length), 0, PARK);

  const active = palette.slice(0, park).concat(PARK);
  const schedule: Collection[] = [];
  const waves: Board = [];
  while (schedule.length < target) {
    const slots = active.flatMap((color, slot) => color >= 0 ? [slot] : []);
    const slot = rng.pick(slots);
    schedule.push({ slot, color: active[slot] });
    const next = future[schedule.length - 1];
    if (next === undefined) active[slot] = -2;
    else {
      active[slot] = next;
      waves.push({ pot: next, cap, f: [] });
    }
  }

  const open = clampi(ropes * cap - params.free, target * cap - waves.length * (cap - 1), ropes * cap);
  const emptyPark = params.emptyPark && ropes * cap - open >= cap;
  let remaining = target * cap - open;
  let board: Board = active.map((color) => color === PARK ? { pot: PARK, cap, f: [] } : null);
  let ref: Move[] = [];
  for (let index = target - 1; index >= 0; index--) {
    const { slot, color } = schedule[index];
    const wave = board[slot];
    if (wave) {
      waves[index] = wave;
      remaining -= wave.f.length;
    }
    board[slot] = { pot: color, cap, f: Array<number>(cap).fill(color) };
    const goal = (candidate: Board): number => {
      if (index === 0) {
        return candidate.reduce((cost, rail, rope) => {
          if (!rail) return cost;
          if (rope === park) return cost + (emptyPark ? rail.f.length : Math.max(0, 1 - rail.f.length));
          return cost + Math.max(0, 1 - rail.f.length);
        }, 0);
      }
      if (index > waves.length) return 0;
      const minimum = Math.max(0, remaining - (index - 1) * (cap - 1));
      const maximum = Math.min(cap - 1, remaining);
      const count = candidate[schedule[index - 1].slot]?.f.length ?? 0;
      return Math.max(0, minimum - count, count - maximum);
    };
    const step = scramble(board, slot, cap, rng, goal, index === 0 ? 16 : 10);
    if (!step) return null;
    board = step.board;
    ref = step.ref.concat(ref);
  }
  if (remaining !== 0) return null;
  return { id: params.id, colors, target, ropes: board.filter((rail): rail is RopeDef => rail !== null), waves, ref };
}

function wins(level: FlowerLevel): boolean {
  const state = GameState.fromLevel(level);
  return state.done === 0 && level.ref.every(([from, first, to]) => move(state, from, first, to).length > 0) && state.status === Status.WON;
}

function addObstacles(level: FlowerLevel, params: LevelParams, rng: Rng): boolean {
  const colored = level.ropes.filter((rail) => rail.pot !== PARK);
  const pairs = colored.flatMap((rail) => colored.filter((key) => key !== rail).map((key) => ({ rail, color: key.pot })));
  rng.shuffle(pairs);
  const keys = new Set<number>();
  for (const { rail, color } of pairs) {
    if (keys.size === params.locks) break;
    if (rail.lock !== undefined || keys.has(color)) continue;
    rail.lock = color;
    if (wins(level)) keys.add(color);
    else delete rail.lock;
  }
  if (keys.size !== params.locks) return false;
  const spots = colored.flatMap((rail) => rail.f.slice(0, -1).map((_, index) => ({ rail, index })));
  rng.shuffle(spots);
  let hidden = 0;
  for (const { rail, index } of spots) {
    if (hidden === params.hidden) break;
    (rail.hid ??= []).push(index);
    if (wins(level)) hidden++;
    else rail.hid.pop();
  }
  for (const rail of colored) {
    if (rail.hid?.length) rail.hid.sort((left, right) => left - right);
    else delete rail.hid;
  }
  return hidden === params.hidden;
}

export function generatePlanned(cfg: LevelsConfig, id: number): GenResult {
  const params = paramsFor(cfg, id);
  const kind = kindOf(cfg, id);
  for (let attempt = 0; attempt < cfg.maxTries; attempt++) {
    const rng = new Rng((id * 1000 + attempt) * 2654435761);
    const candidate = construct(params, rng);
    if (!candidate) continue;
    const level: FlowerLevel = { ...candidate, kind };
    if (estimateSeconds(cfg, level) > paceLimit(cfg, kind) || !wins(level) || !addObstacles(level, params, rng)) continue;
    return { level, tries: attempt + 1, nodes: 0 };
  }
  throw new Error(`第 ${id} 关无法按参数排出有解题面：${JSON.stringify(params)}`);
}
