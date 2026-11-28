// 出题（./run.sh level-gen [起] [止]）：按 config/levels.json 的参数生成题面，写成 config/levels/level_XXXX.json。
// 每关的种子是关卡号，同一份参数每次生成一样；改了参数只重新生成受影响的那一段（docs/02 5.7），结果要提交。
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { LevelsConfig } from '../../assets/scripts/core/config';
import { estimateSeconds, generate, levelFileName, paramsFor } from '../../assets/scripts/core/flower/level';
import { writeOrderDoc } from './orders';

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), '../../assets/resources/config');
const OUT = join(CONFIG, 'levels');
const cfg = JSON.parse(readFileSync(join(CONFIG, 'levels.json'), 'utf8')) as LevelsConfig;
const [from = 1, to = cfg.total] = process.argv.slice(2).map(Number);
if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
let variants = 0;
for (let id = from; id <= to; id++) {
  // 这一关旧的分档题先删掉（档位表改了以后不留残的）
  const stem = levelFileName(id);
  for (const f of readdirSync(OUT)) if (f.startsWith(`${stem}_t`) && f.endsWith('.json')) rmSync(join(OUT, f));
  // 默认题，再出 levels.json 的 tiers 里单独有参数的那几档（docs/01 2.4）
  const tiers = Object.entries(cfg.tiers?.[String(id)] ?? {})
    .filter(([, v]) => v !== 1)
    .map(([k]) => Number(k));
  for (const tier of [1, ...tiers]) {
    const t1 = Date.now();
    const p = paramsFor(cfg, id, tier);
    const r = generate(cfg, id, tier);
    const lv = r.level;
    writeFileSync(join(OUT, `${levelFileName(id, tier)}.json`), JSON.stringify(lv) + '\n');
    if (tier > 1) variants++;
    const hid = lv.ropes.reduce((a, x) => a + (x.hid?.length ?? 0), 0);
    const locks = lv.ropes.filter((x) => x.lock !== undefined).length;
    console.log(
      `第 ${String(id).padStart(2)} 关${tier > 1 ? ` 第 ${tier} 档` : ''} ${lv.kind.padEnd(6)} 绳 ${p.ropes} 容量 ${p.cap} 色 ${lv.colors} 盆 ${lv.target} 空 ${p.free} 问号 ${hid} 锁 ${locks}` +
        ` | 参考解 ${lv.ref.length} 步 ≈${Math.round(estimateSeconds(cfg, lv))} 秒，试 ${r.tries} 次，搜 ${r.nodes} 局面，${Date.now() - t1} 毫秒`,
    );
  }
}
console.log(`✓ 第 ${from}–${to} 关（另有分档题 ${variants} 套）写到 ${OUT}（${Date.now() - t0} 毫秒）`);
console.log(`✓ docs/campaign-flower-order.md 重写了 ${writeOrderDoc()} 关`);
