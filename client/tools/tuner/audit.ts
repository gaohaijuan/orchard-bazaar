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
import { kindOf, levelFileName, variantFor } from '../../assets/scripts/core/flower/level';
import { GameState } from '../../assets/scripts/core/flower/rules';
import { beamSolve, solve } from '../../assets/scripts/core/flower/solver';
import { playCasual } from '../../assets/scripts/core/flower/bot';
import { ANY_LOCK, FlowerLevel, RopeDef } from '../../assets/scripts/core/flower/types';

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/config');
const cfg = JSON.parse(readFileSync(join(CONFIG, 'levels.json'), 'utf8')) as LevelsConfig;

/** 量第几档：环境变量 TUNER_TIER（不给 = 1 = 默认题）。每关读第 TIER 档玩家真正拿到的那份题（variantFor：没单独出题的档用更低一档或默认题） */
const TIER = Math.max(1, Number(process.env.TUNER_TIER ?? 1) || 1);

function loadLevels(): FlowerLevel[] {
  const out: FlowerLevel[] = [];
  for (let id = 1; id <= cfg.total; id++) out.push(JSON.parse(readFileSync(join(CONFIG, 'levels', levelFileName(id, variantFor(cfg, id, TIER)) + '.json'), 'utf8')));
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

/** 目标（狗腿子 2026-12-01 定、主人 12-03 改，各档同一套）：教学关 90%；普通关 80–95%；难关 60–75%；超难关 35–45%（位置见 levels.json 的 kinds）；第 13 关 60–70%（前 20 关、新手留存）；
 *  第 60、65、85、110、135 关轻收到 75% 左右；高手 90% 以上。随手玩机器人已按红米真玩第 13、53 关粗校（docs/02 第 6 节） */
// 2026-12-03 主人改（docs/02 第 6 节）：超难关 = 真难关 40%（第一个、第 8 关 50%），难关 67.5%，位置逐关写在 levels.json 的 kinds；原来的墙不再单列
const WALLS = new Set<number>([]);
const SPECIAL: Record<number, number> = { 8: 0.5, 13: 0.65 };
function describe(lv: FlowerLevel) {
  const mech = mechanicsOf(lv);
  const fresh = mech.filter((m) => firstSeen.get(m) === lv.id);
  const kind = kindOf(cfg, lv.id);
  const role = lv.id === 1 || fresh.length > 0 ? 'learn' : WALLS.has(lv.id) ? 'wall' : lv.id === 13 ? 'early' : kind;
  const casual = SPECIAL[lv.id] ?? (role === 'learn' ? 0.9 : role === 'wall' ? 0.5 : kind === 'boss' ? 0.4 : kind === 'hard' ? 0.675 : 0.875);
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
  const d = describe(lv);
  const { goal, targets: _t, target_: _u, ...rest } = d;
  process.stdout.write(JSON.stringify({
    id: lv.id, n, ...rest, target: goal,
    casual: casual.rate, expert: expert.rate,
    casualMoves: casual.moves, moves: expert.moves, earlyLoss: casual.earlyLoss,
    games: { casual: trials, expert: expertGames, casualMoves: trials, moves: expertGames, earlyLoss: trials },
    batch,
  }) + '\n');
});
