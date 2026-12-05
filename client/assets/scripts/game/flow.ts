// 局内流程（底座）：开局说明、第一步、技能、暂停 / 离开、复活 / 失败、过关结算。
// 界面只调这里，这里调 core；存档在关键节点立即写。换玩法时只改标了「玩法」的几处（技能效果、失败原因、任务计数）。
import { Node, Sprite, UITransform, Vec3, tween } from 'cc';
import * as Album from '../core/meta/album';
import * as Cards from '../core/meta/cards';
import * as Daily from '../core/meta/daily';
import * as DailyChallenge from '../core/meta/dailyChallenge';
import * as LevelChest from '../core/meta/levelChest';
import * as Stars from '../core/meta/stars';
import * as Lives from '../core/meta/lives';
import * as Iq from '../core/meta/iq';
import * as Meta from '../core/meta/meta';
import * as Special from '../core/meta/special';
import * as PlayerData from '../core/meta/playerData';
import type { CardResult } from '../core/meta/save';
import * as Settle from '../core/meta/settle';
import * as Skills from '../core/meta/skills';
import * as Tasks from '../core/meta/tasks';
import { LoseReason, Status } from '../core/flower/rules';
import type { GameState } from '../core/flower/rules';
import { tipArt } from './tipArt';
import * as Rules from '../core/flower/rules';
import * as Endless from '../core/flower/endless';
import { estimateSeconds } from '../core/flower/level';
import { Rng } from '../core/rng/rng';
import { App } from '../services/app';
import { clearRunLater, pendingRun } from '../services/run';
import { playMusic, sfx } from '../services/audio';
import { adNow, now, today } from '../services/clock';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { COLOR, at, button, hex, img, onTap, resizeSlice, slice, text, textWidth } from '../ui/kit';
import { closeAllPopups, openPopup, popupCount } from '../ui/popup';
import { agePopup, confirmLeave, giftPopup, livesPopup, offerAd, prizeItems, revealCards, rewardGranted, rewardPopup, settingsPopup, skillName, spend, watchAd } from '../ui/popups';
import { ui } from '../ui/shell';
import * as TestMode from '../devtools/testMode';
import type { GamePage } from './gameView';
import { levelKind } from './levelKind';

const rng = new Rng(Date.now() >>> 0);

/** 局内送出的卡（连击）：当场提示，结算时翻 */
const pendingCards: CardResult[] = [];

// ---------------------------------------------------------------- 开始

/** 从主页 / 选关开始一关：生命不够弹生命弹窗（docs/01） */
/** 主线关（不是每日挑战、特殊挑战、演示）：扣命、记失败、动档位只算主线 */
function isMain(g: GamePage): boolean {
  return !g.arg.daily && !g.arg.special && !g.arg.demo && !g.arg.endless;
}

/**
 * 统计（docs/05 第 7 节）：记一条这一局的事件，带上哪种玩法、哪一关。level_name 是 Analytics 推荐事件 level_start / level_end 的参数：
 * 主线是关号，特殊挑战是 special_题号，每日挑战、无尽就是 daily / endless（level 是玩家的主线进度）。
 * 演示、机器人代打、测试模式（上架包里自己试关、跳关）不记，不混进正式的关卡漏斗
 */
function trackRun(g: GamePage, event: string, extra: Record<string, string | number | boolean> = {}): void {
  if (g.arg.demo || App.flags.autoplay || TestMode.isOn()) return;
  const mode = g.arg.daily ? 'daily' : g.arg.special ? 'special' : g.arg.endless ? 'endless' : 'main';
  const name = mode === 'main' ? String(g.arg.level) : mode === 'special' ? `special_${g.arg.special}` : mode;
  App.platform.track(event, { level_name: name, level: g.arg.level, mode, ...extra });
}

/** 主页「无尽」入口（docs/01 4.17）：不要生命，随时能开 */
export function startEndless(): void {
  pendingCards.length = 0;
  ui.go('game', { level: App.save.data.level, endless: true });
}

/** 计时无尽这一局结束（时间到、走不动了放弃、中途离开）：按收了几盆发金币、记最好成绩，弹结算（再来一局 / 回主页） */
function endlessEnd(g: GamePage): void {
  if (g.endlessSettled) return;
  g.endlessSettled = true;
  g.ended = true;
  g.paused = true;
  endRun(g);
  closeAllPopups();
  const s = App.save.data;
  const r = Endless.settle(s, App.config.eco, g.s.done);
  App.save.write();
  sfx('win');
  // 结算广告（economy.json 的 finishAd，和难关一样）：收了盆、拉得到广告才有，看广告前先抽好奖励写在按钮上
  const eco = App.config.eco;
  // 要这一局收满 endless.adMinPots 盆、今天还没看满 adDaily 次（Endless.adOk）：中途离开收 1 盆就看广告拿大奖的路堵上
  const prize = Endless.adOk(s, eco, g.s.done, today()) && offerAd('rv_finish') ? Settle.drawFinishAd(eco, 'endless', Skills.unlockedIds(eco, s.level), new Rng(Date.now() >>> 0)) : null;
  const dy = prize ? 55 : 0;
  const p = openPopup({ w: 600, h: 640 + dy * 2, title: tr('ENDLESS_OVER'), noClose: true });
  const pots = text(p.body, tr('ENDLESS_POTS', g.s.done), 56);
  at(pots.node, 0, 200 + dy);
  const coin = img(p.body, 'icon/coin', 64, 64, 'coin');
  const got = text(p.body, `+${r.coins}`, 48);
  at(coin, -50, 100 + dy);
  at(got.node, 30, 100 + dy);
  const best = text(p.body, tr('ENDLESS_BEST', r.best) + (r.newBest ? `  ${tr('RESULT_IQ_BEST')}` : ''), 32);
  at(best.node, 0, 20 + dy);
  if (prize) {
    const ad = button(p.body, {
      color: 'yellow',
      w: 420,
      h: 92,
      icon: 'kit/ic_video',
      fontSize: 32,
      label: prize.kind === 'coins' ? tr('FINISH_AD_COINS', prize.amount) : tr('FINISH_AD_SKILL', skillName(prize.id ?? ''), prize.amount),
      onTap: async () => {
        if (!ad.enabled || !(await watchAd('rv_finish'))) return;
        Settle.grantFinishAd(s, prize);
        Endless.noteAd(s, today());
        App.save.write();
        rewardGranted('rv_finish');
        ad.setEnabled(false);
        if (prize.kind === 'coins') fx.countUp(got, r.coins, r.coins + prize.amount, 0.5, (v) => `+${v}`);
        else ui.toast(tr('FINISH_AD_GOT', skillName(prize.id ?? ''), prize.amount));
        sfx('coins');
      },
    });
    at(ad.node, 0, -102 + dy);
  }
  const again = button(p.body, { color: 'green', w: 420, h: 104, label: tr('ENDLESS_AGAIN'), onTap: () => (p.close(), startEndless()) });
  at(again.node, 0, -110 - dy);
  const home = button(p.body, { color: 'blue', w: 380, h: 88, fontSize: 34, label: tr('H_TO_HOME'), onTap: () => (p.close(), ui.go('home')) });
  at(home.node, 0, -220 - dy);
}

