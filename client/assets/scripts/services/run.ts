// 正在打的主线关的现场（docs/01 4.2「中途关掉 App」）：走过步后每一步都写一份，App 被杀、系统回收后下次启动能接着打，不扣命。
// 和存档分开放（键 run）：每步都写，存档本身不用跟着整份重写。正常结束（过关、失败、主动离开）时清掉。
import type { SavedState } from '../core/flower/rules';
import type { ComboSave } from '../core/meta/combo';
import { App } from './app';

/** 试玩模式（存档也另放）用另一个键 */
const key = (): string => (App.flags?.boost ? 'run_trial' : 'run');
/** 撤销最多带几步回来（每步一整份局面，再多存储就大了） */
export const RUN_UNDO = 10;

export interface RunSave {
  v: 1;
  /** 关卡号、题面文件的档（variantFor 的结果，续局按同一份题读换绳表） */
  level: number;
  variant: number;
  state: SavedState;
  undo: SavedState[];
  used: Record<string, number>;
  freebies: number;
  extras: number;
  steps: number;
  /** 连击（连击金币、最高连击、送没送过卡）；旧现场没有 = 从 0 算 */
  combo?: ComboSave;
  /** 还没走第一步、只用了道具（比如先加了绳）：道具已经扣了，被关掉后要能接着打；存档里没有 playing（不算开局，不扣命） */
  fresh?: boolean;
  /** 局内时钟（秒，IQ 分的用时、连击窗口按它算）：只记打过的时间，App 关着的时间不算 */
  clock?: number;
}

export function readRun(): RunSave | null {
  try {
    const text = App.platform.loadData(key());
    if (!text) return null;
    const r = JSON.parse(text) as RunSave;
    return r && r.v === 1 && typeof r.level === 'number' && r.state ? r : null;
  } catch {
    return null;
  }
}

/** 写过几次现场（clearRunLater 用它认出「清的时候已经是新的一局了」） */
let runWrites = 0;

export function writeRun(r: RunSave): void {
  runWrites++;
  try {
    App.platform.saveData(key(), JSON.stringify(r));
  } catch (e) {
    // 写不进去（存储满了）：这一局照常打，只是被杀后不能续
    console.warn('续局现场写不进去', e);
  }
}

/**
 * 启动时有一局能续：存档说有一局没打完（playing）而且现场对得上；或者现场是 fresh（没走步、只用了道具，
 * 存档没有 playing）
 */
export function pendingRun(): RunSave | null {
  const lv = App.save.data.playing;
  const r = readRun();
  if (!r) return null;
  if (lv) return r.level === lv ? r : null;
  return r.fresh ? r : null;
}

export function clearRun(): void {
  try {
    App.platform.saveData(key(), '');
  } catch {
    // 清不掉也没关系：启动时按存档的 playing 核对，对不上就不用
  }
}

/**
 * 一局结束：等存档写成功（结算和 playing = 0 都落了地）再清现场。主档写失败后马上重启，存档还说在打这一关、
 * 现场没了就会被当成中途离开扣命、通关作废；现场还在就能接着打（复查 issue #3）。
 * 等的时候又开了新的一局、写了新现场，就不清了（清的是旧的）
 */
export function clearRunLater(): void {
  const at = runWrites;
  App.save.afterWrite(() => {
    if (runWrites === at) clearRun();
  });
}
