/**
 * 逐关调难度（docs/02 第 6 节）：给一关试一组出题参数的增减，每组按 levels.json 的出题器重新摆题（只改关卡数据，规则代码不动；
 * 出题器只收有参考解的题，所以每个候选都过求解器），用随手玩机器人打 trials 局，打印通过率，按离目标的远近排序。
 * 只打印、不写文件；挑中的参数手工写进 levels.json 的 fixed，再 ./run.sh level-gen 起 止。
 *
 *   npx tsx tools/tuner/tune.ts level=13 target=0.5 dir=easier trials=80
 *   dir=easier 放松（多空位、少问号、少锁、开局走法多、少拆色）；dir=harder 收紧（反过来）
 *   rerolls=16：每组参数再换 0..16 串种子（reroll，同参数换摆法），离目标 tol 以内就停；参数优先不动
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LevelsConfig } from '../../assets/scripts/core/config';
import { generate } from '../../assets/scripts/core/flower/level';
import { playCasual } from '../../assets/scripts/core/flower/bot';
import type { FlowerLevel } from '../../assets/scripts/core/flower/types';

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/config');
const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(k + '='))?.slice(k.length + 1) ?? d;
const id = Number(arg('level', '13'));
const target = Number(arg('target', '0.5'));
const trials = Number(arg('trials', '80'));
const dir = arg('dir', 'easier');
const rerolls = Number(arg('rerolls', '0'));
const tol = Number(arg('tol', '0.06'));
/** 开局输（收不到 35% 就输）占比上限；超了的候选不算达标（docs/02 第 6 节体检同口径） */
const maxEarly = Number(arg('maxEarly', '1'));
const strong = arg('strong', '0') === '1';
/** skip0=1：不试「参数不动只换摆法」那一组（明显太松的关只换摆法降不下来，省时间） */
const skip0 = arg('skip0', '0') === '1';
// base=<路径>：从另一份 levels.json 的参数起调（例如改动前的备份），默认用当前的
const base = JSON.parse(readFileSync(arg('base', join(CONFIG, 'levels.json')), 'utf8')) as LevelsConfig;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fixed = Record<string, any>;
/** tier=N（N ≥ 2）：调这一关第 N 档自己的参数（levels.json 的 tiers[关][N]，必须是单独一份参数，不是 1） */
const tier = Number(arg('tier', '1'));
const tierTable = (base as unknown as { tiers?: Record<string, Record<string, Fixed | 1>> }).tiers ?? {};
const tierEntry = tier > 1 ? tierTable[String(id)]?.[String(tier)] : undefined;
if (tier > 1 && (tierEntry === undefined || tierEntry === 1)) {
  console.log(`第 ${id} 关第 ${tier} 档没有单独的参数（用默认题或更低一档），不调`);
  process.exit(0);
}
const fixed0: Fixed = tier > 1 ? { ...(tierEntry as Fixed) } : (base.fixed as Fixed[])[id - 1];
/** 把一组参数放回配置：默认题放 fixed，分档放 tiers */
function withParams(f: Fixed): LevelsConfig {
  if (tier > 1) return { ...base, tiers: { ...tierTable, [String(id)]: { ...tierTable[String(id)], [String(tier)]: f } } } as unknown as LevelsConfig;
  return { ...base, fixed: (base.fixed as Fixed[]).map((x, i) => (i === id - 1 ? f : x)) } as LevelsConfig;
}

/** 一组增减：键 → 加多少（lockSizes 随 locks 截短） */
type Delta = Record<string, number>;
const easier: Delta[] = [
  {}, { free: 1 }, { free: 2 }, { hidden: -1 }, { hidden: -2 }, { waveHidden: -2 }, { locks: -1 }, { legal: 2 }, { legal: 4 },
  { fullRopes: -1 }, { breaks: -2 }, { breaks: -4 }, { free: 1, legal: 2 }, { free: 1, hidden: -1 }, { locks: -1, free: 1 },
];
const harder: Delta[] = [
  {}, { free: -1 }, { free: -2 }, { hidden: 1 }, { hidden: 2 }, { waveHidden: 2 }, { legal: -2 }, { legal: -4 },
  { fullRopes: 1 }, { breaks: 2 }, { breaks: 4 }, { free: -1, hidden: 1 }, { free: -1, legal: -2 }, { cap: -1 }, { cap: -1, free: 1 },
];

function apply(d: Delta): Fixed | null {
  const f: Fixed = JSON.parse(JSON.stringify(fixed0));
  for (const [k, v] of Object.entries(d)) {
    if (f[k] === undefined && k !== 'legal' && k !== 'reroll') return null;
    f[k] = (f[k] ?? 0) + v;
    if (f[k] < 0) return null;
  }
  if (d.locks && Array.isArray(f.lockSizes)) f.lockSizes = f.lockSizes.slice(0, f.locks);
  if (f.cap < 3 || f.free < 1) return null;
  return f;
}

const rows: { d: Delta; rate: number; ref: number; f: Fixed }[] = [];
const list = dir === 'harder' ? harder : easier;
// 换种子时只配几组温和的参数：先不动参数，再各方向一小步
const gentle = rerolls > 0
  ? dir === 'harder'
    ? strong
      ? [{ free: -3 }, { free: -2, hidden: 1 }, { hidden: 2 }, { free: -1, hidden: 2 }, { free: -2, hidden: 2 },
        // 绑果子的关（docs/01 1.10）多一对混色绑结也是收紧的一步；没有 ties 的关 apply 返回 null、自动跳过
        { ties: 1, tieMixed: 1 }, { free: -1, ties: 1, tieMixed: 1 }, { free: -2, ties: 1, tieMixed: 1 }, { free: -2, hidden: 1, ties: 1, tieMixed: 1 }]
      : [{}, { free: -1 }, { hidden: 1 }, { free: -1, hidden: 1 }, { free: -2 }, { tieMixed: 1 }, { ties: 1, tieMixed: 1 }]
    : [{}, { hidden: -1 }, { waveHidden: -2 }, { breaks: -2 }]
  : list;
if (skip0) gentle.splice(0, gentle.findIndex((d) => Object.keys(d).length > 0));
search: for (const d0 of gentle) {
  for (let rr = 0; rr <= rerolls; rr++) {
    const d: Delta = rr ? { ...d0, reroll: rr } : d0;
    const f = apply(d);
    if (!f) continue;
    const cfg = withParams(f);
    let lv: FlowerLevel;
    try {
      lv = generate(cfg, id, tier).level;
    } catch {
      console.log(`第 ${id} 关 ${JSON.stringify(d)} 摆不出有解的题`);
      continue;
    }
    let win = 0, early = 0;
    for (let t = 0; t < trials; t++) {
      const r = playCasual(lv, 1000 + t);
      if (r.won) win++;
      else if (r.progress < 0.35) early++;
    }
    const ok = early / trials <= maxEarly;
    rows.push({ d, rate: ok ? win / trials : -1, ref: lv.ref.length, f });
    console.log(`第 ${id} 关 ${JSON.stringify(d).padEnd(36)} 随手玩 ${((100 * win) / trials).toFixed(0).padStart(3)}%  开局输 ${((100 * early) / trials).toFixed(0).padStart(3)}%  参考解 ${lv.ref.length} 步`);
    if (rerolls > 0 && ok && Math.abs(win / trials - target) <= tol) break search;
  }
}
rows.sort((a, b) => Math.abs(a.rate - target) - Math.abs(b.rate - target));
const best = rows[0];
if (best) console.log(`BEST ${id} ${JSON.stringify({ tier, delta: best.d, rate: best.rate, ref: best.ref, fixed: best.f })}`);