/** 主页「挑战」入口（docs/01 4.16）：有机会就开打题库的下一题，没有就提示过了第几关再来 */
export function startSpecial(): void {
  const s = App.save.data;
  const eco = App.config.eco;
  if (Special.available(s, eco) <= 0) {
    ui.toast(tr('SPECIAL_WAIT', Special.nextAt(s, eco)));
    return;
  }
  pendingCards.length = 0;
  ui.go('game', { level: s.level, special: Special.nextIndex(s, eco) });
}

export function startLevel(level: number, variant?: number): void {
  const s = App.save.data;
  // 第一次要用到广告之前问年龄（第 1 关不问：先让玩家玩上；docs/06 第 4 节）
  // 兜底：没在结算前答过（比如过关后强退）就在开下一关前问
  if (level >= 2 && App.platform.needsAge()) {
    agePopup(() => startLevel(level, variant));
    return;
  }
  // 关卡不循环：全部通关以后不再进关，提示新关卡敬请期待（docs/01 4.12）
  if (Meta.allCleared(level, App.config.levelCount)) {
    ui.toast(tr('UI_ALL_CLEAR_TIP'));
    return;
  }
  if (!Lives.canStart(s, App.config.eco, level, now())) {
    livesPopup();
    return;
  }
  pendingCards.length = 0;
  ui.go('game', variant === undefined ? { level } : { level, variant });
}

/**
 * 主页：上次 App 被关掉时有一局主线没打完（services/run.ts 存着现场，docs/01 4.2）。弹窗问接着打（不扣命）还是放弃（按中途离开算）。
 * 弹了返回 true
 */
export function offerResume(): boolean {
  const run = pendingRun();
  if (!run || popupCount() > 0) return false;
  const s = App.save.data;
  const eco = App.config.eco;
  // fresh（只用了道具、没走步）的现场不算开局，放弃不扣命
  const costs = !run.fresh && Lives.enabled(eco) && run.level > eco.lives.freeUntilLevel && !Lives.isUnlimited(s, now());
  const p = openPopup({ w: 600, h: costs ? 500 : 460, title: tr('RESUME_TITLE'), noClose: true });
  const line = text(p.body, tr('RESUME_LINE', run.level), 34, { width: 520 });
  at(line.node, 0, costs ? 120 : 100);
  const keep = button(p.body, {
    color: 'green',
    w: 440,
    h: 100,
    label: tr('H_KEEP_PLAYING'),
    fontSize: 40,
    onTap: () => {
      p.close();
      pendingCards.length = 0;
      ui.go('game', { level: run.level, resume: true });
    },
  });
  at(keep.node, 0, costs ? -10 : -30);
  const quit = button(p.body, {
    color: 'blue',
    w: 440,
    h: 88,
    label: tr('H_GIVE_UP'),
    fontSize: 34,
    onTap: () => {
      p.close();
      Meta.settleAbandoned(s, eco, now());
      // 先让主档写成离开结算，写成了再清续局现场（issue #7）：主档写失败时现场留着，马上重启还能接着打、不会被当成中途离开再扣一次；
      // 存档层会提示「保存失败」并在后台每隔几秒重写，写成了才清
      clearRunLater();
      App.save.write();
      ui.refresh();
    },
  });
  at(quit.node, 0, costs ? -122 : -142);
  if (costs) at(text(p.body, tr('LIFE_MINUS'), 28, { color: COLOR.red }).node, 0, -196);
  return true;
}

/** 难度调试页：电脑按参考解替玩家打一遍（能打完就证明这一关一定过得去）。不记成绩、不扣命，打完回调试页。调试用，字直接写 */
/** 调试页的演示：route 电脑按参考解打（一定能过）、bot 机器人按提示打一局；variant 指定打哪一档的题 */
export function startDemo(level: number, kind: 'route' | 'bot' = 'route', variant?: number): void {
  pendingCards.length = 0;
  ui.go('game', { level, demo: kind, variant });
}

/** 调试页「从这关连打」：机器人按提示一关接一关打到最后一关（同 ./run.sh auto；暂停回主页就停） */
export function startAuto(level: number): void {
  App.flags.autoplay = true;
  App.flags.autoTo = 0;
  autoStart(level);
}

/** 演示打完（过了、卡住）：回调试页。画面上不出字（直播录屏用，不能露出是电脑在打），结果只记进控制台 */
function demoDone(g: GamePage, msg: string): void {
  g.ended = true;
  pendingCards.length = 0;
  closeAllPopups();
  console.info(`[演示] 第 ${g.arg.level} 关：${msg}`);
  ui.go('lab');
}

export function demoStuck(g: GamePage): void {
  if (g.arg.demo === 'bot') demoDone(g, `机器人打了 ${g.demoStep} 步没过（按提示绕不出来），这关对随手玩的人偏难`);
  else demoDone(g, `演示第 ${g.demoStep} 步点不下去（参考解和局面对不上），截图告诉开发`);
}

/**
 * 进每日挑战。pay 不给 = 当天的免费次（第一步有效操作时才记）；ad / coins = 重试，关卡读出来了才记账（payDaily）。
 * 挑战日在这里定好带进局里，过了零点也按这一天结算
 */
export function startDaily(pay?: 'ad' | 'coins'): void {
  pendingCards.length = 0;
  const s = App.save.data;
  const eco = App.config.eco;
  const day = today();
  // 昨天的重试页开着过了零点：今天的第一局本来免费，不扣金币、不算看广告的那次
  if (pay && DailyChallenge.canStartFree(s, day)) pay = undefined;
  const level = DailyChallenge.levelFor(day, s.level, eco.dailyChallenge.levelStep, App.config.levelCount);
  ui.go('game', { level, daily: true, day, pay });
}

/** 这局每日挑战算哪一天 */
export function dailyDay(g: GamePage): number {
  return g.arg.day ?? today();
}

/** 关卡读出来以后记每日挑战重试的账。记不上（金币不够了、这天已经过了）回挑战页，返回 false */
export function payDaily(g: GamePage): boolean {
  if (!g.arg.daily || !g.arg.pay) return true;
  const s = App.save.data;
  const day = dailyDay(g);
  if (!DailyChallenge.enter(s, App.config.eco, day, g.arg.pay)) {
    ui.go('daily');
    return false;
  }
  App.save.write();
  return true;
}

