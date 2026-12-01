/**
 * 随手玩机器人参数扫描（docs/02 第 6 节：用红米真玩结果校机器人）。
 * 对指定关卡按参数网格各打 trials 局，打印每组参数的通过率和平均收成进度。
 *
 *   npx tsx tools/tuner/sweep.ts only=13,53 trials=200 err=0.1,0.2,0.3 depth=6,10,14 width=4,6,10
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { levelFileName } from '../../assets/scripts/core/flower/level';
import { CASUAL, playCasual } from '../../assets/scripts/core/flower/bot';
import type { FlowerLevel } from '../../assets/scripts/core/flower/types';

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/config');
const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(k + '='))?.slice(k.length + 1) ?? d;
const nums = (k: string, d: string) => arg(k, d).split(',').map(Number);

const only = nums('only', '13,53');
const trials = Number(arg('trials', '200'));
const levels: FlowerLevel[] = only.map((id) => JSON.parse(readFileSync(join(CONFIG, 'levels', levelFileName(id) + '.json'), 'utf8')));

for (const err of nums('err', String(CASUAL.err)))
  for (const planDepth of nums('depth', String(CASUAL.planDepth)))
    for (const planWidth of nums('width', String(CASUAL.planWidth))) {
      const p = { ...CASUAL, err, planDepth, planWidth };
      const cells = levels.map((lv) => {
        let win = 0, prog = 0;
        for (let t = 0; t < trials; t++) {
          const r = playCasual(lv, 1000 + t, p);
          if (r.won) win++;
          prog += r.progress;
        }
        return `${lv.id}:${((100 * win) / trials).toFixed(0).padStart(3)}% 进度${((100 * prog) / trials).toFixed(0).padStart(3)}%`;
      });
      console.log(`err=${err} depth=${planDepth} width=${planWidth}  ${cells.join('  ')}`);
    }
