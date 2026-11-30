/**
 * game-tuner 接入命令（/home/dev/game-tuner，模板 ts/adapter/audit-template.ts；协议 docs/PROTOCOL.md）。
 * 每关一行 JSON：两台机器人不用道具各打若干局。
 *   随手玩 casual = core/flower/bot.ts 的 playCasual（看不到纸袋里的颜色，想几步 + 走神）；
 *   高手 expert = 出题同口径的求解器（带权 A*，找不到再分段集束），关卡没有随机，一关只解一次。
 * 只量默认题（第 1 档，docs/01 2.4），主线第 1–total 关。
 *
 *   npx tsx tools/tuner/audit.ts part=0/4 trials=100 batch=0 only=12,13
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LevelsConfig } from '../../assets/scripts/core/config';
import { kindOf, levelFileName } from '../../assets/scripts/core/flower/level';
import { GameState } from '../../assets/scripts/core/flower/rules';
import { beamSolve, solve } from '../../assets/scripts/core/flower/solver';
import { playCasual } from '../../assets/scripts/core/flower/bot';
import { ANY_LOCK, FlowerLevel, RopeDef } from '../../assets/scripts/core/flower/types';

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/config');
const cfg = JSON.parse(readFileSync(join(CONFIG, 'levels.json'), 'utf8')) as LevelsConfig;

function loadLevels(): FlowerLevel[] {
  const out: FlowerLevel[] = [];
  for (let id = 1; id <= cfg.total; id++) out.push(JSON.parse(readFileSync(join(CONFIG, 'levels', levelFileName(id) + '.json'), 'utf8')));
  return out;
}

/** 这一关用到的机制（开局 + 换绳） */
function mechanicsOf(lv: FlowerLevel): string[] {
  const all = [...lv.ropes, ...lv.waves.filter((w): w is RopeDef => !!w)];
  const m = new Set<string>();
  if (lv.waves.some((w) => w)) m.add('waves');
  if (all.some((r) => (r.hid?.length ?? 0) > 0)) m.add('bag');
  if (all.some((r) => r.lock !== undefined && r.lock !== ANY_LOCK)) m.add('vine');
  if (all.some((r) => r.lock === ANY_LOCK)) m.add('countLock');
  if (all.some((r) => (r.ice?.length ?? 0) > 0)) m.add('ice');
  if (all.some((r) => r.frozen)) m.add('frozenPot');
  if (new Set(all.map((r) => r.cap)).size > 1) m.add('capVary');
  if (lv.rows === 2) m.add('rows');
  if (lv.swap) m.add('swap');
  return [...m].sort();
}

const levels = loadLevels();
// 每种机制第一次出现的关 = 教学关（learn）
const firstSeen = new Map<string, number>();
for (const lv of levels) for (const m of mechanicsOf(lv)) if (!firstSeen.has(m)) firstSeen.set(m, lv.id);

/** 目标（暂定，等真人数据校准）：教学关几乎都过；普通关前 20 关 85%、21–40 关 80%、之后 75%；难关 65% / 55%；高手 90% 以上 */
function describe(lv: FlowerLevel, n: number) {
  const mech = mechanicsOf(lv);
  const fresh = mech.filter((m) => firstSeen.get(m) === lv.id);
  const kind = kindOf(cfg, lv.id);
  const role = lv.id === 1 || fresh.length > 0 ? 'learn' : kind;
  const casual = role === 'learn' ? 0.9 : kind === 'hard' || kind === 'boss' ? (n <= 20 ? 0.65 : 0.55) : n <= 20 ? 0.85 : n <= 40 ? 0.8 : 0.75;
  const twoColor = new Set(lv.ropes.flatMap((r) => r.f)).size;
  return {
    role, kind, group: mech.filter((m) => m !== 'waves').join('+') || 'basic', mechanics: mech, fresh,
    ropes: lv.ropes.length, cap: Math.max(...lv.ropes.map((r) => r.cap)), colors: lv.colors, target: lv.target, openColors: twoColor,
    refMoves: lv.ref.length,
    targets: undefined as unknown,
    target_: undefined as unknown,
    goal: { casual, expert: 0.9 },
  };
}

type Bot = 'casual' | 'expert';
interface GameResult { won: boolean; moves?: number; progress?: number }
const expertCache = new Map<number, GameResult>();
function playOnce(lv: FlowerLevel, bot: Bot, seed: number): GameResult {
  if (bot === 'casual') return playCasual(lv, seed);
  let r = expertCache.get(lv.id);
  if (!r) {
    const s = GameState.fromLevel(lv, 0);
    const a = solve(s, cfg.solveBudget);
    const path = a.path ?? beamSolve(s, cfg.beam).path;
    r = { won: !!path, moves: path ? path.length : undefined, progress: path ? 1 : 0 };
    expertCache.set(lv.id, r);
  }
  return r;
}

const EXPERT_SHARE = 0.2;
const SEED_BASE = 1_000_000;
const SEED_STRIDE = 10_000;

function args() {
  const a: Record<string, string> = {};
  for (const s of process.argv.slice(2)) { const i = s.indexOf('='); if (i > 0) a[s.slice(0, i)] = s.slice(i + 1); }
  const [part, parts] = (a.part ?? '0/1').split('/').map(Number);
  return { part, parts, trials: Number(a.trials ?? 40), batch: Number(a.batch ?? 0), only: new Set((a.only ?? '').split(',').filter(Boolean)) };
}

function measure(lv: FlowerLevel, bot: Bot, games: number, batch: number) {
  let wins = 0, moves = 0, early = 0, losses = 0;
  for (let g = 0; g < games; g++) {
    const seed = SEED_BASE + batch * SEED_STRIDE + g * 2 + (bot === 'expert' ? 1 : 0);
    const r = playOnce(lv, bot, seed);
    if (r.won) wins++;
    else { losses++; if (r.progress !== undefined && r.progress < 0.35) early++; }
    moves += r.moves ?? 0;
  }
  return { rate: wins / games, moves: moves / games, earlyLoss: losses ? early / games : 0 };
}

const { part, parts, trials, batch, only } = args();
const expertGames = Math.max(8, Math.round(trials * EXPERT_SHARE));
levels.forEach((lv, i) => {
  const n = i + 1;
  if (only.size && !only.has(String(lv.id))) return;
  if (i % parts !== part) return;
  const casual = measure(lv, 'casual', trials, batch);
  const expert = measure(lv, 'expert', expertGames, batch);
  const d = describe(lv, n);
  const { goal, targets: _t, target_: _u, ...rest } = d;
  process.stdout.write(JSON.stringify({
    id: lv.id, n, ...rest, target: goal,
    casual: casual.rate, expert: expert.rate,
    casualMoves: casual.moves, moves: expert.moves, earlyLoss: casual.earlyLoss,
    games: { casual: trials, expert: expertGames, casualMoves: trials, moves: expertGames, earlyLoss: trials },
    batch,
  }) + '\n');
});