export function onLevelStart(g: GamePage): void {
  playMusic();
  const s = App.save.data;
  // 演示、代打：画面上不出「电脑在打」之类的字（直播录屏用）；难关横幅照常出，和真人玩一样
  if (g.arg.demo) {
    g.showIntro();
    return;
  }
  if (App.flags.autoplay && !g.arg.daily) {
    g.showIntro();
    return;
  }
  // 续局（App 被关掉后接着打）也记一次开始，resumed 区分
  // coins：开局时手里的金币（看经济够不够用，docs/05 第 7 节）
  trackRun(g, 'level_start', { resumed: g.moved, coins: s.coins });
  if (g.arg.daily || g.arg.endless) return; // 每日挑战、无尽不出说明、提示和技能教学
  const lvl = g.arg.level;
  const tips: string[] = [];
  g.tutor = '';
  if (g.arg.special) {
    // 特殊挑战：这题用到的新玩法，第一次碰到时各弹一次说明（TIP_SWAP / TIP_ICE / TIP_CAP / TIP_ROWS）；没有技能教学
    for (const m of Rules.mechanics(g.s)) tips.push(`TIP_${m.toUpperCase()}`);
  } else {
    // 这一关要弹的说明（game_ui.json 的 tips：关卡号 → 文案键，逗号隔开）
    const extra = App.config.ui.tips[String(lvl)];
    if (extra) for (const key of extra.split(',')) tips.push(key);
    // 阳光盆改编题（docs/01 2.5）这类题面里带的特殊玩法：第一次碰到也弹说明
    for (const m of Rules.mechanics(g.s)) tips.push(`TIP_${m.toUpperCase()}`);
    // 已解锁、还没教过的技能：不弹窗，等合适的时候压暗全屏强制教（checkTutorial；救场型的等快卡住，docs/01 4.3）。
    // 解锁关没碰上快卡住的，以后哪关碰上再教；同时有几样没教的，先教先解锁的
    for (const id of Skills.ids(App.config.eco)) {
      if (!g.tutor && Skills.isUnlocked(App.config.eco, id, lvl) && !PlayerData.tipSeen(s, `skill_${id}`)) g.tutor = id;
    }
  }
  const show = (i: number) => {
    const key = tips[i];
    // 说明都看完了：难关、超难关出开局横幅
    if (key === undefined) return g.showIntro();
    if (PlayerData.tipSeen(s, key)) return show(i + 1);
    g.paused = true;
    // 点了「知道了」才记看过（issue #22）：没确认就退出，重进还会弹
    tipPopup(key, (confirmed) => {
      if (confirmed) {
        PlayerData.markTip(s, key);
        App.save.write();
      }
      g.paused = false;
      show(i + 1);
    });
  };
  // 新手保护期：在当前进度关输过再进，先送 1 个最对症的道具（docs/01 4.2b）；续局不送
  const gift = g.arg.special || g.moved ? null : Skills.retryGift(s, App.config.eco, lvl);
  if (gift) App.save.write();
  fx.delay(g.node, App.config.ui.tutorial.delay, () => {
    if (!gift) return show(0);
    g.paused = true;
    giftPopup([gift], 1, () => {
      g.paused = false;
      g.refreshSkills();
      show(0);
    }, 'RETRY_GIFT_TITLE', 'RETRY_GIFT_LINE');
  });
}

/** 一条说明：上面一张图（技能是技能图标，其它是 icon/tip_<键> 没有就用星星），下面一句话，「知道了」 */
function tipPopup(key: string, done: (confirmed: boolean) => void): void {
  const isSkill = key.startsWith('skill_');
  const id = key.slice(6);
  let confirmed = false;
  const p = openPopup({ w: 600, h: 580, title: tr('MECH_TITLE'), onClose: () => done(confirmed) });
  // 新玩法用场上的贴图拼一小块场地（game/tipArt.ts），道具用道具图标
  const art = isSkill ? null : tipArt(p.body, key);
  if (art) at(art, 0, 112);
  else {
    const icon = img(p.body, isSkill ? `icon/skill_${id}` : 'icon/star', 190, 190, 'icon');
    at(icon, 0, 110);
    fx.breathe(icon, 0.06, 1.2);
  }
  const msg = isSkill ? tr('UI_SKILL_TRY', skillName(id)) : tr(key);
  const l = text(p.body, msg, 32, { width: 520 });
  at(l.node, 0, -72);
  const ok = button(p.body, { color: 'green', w: 340, h: 96, label: tr('GOT_IT'), onTap: () => {
    confirmed = true;
    p.close();
  } });
  at(ok.node, 0, -202);
}

/** 新技能的强制教学：这一关第一次能用上它（有效果）时才开始 */
export function checkTutorial(g: GamePage): void {
  const id = g.tutor;
  if (!id || g.ended || g.paused || g.s.status !== Status.PLAYING || popupCount() > 0 || App.flags.autoplay || g.arg.demo) return;
  if ((g.used[id] ?? 0) > 0) {
    g.tutor = '';
    return;
  }
  if (hasEffect(g, id)) return;
  if (!g.tutorReady(id)) return;
  // 这里不记学完（issue #22）：要等道具真的生效（payFor，需要选目标的等命中）才记；中途退出下次再教
  g.startTutorial(id, () => {
    // 强制教学这一次不算进星级的道具数（docs/01）：不管当场扣还是算好才扣，都在扣的那一刻记成免费
    useSkill(g, id, true);
  });
}

/** 第一步有效操作：每日挑战的免费次这时才记（docs/01） */
export function onFirstMove(g: GamePage): void {
  const s = App.save.data;
  // 走过步了：记下正在打哪关，中途直接关掉 App 下次启动补扣命（docs/01 4.2）
  if (!g.arg.daily && !g.arg.demo && !g.arg.special && !g.arg.endless) {
    s.playing = g.arg.level;
    App.save.write();
    return;
  }
  if (!g.arg.daily) return;
  const day = dailyDay(g);
  if (DailyChallenge.isFree(s, day)) {
    DailyChallenge.enter(s, App.config.eco, day, 'free');
    App.save.write();
  }
}

// ---------------------------------------------------------------- 技能

/** 玩法：当前没有效果的技能不扣数量，返回提示的文案键；有效果返回 null */
export function hasEffect(g: GamePage, id: string): string | null {
  if (id === 'undo') return g.canUndo ? null : 'UI_UNDO_EMPTY';
  if (id === 'hint') return !Rules.hasMove(g.s) ? 'UI_HINT_EMPTY' : g.dead ? 'UI_DEAD_END' : null;
  if (id === 'fill') return Rules.fillTargets(g.s).length === 0 ? 'UI_FILL_EMPTY' : null;
  if (id === 'rope') return g.s.ropeAdded ? 'UI_ROPE_EMPTY' : null;
  return null;
}

