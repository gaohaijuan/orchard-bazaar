// 特殊挑战题库（docs/01 4.16）：./run.sh level-gen special 按 config/special.json 出题，写 config/special/sc_XXXX.json；
// ./run.sh level-verify 最后也跑这里的 verify（每题都在、参考解能过）。题面格式同主线关卡。
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { EconomyConfig, LevelParams, LevelsConfig } from '../../assets/scripts/core/config';
import { generate } from '../../assets/scripts/core/flower/level';
import * as Rules from '../../assets/scripts/core/flower/rules';
import { GameState, Status } from '../../assets/scripts/core/flower/rules';
import type { FlowerLevel } from '../../assets/scripts/core/flower/types';

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/config');
const OUT = join(CONFIG, 'special');
const levels = JSON.parse(readFileSync(join(CONFIG, 'levels.json'), 'utf8')) as LevelsConfig;
const eco = JSON.parse(readFileSync(join(CONFIG, 'economy.json'), 'utf8')) as EconomyConfig;
const bank = (JSON.parse(readFileSync(join(CONFIG, 'special.json'), 'utf8')) as { levels: LevelParams[] }).levels;

export function fileOf(n: number): string {
  return join(OUT, `sc_${String(n).padStart(4, '0')}.json`);
}

/** 题库出题用的配置：出题参数换成题库的，不分难关、不分档 */
function bankConfig(): LevelsConfig {
  return { ...levels, fixed: bank, tiers: undefined, hardEvery: 0, bossEvery: 0, total: bank.length };
}

function gen(): void {
  if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
  const cfg = bankConfig();
  const t0 = Date.now();
  for (const p of bank) {
    const t1 = Date.now();
    const r = generate(cfg, p.id);
    writeFileSync(fileOf(p.id), JSON.stringify(r.level) + '\n');
    const tags = [p.swap && '互换', p.ice && `冰 ${p.ice}`, p.frozenPots && `冰盆 ${p.frozenPots}`, p.capVary && `容量差 ${p.capVary}`, p.rows === 2 && '双排'].filter(Boolean).join(' ');
    console.log(`挑战 ${String(p.id).padStart(2)} 绳 ${p.ropes} 盆 ${p.target} ${tags} | 参考解 ${r.level.ref.length} 步，试 ${r.tries} 次，${Date.now() - t1} 毫秒`);
  }
  console.log(`✓ 特殊挑战 ${bank.length} 题写到 ${OUT}（${Date.now() - t0} 毫秒）`);
}

function verify(): void {
  let bad = 0;
  const want = eco.special?.bank ?? 0;
  if (bank.length < want) {
    bad++;
    console.log(`✗ economy.json 的 special.bank 是 ${want}，special.json 只有 ${bank.length} 题`);
  }
  for (let n = 1; n <= want; n++) {
    const f = fileOf(n);
    if (!existsSync(f)) {
      bad++;
      console.log(`✗ 特殊挑战第 ${n} 题没有题面文件（./run.sh level-gen special）`);
      continue;
    }
    const lv = JSON.parse(readFileSync(f, 'utf8')) as FlowerLevel;
    const s = GameState.fromLevel(lv);
    for (const [a, b, c] of lv.ref) if (Rules.move(s, a, b, c).length === 0) break;
    if (s.status !== Status.WON) {
      bad++;
      console.log(`✗ 特殊挑战第 ${n} 题参考解没过`);
    }
  }
  if (bad > 0) {
    console.error(`✗ 特殊挑战 ${bad} 处有问题`);
    process.exit(1);
  }
  console.log(`✓ 特殊挑战 ${want} 题都能过`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv[2] === 'gen') gen();
  else verify();
}
