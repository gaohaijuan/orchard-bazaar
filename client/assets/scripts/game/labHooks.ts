// 游戏接难度调试页（底座 devtools/，docs/10 第 9 节）要给的东西：整体三档改什么、怎么试玩和演示、作弊按钮。
// 整体三档（底座的白绳加减、连击窗口）这个游戏不用；单关能挑分档题（1–5 档、阳光盆改编）、看路线、机器人打一关或从这关连打
import { SUN_VARIANT, sunLevels, variantFor } from '../core/flower/level';
import * as Lives from '../core/meta/lives';
import type { LabHooks } from '../devtools/labPage';
import { App } from '../services/app';
import { now } from '../services/clock';
import { ui } from '../ui/shell';
import * as Flow from './flow';

/** 整体三档这个游戏不用（调试页不出那一排）；以前存下来的档也不再改连击窗口 */
export function applyTier(_tier: number): void {}

/** 整体三档不用：开局不因调试页多给白绳 */
export function labRopes(): number {
  return 0;
}

export const labHooks: LabHooks = {
  progress: () => App.save.data.level,
  levelCount: () => App.config.levelCount,
  play: (id, variant) => {
    const s = App.save.data;
    // 还没打到的关先把进度设过去，不然结算不认
    if (id > s.level) {
      s.level = id;
      App.save.write();
    }
    Flow.startLevel(id, variant);
  },
  demo: (id, kind, variant) => Flow.startDemo(id, kind, variant),
  // 这一关有哪几档题（docs/01 2.4 的玩家分档、2.5 的阳光盆改编）：第 1 档是默认题
  variants: (id) => {
    const cfg = App.config.levels;
    const out = [{ label: '1档', variant: 1 }];
    for (let k = 2; k <= 5; k++) if (variantFor(cfg, id, k) === k) out.push({ label: `${k}档`, variant: k });
    if (sunLevels(cfg).includes(id)) out.push({ label: '阳光盆', variant: SUN_VARIANT });
    return out;
  },
  auto: (id) => {
    const s = App.save.data;
    if (id > s.level) {
      s.level = id;
      App.save.write();
    }
    Flow.startAuto(id);
  },
  // 整体三档（白绳加减、连击窗口）这个游戏不用：不给 tierNote，页面不出那一排
  // 作弊按钮只在开发版出：上架包里谁碰巧打开了测试模式也刷不了金币、生命、进度
  devBuild: () => App.platform.isDevBuild(),
  extras: [
    {
      label: '金币 +1000',
      devOnly: true,
      run: () => {
        App.save.data.coins += 1000;
        App.save.write();
        ui.refresh();
        ui.toast('金币 +1000');
      },
    },
    {
      label: '生命补满',
      devOnly: true,
      run: () => {
        Lives.add(App.save.data, App.config.eco, App.config.eco.lives.max, now());
        App.save.write();
        ui.toast('生命已补满');
      },
    },
    {
      label: '进度到这关',
      devOnly: true,
      run: (id) => {
        App.save.data.level = id;
        App.save.write();
        ui.toast(`进度已设到第 ${id} 关`);
      },
    },
  ],
};