/** 技能真的生效那一刻扣次数（免费次、库存）：扣成了记进本关用量、写存档、响音效；扣不成返回 false */
function payFor(g: GamePage, id: string, tutorial: boolean): () => boolean {
  return () => {
    const s = App.save.data;
    const u = g.used[id] ?? 0;
    // 强制教学、新手保护期的免费救场：这一次不扣免费次、不扣库存（docs/01 4.2b、4.3）
    if (!tutorial && !Skills.tryUse(s, App.config.eco, id, u, today(), g.freeLevelId, g.usedAll).ok) return false;
    g.used[id] = u + 1;
    if (tutorial) g.freebies++;
    // 强制教学、卡住弹窗里免费救场、或者先自己用上了还没教的技能：真的生效了才算学完（issue #22）
    if (tutorial || g.tutor === id) {
      PlayerData.markTip(s, `skill_${id}`);
      if (g.tutor === id) g.tutor = '';
    }
    App.save.write();
    g.refreshSkills();
    sfx(id);
    trackRun(g, 'skill_use', { skill: id, tutorial: tutorial ? '1' : '0' });
    return true;
  };
}

/** 点技能键：没解锁响错误音；没效果提示一句；次数用完提示；没库存弹购买；能用就扣、调规则 */
/** tutorial：强制教学里点的（分帧算好才扣的技能，扣的那一刻记成免费，不算进星级的道具数） */
/** 返回 true = 用上了，或者已经排上、算好就用（卡住时的撤销、直接收盆、提示） */
export function useSkill(g: GamePage, id: string, tutorial = false): boolean {
  if (g.ended || g.paused || g.s.status !== Status.PLAYING) return false;
  const s = App.save.data;
  const eco = App.config.eco;
  const lvl = g.arg.daily ? s.level : Math.max(s.level, g.arg.level);
  if (!Skills.isUnlocked(eco, id, App.unlockLevel(lvl))) {
    sfx('error');
    return false;
  }
  const none = hasEffect(g, id);
  if (none) {
    ui.toast(tr(none));
    return false;
  }
  // 直接收盆、卡住时的撤销正在分帧算：再点什么技能都先不理
  if (g.skillBusy()) return false;
  // 提示正在算、提示已经亮着：再点不算
  if (id === 'hint' && g.hintBusy()) return false;
  // 先查能不能用（不扣）；真的生效那一刻才扣（payFor）：直接收盆、提示、卡住时的撤销要分帧算，算好才扣。
  // 先换天（canUse 不换，tryUse 换）：过了零点两边看的每日免费次一致，不会查着能用、扣时又说没库存
  Daily.roll(s, today());
  const why = tutorial ? null : Skills.canUse(s, eco, id, g.used[id] ?? 0, g.freeLevelId, g.usedAll);
  if (why === 'limit') ui.toast(tr('UI_TOOL_LIMIT'));
  else if (why === 'empty') skillByAd(g, id);
  if (why) return false;
  const pay = payFor(g, id, tutorial);
  // 玩法：各技能的效果
  if (id === 'fill') {
    g.requestFill(pay);
    return true;
  }
  if (id === 'hint') {
    g.showSkillHint(pay);
    return true;
  }
  if (id === 'undo') {
    const ok = g.undo(pay);
    g.refreshSkills();
    return ok;
  }
  if (id === 'rope') {
    if (!pay()) return false;
    g.act(() => Rules.addRope(g.s));
    return true;
  }
  return false;
}

/**
 * 没库存时点技能键（键上是看广告小牌，主人 2026-12-02）：拉得到广告就直接看，看完得 toolAdGrant 个、马上用掉一个；
 * 这一版没广告或现在拉不到：弹金币购买窗
 */
function skillByAd(g: GamePage, id: string): void {
  if (!offerAd('rv_tool')) {
    buySkill(g, id);
    return;
  }
  g.paused = true;
  void watchAd('rv_tool').then((ok) => {
    g.paused = false;
    if (!ok) return;
    Skills.add(App.save.data, id, Skills.adGrant(App.config.eco, id));
    App.save.write();
    rewardGranted('rv_tool');
    g.refreshSkills();
    useSkill(g, id);
  });
}

/** 数量为 0：金币买，金币不够则看广告得 1 个（docs/01）；这一版没有广告时只有金币买，弹窗矮一截 */
function buySkill(g: GamePage, id: string): void {
  const eco = App.config.eco;
  // 看广告的那一行：这一版有广告、而且现在拉到了才有；拉不到整行不出现、弹窗矮一截
  const hasAds = offerAd('rv_tool');
  const dy = hasAds ? 0 : -55;
  const name = skillName(id);
  const p = openPopup({ w: 600, h: hasAds ? 560 : 450, title: tr('SKILL_BUY_TITLE', name), mascot: null });
  const icon = img(p.body, `icon/skill_${id}`, 180, 180, 'icon');
  at(icon, 0, 100 + dy);
  const price = Skills.price(eco, id);
  const buy = button(p.body, {
    color: 'green',
    w: 420,
    h: 100,
    icon: 'icon/coin',
    label: String(price),
    onTap: () => {
      if (!spend(price)) return;
      Skills.buy(App.save.data, eco, id);
      App.save.write();
      sfx('coin');
      p.close();
      g.refreshSkills();
    },
  });
  at(buy.node, 0, -60 + dy);
  if (!hasAds) return;
  const ad = button(p.body, {
    color: 'yellow',
    w: 420,
    h: 92,
    icon: 'kit/ic_video',
    label: tr('SKILL_AD', Skills.adGrant(eco, id)),
    onTap: async () => {
      if (!(await watchAd('rv_tool'))) return;
      Skills.add(App.save.data, id, Skills.adGrant(eco, id));
      App.save.write();
      rewardGranted('rv_tool');
      p.close();
      g.refreshSkills();
    },
  });
  at(ad.node, 0, -170);
}

// ---------------------------------------------------------------- 暂停、离开

export function pause(g: GamePage): void {
  if (g.ended) return;
  g.paused = true;
  // 暂停弹窗不放横幅（docs/01 第 7 节：横幅只在结算页）
  settingsPopup('pause', {
    onClose: () => {
      g.paused = false;
    },
    onHome: () => {
      // 机器人连打中回主页 = 停下
      App.flags.autoplay = false;
      leave(g, () => ui.go(g.arg.daily ? 'daily' : g.arg.demo ? 'lab' : 'home'));
    },
    onRetry: () => leave(g, () => restart(g)),
  });
}

/** 走过步时离开 / 重试要扣命，先确认（docs/01） */
function leave(g: GamePage, then: () => void): void {
  if (g.arg.demo) {
    then();
    return;
  }
  // 计时无尽：离开就是结束这一局，先结算（弹窗里再选再来 / 回主页）
  if (g.arg.endless) {
    endlessEnd(g);
    return;
  }
  const s = App.save.data;
  const eco = App.config.eco;
  const costs = Lives.enabled(eco) && isMain(g) && g.moved && g.arg.level > eco.lives.freeUntilLevel && !Lives.isUnlimited(s, now());
  const go = () => {
    endRun(g);
    if (isMain(g) && g.moved) {
      Lives.lose(s, eco, g.arg.level, true, now());
      Meta.failLevel(s, eco, g.arg.level);
    }
    App.save.write();
    then();
  };
  if (costs) confirmLeave(go);
  else go();
}

