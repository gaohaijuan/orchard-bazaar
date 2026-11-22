// 关卡校验（./run.sh level-verify [起] [止]）：每一关的题面文件都在、按参考解走一定能过（含降档变体）。CI 也跑。
// 题面由 ./run.sh level-gen 按 config/levels.json 生成（CLAUDE.md：进包的关卡必须可解）。
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { LevelsConfig } from '../../assets/scripts/core/config';
import { estimateSeconds, kindOf, paceLimit } from '../../assets/scripts/core/flower/level';
import * as Rules from '../../assets/scripts/core/flower/rules';
import { GameState, Status } from '../../assets/scripts/core/flower/rules';
import type { FlowerLevel } from '../../assets/scripts/core/flower/types';

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/config');
const cfg = JSON.parse(readFileSync(join(CONFIG, 'levels.json'), 'utf8')) as LevelsConfig;
const [from = 1, to = cfg.total] = process.argv.slice(2).map(Number);

/** 按参考解走一遍，过了返回 ''，没过返回原因 */
export function replay(lv: FlowerLevel, extra: number): string {
  const s = GameState.fromLevel(lv, extra);
  for (let i = 0; i < lv.ref.length; i++) {
    const [a, b, c] = lv.ref[i];
    if (Rules.move(s, a, b, c).length === 0) return `第 ${i + 1} 步走不了`;
  }
  return s.status === Status.WON ? '' : `走完参考解还差 ${s.target - s.done} 盆`;
}

let bad = 0;
const slow: string[] = [];
const t0 = Date.now();
for (let id = from; id <= to; id++) {
  const file = join(CONFIG, 'levels', `level_${String(id).padStart(4, '0')}.json`);
  if (!existsSync(file)) {
    bad++;
    console.log(`✗ 第 ${id} 关没有题面文件（./run.sh level-gen ${id} ${id}）`);
    continue;
  }
  const lv = JSON.parse(readFileSync(file, 'utf8')) as FlowerLevel;
  if (lv.id !== id || lv.kind !== kindOf(cfg, id)) {
    bad++;
    console.log(`✗ 第 ${id} 关题面的关号或类型和 levels.json 对不上（重新生成）`);
  }
  for (let extra = 0; extra <= cfg.easeRopesMax; extra++) {
    const why = replay(lv, extra);
    if (why) {
      bad++;
      console.log(`✗ 第 ${id} 关（多 ${extra} 根白绳）参考解没过：${why}`);
    }
  }
  const sec = estimateSeconds(cfg, lv);
  if (sec > paceLimit(cfg, lv.kind)) slow.push(`第 ${id} 关（${lv.kind}）约 ${Math.round(sec)} 秒，上限 ${paceLimit(cfg, lv.kind)}`);
}
// 单局太长不拦 CI，只提示（docs/02 第 5 节）
if (slow.length > 0) console.log(`! ${slow.length} 关超过时长上限：\n  ${slow.join('\n  ')}`);
if (bad > 0) {
  console.error(`✗ ${bad} 处有问题`);
  process.exit(1);
}
console.log(`✓ 第 ${from}–${to} 关（含降档变体）都能过（${Date.now() - t0} 毫秒）`);
