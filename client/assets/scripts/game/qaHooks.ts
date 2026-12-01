// 本机测试的调试接口（基准 01 第 5.2 节「本机测试的标准做法」，2026-12-02）：252 上用 Playwright 经 CDP 调，
// 跳任意页面、跳任意关、动画加速、直接发奖励，不靠一下一下点按钮。只在调试构建、网址带 ?debug=1 时挂到 globalThis.gsQA
import { director } from 'cc';
import * as Lives from '../core/meta/lives';
import * as Skills from '../core/meta/skills';
import * as Wheel from '../core/meta/wheel';
import { App } from '../services/app';
import { now } from '../services/clock';
import { ui } from '../ui/shell';
import * as Flow from './flow';

/** 一次发的奖励：金币、命、无限命秒数、道具（id → 个数）、转盘次数、收藏卡（id → 张数） */
export interface QaGrant {
  coins?: number;
  lives?: number;
  unlimited?: number;
  tools?: Record<string, number>;
  spins?: number;
  cards?: Record<string, number>;
}

/** state() 返回的东西 */
export interface QaState {
  page: string;
  level: number;
  coins: number;
  lives: number;
  tools: Record<string, number>;
  tier: number;
}

export const qa = {
  /** 打开某一页（home、shop、map、levels、tasks、daily、wheel、collect、lab、game…），arg 照该页的参数 */
  page(name: string, arg?: unknown): string {
    ui.go(name, arg);
    return ui.pageName;
  },
  /** 直接进第 id 关；variant 是分档题（1–5，或阳光盆改编，见调试页） */
  level(id: number, variant?: number): number {
    Flow.startLevel(id, variant);
    return id;
  },
  /** 动画、计时器整体加速 k 倍（0.1–10，1 = 正常）；局内逻辑按事件走，不受影响 */
  speed(k = 1): number {
    const v = Math.min(10, Math.max(0.1, k));
    director.getScheduler().setTimeScale(v);
    return v;
  },
  /** 直接发奖励，写存档、刷新当前页；返回发完后的余额 */
  grant(g: QaGrant): QaState {
    const s = App.save.data;
    const eco = App.config.eco;
    if (g.coins) s.coins = Math.max(0, s.coins + Math.trunc(g.coins));
    if (g.lives) Lives.add(s, eco, Math.trunc(g.lives), now());
    if (g.unlimited) Lives.grantUnlimited(s, Math.trunc(g.unlimited), now());
    for (const [id, n] of Object.entries(g.tools ?? {})) Skills.add(s, id, Math.trunc(n));
    if (g.spins) Wheel.addSpins(s, Math.trunc(g.spins));
    for (const [id, n] of Object.entries(g.cards ?? {})) s.cards[id] = (s.cards[id] ?? 0) + Math.trunc(n);
    App.save.write();
    ui.refresh();
    return qa.state();
  },
  /** 现在在哪一页、进度、余额（核对用） */
  state(): QaState {
    const s = App.save.data;
    return { page: ui.pageName, level: s.level, coins: s.coins, lives: Lives.count(s, App.config.eco, now()), tools: { ...s.tools }, tier: s.tier.lv };
  },
};