function restart(g: GamePage): void {
  if (g.arg.demo) {
    startDemo(g.arg.level);
    return;
  }
  if (g.arg.endless) {
    startEndless();
    return;
  }
  if (g.arg.special) {
    ui.go('game', { level: g.arg.level, special: g.arg.special });
    return;
  }
  if (g.arg.daily) {
    ui.go('daily');
    return;
  }
  if (!Lives.canStart(App.save.data, App.config.eco, g.arg.level, now())) {
    ui.go('home');
    livesPopup();
    return;
  }
  // 上一局局内拿到的卡（已经发过、当场提示过）不再带进这一局的结算
  pendingCards.length = 0;
  // 重开不弹插屏（docs/01 第 7 节：插屏只在过关后点「下一关」时）
  ui.go('game', { level: g.arg.level });
}

/** 按频控弹一次插屏；真播出来了才记（没拉到广告不算一次）。出错按没播处理 */
async function tryInterstitial(placement: string, level: number, replay: boolean): Promise<void> {
  const s = App.save.data;
  if (!Meta.shouldShowInterstitial(s, App.config.ads, level, adNow(s.ads), today(), replay)) return;
  let shown = false;
  ui.busy(true);
  try {
    shown = await App.platform.showInterstitial(placement);
  } catch (e) {
    console.warn('插屏出错', e);
  } finally {
    ui.busy(false);
  }
  // 到了该弹的时候弹没弹出来（没拉到广告时 shown 为 0），docs/05 第 7 节
  if (!TestMode.isOn()) App.platform.track('ad_interstitial', { level_name: String(level), shown: shown ? '1' : '0' });
  if (shown) {
    Meta.markInterstitial(s, level, adNow());
    App.save.write();
  }
}

/** 一局结束（过关、失败、离开）都要做的：最高连击记进存档；won = 过关 */
function endRun(g: GamePage, won = false): void {
  const s = App.save.data;
  s.playing = 0;
  // 续局现场要等存档（playing = 0 和结算）写成功了才清：主档写失败后马上重启，存档还说在打这一关，
  // 现场没了就被当成中途离开扣命、通关作废；现场还在就能接着打（复查 issue #3）
  clearRunLater();
  s.bestCombo = Math.max(s.bestCombo, g.combo.best);
  // 今天打完了几局（新玩家插屏保护）：没走过步就离开的不算；一局只记一次
  if (g.moved && !g.tallied && !g.arg.demo) Meta.countGame(s, today());
  // 每日任务：输了、中途离开也算；一局只记一次
  if (g.tallied) return;
  g.tallied = true;
  // 统计：一局一条。success 按 Firebase 标准参数发整数 1 / 0；分组看 result（字符串维度：win 过关、fail 输了、quit 中途离开，
  // 用户层技能 game-studio-pipeline 08 第 5b 节）；pots 是收了几盆，moves 是走了几步，
  // seconds 是这局玩了几秒（局内时钟，续局接着算），coins 是这时手里的金币（过关奖励还没发）
  const result = won ? 'win' : g.s.status === Status.LOST ? 'fail' : 'quit';
  trackRun(g, 'level_end', { success: won ? 1 : 0, result, pots: g.s.done, moves: g.steps, seconds: Math.round(g.clock), coins: s.coins });
  const eco = App.config.eco;
  // 玩法：每日任务的计数（任务 id 在 economy.json 的 tasks.pool）
  Tasks.add(s, eco, today(), 'clear', g.cleared);
  Tasks.add(s, eco, today(), 'combo', g.combo.best);
  Tasks.add(s, eco, today(), 'play');
}

// ---------------------------------------------------------------- 连击送卡

export function comboCard(g: GamePage): void {
  if (g.arg.demo) return;
  const s = App.save.data;
  const eco = App.config.eco;
  const rarity = Cards.rollRarity(eco, eco.chest.cardRates, rng);
  const card = Cards.give(s, eco, Cards.pick(s, Album.pool(eco, App.config.cards, s.level), rarity, rng));
  pendingCards.push(card);
  App.save.write();
  // 提示放在屏幕中间偏下、晚半拍出来：不和上面的升档夸奖词叠在一起
  fx.delay(g.fxLayer(), 0.45, () => {
    const tip = text(null, tr('UI_COMBO_CARD'), 44, { color: COLOR.yellow });
    tip.updateRenderData(true);
    const card = img(tip.node, 'icon/card_back', 54, 72, 'card');
    at(card, -(tip.node.getComponent(UITransform)?.width ?? 300) / 2 - 44, 0);
    card.angle = 10;
    fx.floatUp(g.fxLayer(), tip.node, 22, -60, 90, 1.3);
    sfx('card');
  });
}

// ---------------------------------------------------------------- 失败、复活

/** 玩法：失败原因 → 失败页、复活页的文案 */
const LOSE_KEY: Record<number, string> = {
  [LoseReason.STUCK]: 'UI_LOSE_STUCK',
  [LoseReason.CLOCK]: 'UI_LOSE_TIMEOUT',
};
const REVIVE_KEY: Record<number, string> = {
  [LoseReason.STUCK]: 'REVIVE_STUCK',
  [LoseReason.CLOCK]: 'REVIVE_CLOCK',
};

export function lose(g: GamePage): void {
  if (g.s.status !== Status.LOST) return;
  if (g.arg.demo) {
    demoDone(g, g.arg.demo === 'bot' ? `机器人第 ${g.demoStep} 步卡住了，这关对随手玩的人偏难` : `电脑按参考解没过（第 ${g.demoStep} 步），不该发生，截图告诉开发`);
    return;
  }
  sfx('lose');
  if (App.flags.autoplay && !g.arg.daily) {
    autoRetry(g);
    return;
  }
  // 卡住：不判输，撤销、加绳、重来（docs/01 1.5）；限时关时间到才走复活 / 失败
  if (g.s.loseReason === LoseReason.STUCK) {
    stuckPopup(g, 'UI_LOSE_STUCK');
    return;
  }
  // 每关一次复活（看广告）；没有广告直接失败
  if (!g.s.revived && offerAd('rv_revive')) revivePopup(g);
  else failPopup(g);
}

/**
 * 还有步能走、但求解器证明这一局已经过不了（「封闭循环」：只能在收不了盆的几个局面之间来回挪）：
 * 和没步可走一样弹「卡住了」（docs/01 1.5）。代打直接重来
 */
export function deadEnd(g: GamePage): void {
  if (g.ended || g.paused || g.arg.demo || g.s.status !== Status.PLAYING || popupCount() > 0) return;
  if (App.flags.autoplay) {
    if (!g.arg.daily) autoRetry(g);
    return;
  }
  stuckPopup(g, 'UI_DEAD_END');
}

