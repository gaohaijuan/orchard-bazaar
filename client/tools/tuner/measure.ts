/**
 * 量现有题面文件的随手玩通过率（不改参数、不写文件）：调难度前先量一遍，看哪些关偏离目标（docs/02 第 6 节）。
 *   npx tsx tools/tuner/measure.ts 191 220 [trials=100]
 * 每关一行：第几关、角色（learn / normal / hard / wall）、随手玩、开局输、目标。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playCasual } from '../../assets/scripts/core/flower/bot';
import type { FlowerLevel } from '../../assets/scripts/core/flower/types';
import { levelFileName } from '../../assets/scripts/core/flower/level';

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/config');
const nums = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const [from, to = from] = nums;
const trials = Number(process.argv.find((a) => a.startsWith('trials='))?.slice(7) ?? 100);
for (let id = from; id <= to; id++) {
  const lv = JSON.parse(readFileSync(join(CONFIG, 'levels', levelFileName(id, 1) + '.json'), 'utf8')) as FlowerLevel;
  let win = 0, early = 0;
  for (let t = 0; t < trials; t++) {
    const r = playCasual(lv, 1000 + t);
    if (r.won) win++;
    else if (r.progress < 0.35) early++;
  }
  console.log(`${id} ${lv.kind ?? ''} 随手玩 ${Math.round((100 * win) / trials)}% 开局输 ${Math.round((100 * early) / trials)}%`);
}