/**
 * 卡住了（docs/01 1.5）：不扣命、不算输。撤销一步、加一根绳走道具的正常流程（免费次、库存、金币、看广告），
 * 用成了关掉弹窗接着玩；没用成（弹了购买）弹窗还在，买完再点。重新开始、回主页算这一关没过（连输降档照算）
 */
function stuckPopup(g: GamePage, why: string): void {
  g.paused = true;
  const s = App.save.data;
  const eco = App.config.eco;
  const lvl = g.arg.daily ? s.level : Math.max(s.level, g.arg.level);
  // 界面第 3 版（art/briefs/ui-remake-v3.md 第 1 批审定第 1 条）：原因一句 → 说明画（满绳旁多一根新绳）→ 黄色道具键（右上角标库存 / 免费）→ 绿色重新开始 → 小字回主页
  const p = openPopup({ w: 640, h: 820, title: tr('STUCK_TITLE'), noClose: true, mascot: null });
  const line = text(p.body, tr(why), 36, { width: 560 });
  at(line.node, 0, 316);
  // 说明画（board/stuck_guide）：挂满的绳子旁边多出一根新绳
  const guide = img(p.body, 'board/stuck_guide', 400, 200, 'guide');
  at(guide, 0, 176);
  // 新手保护期：这一局第一次卡住，撤销、加绳这一次免费（贴绿色「免费」小牌，不扣库存、不看广告、不算星级的道具数；docs/01 4.2b）
  const rescue = isMain(g) && !g.arg.special && Skills.rescueFree(eco, g.arg.level, g.rescueUsed);
  const tryUse = async (id: string): Promise<void> => {
    if (rescue) {
      g.paused = false;
      const lost = Rules.resume(g.s);
      if (useSkill(g, id, true)) {
        g.rescueUsed = true;
        p.close();
        return;
      }
      if (lost) {
        g.s.status = Status.LOST;
        g.s.loseReason = LoseReason.STUCK;
      }
      g.paused = true;
      return;
    }
    // 没库存、也没有免费次：先看广告领（键上贴的就是看广告小牌），领到了再照常用；拉不到广告走下面的正常流程（弹金币购买）
    if (Skills.count(s, id) <= 0 && !g.skillFree(id) && offerAd('rv_tool')) {
      if (!(await watchAd('rv_tool'))) return;
      Skills.add(s, id, Skills.adGrant(eco, id));
      App.save.write();
      rewardGranted('rv_tool');
    }
    g.paused = false;
    // 没步可走的局面先回到进行中；死局（还能走）本来就在进行中
    const wasLost = Rules.resume(g.s);
    // 用上了或者排上了（卡住时的撤销要分帧算退几步，算好才扣）：关掉弹窗接着玩
    if (useSkill(g, id)) {
      p.close();
      return;
    }
    if (wasLost) {
      g.s.status = Status.LOST;
      g.s.loseReason = LoseReason.STUCK;
    }
    g.paused = true;
  };
  // 重新开始、回主页：走过步就和中途离开一样扣 1 条命（docs/01 4.2），会扣的先确认
  const giveUp = (then: () => void) => {
    if (g.arg.endless) {
      p.close();
      endlessEnd(g);
      return;
    }
    const go = () => {
      p.close();
      g.ended = true;
      endRun(g);
      if (isMain(g)) {
        Lives.lose(s, eco, g.arg.level, g.moved, now());
        Meta.failLevel(s, eco, g.arg.level);
      }
      App.save.write();
      then();
    };
    const costs = Lives.enabled(eco) && isMain(g) && g.moved && g.arg.level > eco.lives.freeUntilLevel && !Lives.isUnlimited(s, now());
    if (costs) confirmLeave(go);
    else go();
  };
  let y = 10;
  const skill = (id: string, ok: boolean) => {
    if (!Skills.isUnlocked(eco, id, App.unlockLevel(lvl)) || !ok) return;
    const b = button(p.body, { color: 'yellow', w: 480, h: 104, icon: `icon/skill_${id}`, label: skillName(id), onTap: () => void tryUse(id) });
    at(b.node, 0, y);
    // 右上角：有库存写数量；有免费次不贴牌；都没有贴看广告小牌（和局内技能键一样，不写「免费」）
    const n = Skills.count(s, id);
    if (rescue) {
      // 绿色「免费」小牌：白圆角片染苹果绿（kit 里没有绿牌图，docs/09 免费次的绿牌）
      const tag = slice(b.node, 'kit/round_white', 64, 40, 'badge');
      const sp = tag.getComponent(Sprite);
      if (sp) sp.color = hex('#3FA535');
      const t = text(tag, tr('UI_SKILL_FREE'), 22);
      const tw = Math.max(64, Math.round(textWidth(t) + 24));
      resizeSlice(tag, tw, 40);
      at(tag, 240 - tw / 2 + 6, 52 - 8);
    } else if (n > 0) {
      const tag = slice(b.node, 'kit/tag_red', 64, 40, 'badge');
      const t = text(tag, `×${Math.min(n, App.config.ui.badgeCap)}`, 24);
      const tw = Math.max(64, Math.round(textWidth(t) + 24));
      resizeSlice(tag, tw, 40);
      at(tag, 240 - tw / 2 + 6, 52 - 8);
    } else if (!g.skillFree(id) && App.platform.hasCapability('ads') && App.platform.adsAvailable()) {
      const tag = slice(b.node, 'kit/tag_amber', 64, 40, 'badge');
      at(img(tag, 'kit/ic_video', 34, 30, 'icon'), 0, 2);
      at(tag, 240 - 32 + 6, 52 - 8);
    }
    y -= 124;
  };
  skill('undo', g.canUndo);
  skill('rope', !g.s.ropeAdded);
  const retry = button(p.body, { color: 'green', w: 480, h: 104, label: tr('H_RETRY'), onTap: () => giveUp(() => restart(g)) });
  at(retry.node, 0, y);
  y -= 118;
  // 回主页：小字（不是按钮），离重新开始远一点免得误点
  const home = text(p.body, tr('H_TO_HOME'), 30);
  at(home.node, 0, y - 6);
  onTap(home.node, () => giveUp(() => ui.go(g.arg.daily ? 'daily' : 'home')));
}

/** 复活：按失败原因写效果，每关一次，看广告 */
function revivePopup(g: GamePage): void {
  g.paused = true;
  const reason = g.s.loseReason;
  const p = openPopup({ w: 640, h: 760, title: tr('REVIVE_TITLE'), noClose: true, mascot: null });
  const orb = img(p.body, 'kit/orb', 300, 300, 'orb');
  at(orb, 0, 130);
  const hero = img(orb, 'icon/heart', 180, 180, 'hero');
  fx.bob(hero, 8, 1.6);
  const line = text(p.body, tr(REVIVE_KEY[reason] ?? 'H_REVIVE_LINE'), 34, { width: 540 });
  at(line.node, 0, -70);
  const ad = button(p.body, {
    color: 'yellow',
    w: 500,
    h: 110,
    icon: 'kit/ic_video',
    label: tr('H_REVIVE_AD'),
    onTap: async () => {
      if (!(await watchAd('rv_revive'))) return;
      trackRun(g, 'level_revive');
      p.close();
      g.paused = false;
      g.extras++;
      const ev = Rules.revive(g.s);
      rewardGranted('rv_revive');
      g.resync();
      if (ev.length > 0) g.refreshSkills();
    },
  });
  at(ad.node, 0, -190);
  const give = button(p.body, {
    color: 'blue',
    w: 460,
    h: 92,
    label: tr('H_GIVE_UP'),
    onTap: () => {
      p.close();
      failPopup(g);
    },
  });
  at(give.node, 0, -300);
}

/** 失败：原因、扣命时「生命 −1」、重试 / 回主页；每日挑战回每日挑战页走再试流程 */
function failPopup(g: GamePage): void {
  if (g.arg.endless) {
    endlessEnd(g);
    return;
  }
  g.ended = true;
  g.paused = true;
  endRun(g);
  const s = App.save.data;
  const eco = App.config.eco;
  let lost = false;
  if (isMain(g)) {
    lost = Lives.lose(s, eco, g.arg.level, g.moved, now());
    Meta.failLevel(s, eco, g.arg.level);
  }
  App.save.write();
  const p = openPopup({ w: 640, h: 700, title: tr('UI_LOSE'), noClose: true });
  const sad = img(p.body, 'icon/heart', 200, 200, 'sad');
  (sad.getComponent(Sprite) as Sprite).grayscale = true;
  at(sad, 0, 200);
  sad.angle = -8;
  fx.bob(sad, 6, 2);
  const why = text(p.body, tr(LOSE_KEY[g.s.loseReason] ?? 'UI_LOSE'), 40);
  at(why.node, 0, 50);
  if (lost) {
    const h = img(p.body, 'icon/heart', 56, 56, 'heart');
    at(h, -70, -24);
    const t = text(p.body, tr('LIFE_MINUS'), 32, { color: COLOR.yellow });
    at(t.node, 30, -24);
  }
  const retry = button(p.body, {
    color: 'green',
    w: 480,
    h: 112,
    fontSize: 44,
    label: tr(g.arg.daily ? 'DAILY_RETRY' : 'H_RETRY'),
    onTap: () => {
      p.close();
      restart(g);
    },
  });
  at(retry.node, 0, -148);
  const home = button(p.body, {
    color: 'blue',
    w: 440,
    h: 92,
    fontSize: 36,
    label: tr('H_TO_HOME'),
    onTap: () => {
      p.close();
      ui.go(g.arg.daily ? 'daily' : 'home');
    },
  });
  at(home.node, 0, -262);
}

// ---------------------------------------------------------------- 过关

export interface WinData {
  level: number;
  result: Settle.WinResult;
  chest: LevelChest.ChestResult | null;
  cards: CardResult[];
  combo: number;
  best: number;
  challenge: boolean;
  /** 这次拿了几颗星、是不是第一次三星（奖励已经入账，docs/01） */
  stars: Stars.StarResult;
  /** 这一关收的盆是什么颜色（按先后）：结算页右边那一篮收成照它插花（docs/ux/result.md） */
  harvest: number[];
  /** 结算 IQ 分和是不是新纪录（docs/01 4.15）；这一关没有 IQ 分就不给 */
  iq?: { score: number; best: boolean };
  /** 过关那一刻的场地：结算页把它压暗垫在后面（像是盖在场地上面，docs/ux/result.md） */
  state?: GameState;
  /** 这一局复活过（复活过的不请求应用内评价，docs/01 4.20） */
  revived?: boolean;
}

/**
 * 过关：当场入账（结算、星级、宝箱、每日挑战 / 特殊挑战的奖励）、清续局现场、写存档，返回「出结算页」，等庆祝动画播完再调。
 * 原来动画播完才入账，最后一步之后 2 秒内被强退，下次续回上一步、奖励没发（复查 issue #1）
 */
export function win(g: GamePage): () => void {
  const show = settleWin(g);
  // 年龄题（工作室规则 2026-11-29：第一次可能出广告之前问，放在第一关通关、结算页出现之前；只问一次）：没答过就先问再出结算页
  return () => (!g.arg.demo && App.platform.needsAge() ? agePopup(show) : show());
}

function settleWin(g: GamePage): () => void {
  if (g.arg.demo) {
    const msg = g.arg.demo === 'route' ? `电脑按路线过了：${g.demoStep} 步，没用道具` : `机器人过了：${g.demoStep} 步，没用道具`;
    return () => demoDone(g, msg);
  }
  endRun(g, true);
  const s = App.save.data;
  const eco = App.config.eco;
  // 特殊挑战（docs/01 4.16）：用掉一次机会、抽一个奖包发下去；弹窗里可以看广告再领一份，关掉回主页
  if (g.arg.special) {
    const r = Special.win(s, eco, rng);
    App.save.write();
    return () => {
      sfx('win');
      closeAllPopups();
      ui.go('home');
      if (r) specialPrize(r);
    };
  }
  if (g.arg.daily) {
    const r = DailyChallenge.win(s, eco, App.config.cards, dailyDay(g), now(), rng, g.combo.coins, today());
    App.save.write();
    return () => {
      sfx('win');
      ui.go('daily', { won: r });
    };
  }
  return mainWin(g);
}

/** 特殊挑战的奖包弹窗（奖励已经发了）；点「双倍」看广告：看完再发一份。广告失败、没填充、中途关掉，把弹窗重新弹出来可以再试 */
function specialPrize(r: NonNullable<ReturnType<typeof Special.win>>): void {
  const s = App.save.data;
  const items = prizeItems(Special.prizes(r));
  // 奖包弹窗；点「双倍」看广告：看完再发一份。广告失败、没填充、中途关掉，把弹窗重新弹出来可以再试（基础奖励已经发了）
  const offer = (): void => {
    const ads = offerAd('rv_special');
    rewardPopup(items, {
      title: tr('SPECIAL_WIN'),
      onClose: () => ui.refresh(),
      double: ads
        ? {
            label: tr('UI_CLAIM_DOUBLE'),
            onTap: async () => {
              if (!(await watchAd('rv_special'))) {
                offer();
                return;
              }
              Special.grant(s, r);
              App.save.write();
              rewardGranted('rv_special');
              rewardPopup(items, { onClose: () => ui.refresh() });
            },
          }
        : undefined,
    });
  };
  offer();
}

/** 主线过关入账，返回出结算页 */
function mainWin(g: GamePage): () => void {
  const s = App.save.data;
  const eco = App.config.eco;
  const result = Settle.win(s, eco, {
    level: g.arg.level,
    clean: g.items === 0,
    piggy: g.piggy >= 0 && g.s.collected.includes(g.piggy),
    challenge: g.lv.kind !== 'normal',
    boss: g.lv.kind === 'boss',
    day: today(),
    now: now(),
    combo_coins: g.combo.coins,
    best_combo: g.combo.best,
    pots: g.lv.target,
  });
  // 星级（docs/01）：按这一关用了几样道具记星；第一次三星多送一份（金币当场入账、卡进结算页的开卡）
  const stars = Stars.record(s, eco, g.arg.level, levelKind(g.arg.level), g.items, Album.pool(eco, App.config.cards, s.level), rng, App.featureOpen('album'));
  if (stars.first3?.card) pendingCards.push(stars.first3.card);
  // 过关宝箱
  const chest = result.chest_ok ? LevelChest.open(s, eco, App.config.cards, g.arg.level, g.lv.kind !== 'normal', rng) : null;
  App.save.write();
  const cards = pendingCards.slice();
  pendingCards.length = 0;
  if (chest?.card) cards.push(chest.card);
  // 结算 IQ 分（docs/01 4.15）：第 iq.from 关起的主线关
  let iq: WinData['iq'];
  if (eco.iq && g.arg.level >= eco.iq.from) {
    const score = Iq.score(eco.iq, {
      bestCombo: g.combo.best,
      steps: g.steps,
      refSteps: g.lv.ref.length,
      items: g.items,
      seconds: g.clock,
      estSeconds: estimateSeconds(App.config.levels, g.lv),
    });
    iq = { score, best: score > s.bestIq };
    s.bestIq = Math.max(s.bestIq, score);
    App.save.write();
  }
  const data: WinData = {
    level: g.arg.level,
    result,
    chest,
    cards,
    combo: g.combo.coins,
    best: g.combo.best,
    challenge: g.lv.kind !== 'normal',
    stars,
    harvest: g.s.collected.slice(),
    iq,
    state: g.s,
    revived: g.s.revived,
  };
  return () => {
    closeAllPopups();
    ui.go('result', data);
  };
}

/**
 * 结算页关掉时：开放了新功能先回主页看解锁动画；否则按插屏频控弹插屏（docs/01）。
 * 「下一关」接着刚打的那一关往后走（重玩旧关时不跳回最高进度，docs/01）。
 */
/**
 * 过关新开放、还没在主页播过解锁动画的功能。点「下一关」直接进下一关（开了新功能的那几关点「下一关」回了主页，
 * 看着像 bug），解锁动画留到下次回主页时播
 */
const pendingUnlocks: string[] = [];

/** 主页取走待播的解锁动画（取完清空） */
export function takeUnlocks(): string[] {
  return pendingUnlocks.splice(0);
}

/** 正在离开的那一页结算（等插屏的时候）：再点「下一关」「回主页」、按返回键都不再走第二遍 */
let leaving: WinData | null = null;

export async function afterResult(d: WinData, next: boolean): Promise<void> {
  if (leaving === d) return;
  const s = App.save.data;
  // 道具礼包（第一次过了礼包关）：先弹出来说清楚，关掉再往下走（docs/01）
  const gift = d.result.gift;
  if (gift && gift.length > 0) {
    d.result.gift = undefined;
    giftPopup(gift, App.config.eco.skills.gift?.count ?? 1, () => void afterResult(d, next));
    return;
  }
  // 这一次走完之前不再走第二遍：原来等插屏时连点两个键，两次都会跳转，广告关掉后又被带去先点的那页
  leaving = d;
  try {
    // 插屏只在点「下一关」、而且不是重玩旧关时按频控弹（回主页不弹，docs/01 第 7 节）。
    // 真播出来了才记频控（没拉到广告不算一次）；广告出错照常往下走（不能卡在结算页）。
    // 最后一关打完没有下一关可进（只回主页提示）：不弹，先判断有没有下一关（复查 issue #7）
    const to = Math.min(d.level + 1, Math.max(s.level, App.flags.boost ? App.config.levelCount : 0));
    const goNext = next && !Meta.allCleared(to, App.config.levelCount);
    if (goNext) await tryInterstitial('int_level_end', d.level, d.result.replay);
    for (const f of d.result.new_features) if (!pendingUnlocks.includes(f)) pendingUnlocks.push(f);
    if (goNext) startLevel(to);
    else {
      ui.go('home');
      // 打完最后一关点「下一关」：回主页并提示全部通关
      if (next) ui.toast(tr('UI_ALL_CLEAR_TIP'));
    }
  } finally {
    // 没离开结算页（没体力时「下一关」只弹生命窗）：放开，关掉弹窗还能再点「下一关」「回主页」
    if (ui.currentName === 'result') leaving = null;
  }
}

export function revealPending(cards: CardResult[], done: () => void): void {
  revealCards(cards, done);
}

/**
 * 应用内评价（docs/01 4.20）：结算页的卡翻完后调。主线第 review.minLevel 关起、没复活的过关，距上次请求满 cooldownDays 天才请求一次；
 * 先记下请求时间再请求（弹不弹由商店定，游戏拿不到结果）。机器人代打不请求
 */
export function askReview(d: WinData): void {
  if (App.flags.autoplay || !App.platform.hasCapability('review')) return;
  const s = App.save.data;
  const t = now();
  if (!Meta.shouldAskReview(s, App.config.ui.review, d.level, d.revived === true, t)) return;
  Meta.markReview(s, t);
  App.save.write();
  App.platform.track('review_request', { level: d.level });
  App.platform.requestReview();
}

// ---------------------------------------------------------------- 机器人代打（调试，./run.sh auto）

/** 代打打到第几关为止 */
function autoLast(): number {
  const to = App.flags.autoTo;
  return to > 0 ? Math.min(to, App.config.levelCount) : App.config.levelCount;
}

/** 代打进第 level 关：跳过生命检查（输了重打不扣命），换关的间隙不弹东西 */
function autoStart(level: number): void {
  pendingCards.length = 0;
  closeAllPopups();
  ui.go('game', { level });
}

/** 代打：结算页的卡翻完后停一会儿，自己点「下一关」；打完最后一关回主页 */
export function autoNext(d: WinData): void {
  if (!App.flags.autoplay) return;
  fx.delay(ui.fx, 1.6, () => {
    // 等的时候有人点了「下一关」或回主页，就不再替他点
    if (ui.pageName !== 'result') return;
    if (d.level >= autoLast()) {
      App.flags.autoplay = false;
      ui.go('home');
      return;
    }
    autoStart(d.level + 1);
  });
}

/** 代打输了：不弹复活和失败窗，记一次失败后重打这一关 */
function autoRetry(g: GamePage): void {
  g.ended = true;
  g.paused = true;
  endRun(g);
  Meta.failLevel(App.save.data, App.config.eco, g.arg.level);
  App.save.write();
  const level = g.arg.level;
  fx.delay(g.node, 1.2, () => autoStart(level));
}

export function nudge(n: Node): void {
  tween(n).to(0.1, { scale: new Vec3(1.1, 1.1, 1) }).to(0.1, { scale: new Vec3(1, 1, 1) }).start();
}
