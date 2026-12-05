// 局内页面（底座，换玩法时只改标了「玩法」的几处，见 docs/02）。
// 版式：顶栏（设置 · 进度 · 关卡号 / 倒计时）→ 收花篮一排 → 场地（尽量大）→ 连击计 → 技能栏（docs/ux/game.md）。
// 逻辑在 core 里立即结算，这里按事件播表现（动画不挡操作）。连击的「满屏」：四边光框、放射光、往上冒的光点、升档夸奖、过关庆祝。
import { Color, Game, Label, Node, Sprite, Tween, UITransform, Vec3, game, tween } from 'cc';
import { Combo, stepWindowFor } from '../core/meta/combo';
import type { HitResult } from '../core/meta/combo';
import * as Skills from '../core/meta/skills';
import * as PlayerData from '../core/meta/playerData';
import { SUN_VARIANT, useSun, variantFor } from '../core/flower/level';
import * as Bonus from '../core/meta/bonus';
import * as Endless from '../core/flower/endless';
import * as Ladder from '../core/meta/ladder';
import * as Daily from '../core/meta/daily';
import * as Themes from '../core/meta/themes';
import * as Meta from '../core/meta/meta';
import * as Chapters from '../core/meta/chapters';
import * as Rules from '../core/flower/rules';
import { GameState, LoseReason, Status } from '../core/flower/rules';
import type { GameEvent } from '../core/flower/rules';
import * as Solver from '../core/flower/solver';
import type { FlowerLevel, Move, RopeDef } from '../core/flower/types';
import { Rng } from '../core/rng/rng';
import { App } from '../services/app';
import { buzz, sfx } from '../services/audio';
import { clearRun, clearRunLater, pendingRun, readRun, RunSave, RUN_UNDO, writeRun } from '../services/run';
import { now, today } from '../services/clock';
import * as fx from '../ui/fx';
import { language, tr } from '../ui/i18n';
import { artNumber, at, blockInput, box, Capsule, capsule, COINS_SHOWN_MAX, COLOR, fit, fmtCoins, fxImg, hex, iconButton, img, keyButton, lazyImg, onTap, opacity, recycleFx, resizeSlice, size, slice, text, textWidth, tint } from '../ui/kit';
import { Screen } from '../ui/screen';
import { boardFrames, gameFrames, loadFrames, missingFrames } from '../ui/res';
import { popupCount } from '../ui/popup';
import { skillName } from '../ui/popups';
import { Page, ui } from '../ui/shell';
import { Board } from './board';
import { setCoinColor, setTheme } from './draw';
import { drawFullPot, fullPotLift, propShelf, propSlot, propTab, TAB_ASPECT } from './props';
import * as Flow from './flow';
import { labRopes } from './labHooks';
import { KIND_STYLE, kindBanner, kindTag, levelKind } from './levelKind';

export interface GameArg {
  level: number;
  daily?: boolean;
  /** 每日挑战：这局算哪一天的（进场时定，过了零点结算也算进场那天） */
  day?: number;
  /** 每日挑战的重试怎么付（看过广告 / 金币）；不给 = 当天的免费次 */
  pay?: 'ad' | 'coins';
  /** 难度调试页的演示：电脑按参考解替玩家点，不记成绩、不扣命 */
  demo?: 'route' | 'bot';
  /** 调试页指定打题面的哪一档（1–5，SUN_VARIANT = 阳光盆改编）；不给按玩家档位挑 */
  variant?: number;
  /** 特殊挑战：打题库第几题（docs/01 4.16）；level 是玩家的主线进度（只用来判技能开没开） */
  special?: number;
  /** 计时无尽（docs/01 4.17）；level 同上 */
  endless?: boolean;
  /** 接着打 App 被关掉前那一局（services/run.ts 的现场，docs/01 4.2） */
  resume?: boolean;
}

/** 无尽模式顶上的收成花廊一轮几格（满了清空接着收） */
const ENDLESS_ROW = 10;

/** 分帧求解的一项：it 跑完把结果交给 done */
function solveJob<T>(ver: number, it: Solver.Steps<T>, done: (v: T) => void): { ver: number; it: Solver.Steps<unknown>; done: (v: unknown) => void } {
  return { ver, it, done: (v) => done(v as T) };
}
/** 分帧求解每帧最多跑几毫秒（死局检查、提示，见 pumpSolver） */
const SOLVE_MS = 5;

/** 连击四档的颜色（蓝、金、红、紫） */
const COMBO_COLORS = [new Color(110, 215, 255), new Color(255, 214, 64), new Color(255, 110, 80), new Color(214, 130, 255)];
/** 升档夸奖词的字色 */
const PRAISE_FILL = [new Color(150, 240, 255), new Color(255, 222, 70), new Color(255, 150, 120), new Color(235, 170, 255)];
/** 连击「满屏」的强度，按档位：四边光框亮度、放射光亮度和转一圈的秒数、每秒冒几个光点 */
const FEVER = [
  { frame: 150, rays: 60, turn: 16, rise: 6 },
  { frame: 180, rays: 85, turn: 11, rise: 10 },
  { frame: 210, rays: 110, turn: 8, rise: 14 },
  { frame: 240, rays: 135, turn: 5.5, rise: 18 },
];
const PRAISE_TAG = 9202;
/** 技能键多大、间隔多少 */
const SKILL_S = 104;
const SKILL_GAP = 28;
const BADGE_W = 42;
const BADGE_H = 36;

function mmss(sec: number): string {
  const t = Math.max(0, Math.ceil(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export class GamePage extends Page {
  // ---- 一局的状态
  lv!: FlowerLevel;
  s!: GameState;
  arg!: GameArg;
  combo = new Combo();
  /** 局内时钟（秒），连击窗口用 */
  clock = 0;
  moved = false;
  /** 这一关走了几步（连击按步数的窗口用；撤销不减） */
  steps = 0;
  /** 这一局的每日任务进度记过了没有（Flow.endRun） */
  tallied = false;
  ended = false;
  paused = false;
  /** 本关各技能用了几次 */
  used: Record<string, number> = {};
  /** 强制教学用掉的那几次（不算进星级的道具数） */
  freebies = 0;
  /** 技能以外算「用了道具」的：复活 */
  extras = 0;
  /** 这一关要强制教的新技能（救场型的等快卡住、其它的第一次能用上时，压暗全屏只让点它，docs/01 4.3）；"" = 没有 */
  tutor = '';
  /** 新手保护期：这一局已经免费救过一次场（卡住弹窗里免费用了撤销或加绳，docs/01 4.2b） */
  rescueUsed = false;
  /** 快卡住的判断按局面版本缓存（每帧都会问） */
  private nearStuckVer = -1;
  private nearStuckVal = false;
  demoStep = 0;
  /** 第 1 关分步教学（docs/ux/game.md）：还要带着走的几步（参考解里到收第一盆为止）；空 = 自由操作 */
  private guide: Move[] = [];
  /** 撤销栈：每走一步前存一份局面（docs/01 1.7：可以连续退，每退一步用一次撤销） */
  private undoStack: GameState[] = [];
  /** 死局提醒：还有步可走、但已经过不了（docs/01 1.5），撤销和加绳键发光 */
  /** 求解器证明这一局已经过不了（封闭循环也在里面）：弹「卡住了」、不亮拖动提示（docs/01 1.5） */
  dead = false;
  private rng = new Rng(Date.now() >>> 0);
  /** 局面的版本：走一步、撤销、复活、开局都加 1；分帧跑的求解只认开始时的版本，版本变了就丢掉 */
  private ver = 0;
  /** 分帧跑的求解（死局检查、提示）：每帧最多跑 SOLVE_MS 毫秒，不在一帧里同步跑完几千个局面、卡住画面 */
  private job: { ver: number; it: Solver.Steps<unknown>; done: (v: unknown) => void } | null = null;
  /** 这一步走完还没查死局 */
  private deadPending = false;
  /** 要一个提示：skill = 提示技能（一定显示），idle = 闲着不点自动亮 */
  private hintWant: 'skill' | 'idle' | null = null;
  /** 技能提示圈上时扣次数（Flow.useSkill 给的）；亮着的提示是不是技能点出来的 */
  private hintPay: (() => boolean) | null = null;
  private hintFromSkill = false;
  /** 直接收盆、卡住时撤销要分帧算（挑哪一盆、退几步）：排着的请求；算的时候不能拖花（局面一变结果就作废） */
  private fillWant: (() => boolean) | null = null;
  private undoWant: (() => boolean) | null = null;
  /** 同一局面算过的不重算（撤销回去、反复亮提示）：key → 结果。开局清空 */
  private deadCache = new Map<string, boolean>();
  private hintCache = new Map<string, Move | null>();
  /** 连击在规则收盆那一刻就算（过关结算不等动画）：收第几盆 → 结果；动画播到那一盆时照着出效果。重画时清掉 */
  private comboHits = new Map<number, HitResult>();

  // ---- 画面
  private bg!: Node;
  /** 场景和玩法之间的一层：连击时的放射光、往上冒的光点 */
  private under!: Node;
  private stage!: Node;
  private fly!: Node;
  private board!: Board;
  /** 收成花廊上方页签里的「收了几盆 / 要收几盆」 */
  private progress!: Label;
  private coinsCap!: Capsule;
  private clockCap: Capsule | null = null;
  private clockSecond = -1;
  private clockWarn = false;
  private skillNodes = new Map<string, { node: Node; icon: Node; count: Label; lock: Node; plus: Node; name: Node; badge: Node }>();
  private comboRow!: Node;
  private comboBadge!: Node;
  private comboNum!: Node;
  private comboWord!: Node;
  private comboWordW = 78;
  private comboY = 0;
  private frame!: Node;
  private frameHi = 0;
  private feverRays!: Node;
  private comboTier = -1;
  private comboColor = COLOR.white;
  private riseT = 0;
  private comboBreaking = false;
  /** 存钱罐奖励关：哪种颜色是金币（-1 = 这一关没有，docs/01 4.14） */
  piggy = -1;
  /** 计时无尽这一局结算过了（防止时间到、离开同时触发两次） */
  endlessSettled = false;
  /** 计时无尽：边打边接的换绳表和出题用的随机数（docs/01 4.17） */
  private endlessWaves: RopeDef[] = [];
  private endlessRng = new Rng(1);
  /** 计时无尽这一局的颜色顺序（Endless.palette） */
  private endlessPal: number[] = [];
  /** 这一关读的是题面的哪一档（续局现场要记，按同一份题读回来） */
  private variant = 1;
  /** 开局时读到的续局现场（用完就清） */
  private run: RunSave | null = null;

  /** 顶上页签的字：主线「已收/目标」，计时无尽只写一共收了几盆 */
  private progressText(): string {
    return this.arg.endless ? String(this.shownDone) : `${this.shownDone}/${this.total}`;
  }
  /** 上一次收盆是第几秒（连击条 windowSeconds 秒没再收就淡出） */
  private comboAt = 0;
  private praiseNode: Node | null = null;
  private hintNode: Node | null = null;
  private tutorNode: Node | null = null;
  private kindTagNode: Node | null = null;
  private kindBannerNode: Node | null = null;
  private pointedNode: Node | null = null;
  private nudged = new Set<string>();
  private idle = 0;
  private autoT = 0;
  /** 代打：拿起来了、等着放下的那一步；下一次动手前还要等几秒（像真人想一下） */
  private autoMove: Move | null = null;
  private autoWait = 1;
  /** 收尾自动走（docs/01 1.9）：走完一步后要查一次；查到的那一步、已经等了多久、拿起来没有 */
  private finishCheck = false;
  private finishMove: Move | null = null;
  private finishT = 0;
  private finishLifted = false;
  private fieldTop = 0;
  /** 顶栏进度显示到第几盆（盆飞到顶栏才加，比规则晚半拍） */
  private shownDone = 0;
  private fieldBottom = 0;
  private captionNode: Node | null = null;
  private total = 0;
  /** 收花篮一排（docs/ux/game.md）：每盆一个篮子，收一盆就有一束花飞进去；位置是 fly 层的坐标 */
  private baskets: { node: Node; x: number; y: number; s: number; got: boolean }[] = [];

  /** 星级按它算：这一关用了几样道具（技能 + 复活，强制教学那几次不算） */
  get items(): number {
    return Math.max(0, this.usedAll - this.freebies) + this.extras;
  }

  get usedAll(): number {
    return Object.values(this.used).reduce((a, b) => a + b, 0);
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  /** 这一关的关卡号，每日挑战是 0（「前几关技能免费」不算每日挑战） */
  get freeLevelId(): number {
    return this.arg.daily || this.arg.special || this.arg.endless ? 0 : this.arg.level;
  }

  /** 这一局收了几盆（每日任务用） */
  get cleared(): number {
    return this.s ? this.s.done : 0;
  }

  /**
   * 救场型道具（撤销、加绳）的强制教学等这一局快卡住才开始（docs/01 4.3，工作室基准第 61 条）：
   * 能走的步只剩 tutorial.nearStuckMoves 步以内；加绳还要没加过，撤销还要能撤。提示、收盆照旧（返回 true）
   */
  tutorReady(id: string): boolean {
    if (id !== 'undo' && id !== 'rope') return true;
    if (this.board.busy || this.board.holding) return false;
    if (this.nearStuckVer !== this.ver) {
      this.nearStuckVer = this.ver;
      const limit = App.config.ui.tutorial.nearStuckMoves ?? 2;
      this.nearStuckVal = this.s.status === Status.PLAYING && Rules.legalMoves(this.s).length <= limit;
    }
    return this.nearStuckVal;
  }

  skillFree(id: string): boolean {
    const eco = App.config.eco;
    return Skills.levelFree(eco, this.freeLevelId, this.usedAll) || Skills.freeAvailable(App.save.data, id, eco);
  }

  build(root: Node): void {
    this.bg = box('bg', root, Screen.W, Screen.H);
    this.under = box('under', root, Screen.W, Screen.H);
    this.stage = box('stage', root, Screen.W, Screen.H);
    this.fly = box('fly', root, Screen.W, Screen.H);
    // 切到后台（可能接着被系统杀掉）：把现场再写一次，最后一步之后前台思考的时间也记上（IQ 分的用时按它算，复查 issue #5）
    // （换语言会整页重建，旧页面的节点已经销毁：它的监听顺手摘掉，别用旧局面覆盖新的一局）
    const onHide = (): void => {
      if (!this.node?.isValid) game.off(Game.EVENT_HIDE, onHide);
      else if (ui.currentName === 'game') this.saveRun();
    };
    game.on(Game.EVENT_HIDE, onHide);
    // 每帧推进：倒计时、连击窗口、提示、代打。按真实过去的时间算（掉帧时回调变少，固定 1/30 秒会把时间算少）；
    // 一次最多算 0.25 秒：切后台回来、卡了一下都不会一下跳一大段
    const ticker = box('ticker', root);
    let last = Date.now();
    tween(ticker)
      .repeatForever(
        tween(ticker)
          .delay(1 / 30)
          .call(() => {
            const t = Date.now();
            const dt = Math.min(Math.max(0, t - last) / 1000, 0.25);
            last = t;
            this.update(dt);
          }),
      )
      .start();
  }

  override show(arg?: unknown): void {
    this.arg = arg as GameArg;
    void this.start();
  }

  override back(): boolean {
    Flow.pause(this);
    return false;
  }

  private async start(): Promise<void> {
    ui.busy(true);
    this.ended = true;
    this.under.destroyAllChildren();
    this.stage.destroyAllChildren();
    this.fly.destroyAllChildren();
    const { config, save } = App;
    const id = this.arg.level;
    const file = Meta.levelFile(id, config.levelCount);
    const side = !!this.arg.daily || !!this.arg.demo || !!this.arg.special || !!this.arg.endless;
    const ease = side ? 0 : config.easeFor(file, Meta.easeFor(save.data, config.eco, id));
    try {
      // 玩法：读题面。微信版资源在网上，读不下来就提示、回主页（不扣命）
      // 玩家分档：按档位挑这一关的题（docs/01 2.4）；每日挑战、演示用默认题
      // 每天前几次开局低一档（实验 dailyEasyStarts）要先 roll 一下今天的计数
      Daily.roll(save.data, today());
      const tier = side ? 1 : Ladder.tierFor(save.data, config.eco, id, today());
      if (!side && !this.arg.resume && id === save.data.level) Ladder.noteStart(save.data, today());
      // 接着打被关掉的那一局：用存下的档；不是续局却还挂着一局没打完（例如直接跳关）：那一局按中途离开结算（docs/01 4.2）
      if (!this.arg.resume && save.data.playing && pendingRun()) {
        Meta.settleAbandoned(save.data, config.eco, now());
        clearRunLater();
        // 主档没写成：不开新的一局（新局的现场会盖掉旧现场），回主页；存档层已提示并在后台重写，写成了再清旧现场（issue #7）
        if (!save.write()) {
          ui.go('home');
          return;
        }
      }
      // 上一局只用了道具、没走步的现场（fresh）：不是接着打就作废，免得下次启动又问一遍
      if (!this.arg.resume && !side && !save.data.playing && readRun()) clearRun();
      this.run = this.arg.resume && !side ? pendingRun() : null;
      if (this.arg.resume && !this.run) this.arg.resume = false;
      // 主线阳光盆改编（docs/01 2.5）：开关开着、在关位上就打改编题（不分档）
      this.variant = this.run ? this.run.variant : this.arg.variant !== undefined ? this.arg.variant : !side && useSun(config.levels, file) ? SUN_VARIANT : variantFor(config.levels, file, tier);
      // 特殊挑战读自己的题库（config/special/）
      const seed = Date.now() >>> 0;
      this.endlessRng = new Rng(seed);
      if (config.eco.endless) this.endlessPal = Endless.palette(config.eco.endless, seed);
      this.lv = this.arg.endless && config.eco.endless
        ? Endless.start(config.eco.endless, seed, config.levels.waveMix)
        : this.arg.special
          ? await config.loadSpecial(this.arg.special)
          : await config.loadLevel(file, this.variant);
      // 存钱罐奖励关（docs/01 4.14）：首次打当前进度关时，一种只有一盆的颜色换成金币和存钱罐
      const piggyOn = !side && id === save.data.level && Bonus.isPiggyLevel(config.eco, id);
      this.piggy = piggyOn ? Bonus.piggyColor(this.lv) : -1;
      setCoinColor(this.piggy);
      // 主题轮换（docs/01 4.18）：主线第 12、22……关、特殊挑战，花换成猫、小鸟
      // 10 色的关不换：第 5 种（亮紫）和第 10 种（深紫）的猫、鸟只差深浅，花还能靠花形分开
      const theme = this.arg.special ? Themes.forSpecial(config.eco, this.arg.special) : side ? '' : Themes.forLevel(config.eco, id);
      setTheme(this.lv.colors <= 9 ? theme : '');
      // 局内图：先等整批（和首页后台预读重叠的部分等那一批，它读失败这里也不报错），再查漏。
      // 棋盘必需的（横梁、绳、盆、主题花）漏了就单独再读，读两次还是没有就当读不出来，回主页（不开一个缺图的棋盘，
      // 开了以后图读回来也补不上已经建好的节点，复查 issue #4）；别的缺了不影响玩，用到时再读
      const need = gameFrames(language(), this.lv.colors <= 9 ? theme : '');
      await loadFrames(need).catch(() => undefined);
      const core = boardFrames(need);
      let lost = missingFrames(core);
      for (let i = 0; i < 2 && lost.length > 0; i++) {
        await loadFrames(lost).catch(() => undefined);
        lost = missingFrames(core);
      }
      if (lost.length > 0) throw new Error(`局内图没读下来：${lost.slice(0, 5).join('、')}`);
    } catch (e) {
      console.warn('关卡读不出来', e);
      ui.toast(tr('BOOT_FAIL'));
      ui.go('home');
      return;
    } finally {
      ui.busy(false);
    }
    if (!Flow.payDaily(this)) return;
    // 连输降档 = 开局多给几根空白绳（docs/01 第 2 节）；调试页的整体档同样加减白绳
    const extra = this.arg.endless ? 1 : Math.max(0, Math.min(ease, config.levels.easeRopesMax) + (this.arg.demo ? 0 : labRopes()));
    this.s = GameState.fromLevel(this.lv, extra);
    // 实验：撤销不盖回问号花要给花编号（docs/01 1.7）
    if (config.levels.undoKeepsReveal) Rules.trackIds(this.s);
    if (this.arg.daily || this.arg.demo || this.arg.special) this.s.clock = Infinity;
    // 计时无尽：换绳边打边接（每走一步前补够两批），开局 seconds 秒
    this.endlessWaves = [];
    this.endlessSettled = false;
    if (this.arg.endless && config.eco.endless) {
      this.s.waves = this.endlessWaves;
      this.feedEndless();
      this.s.clock = config.eco.endless.seconds;
    }
    this.combo = new Combo();
    this.comboTier = -1;
    this.comboBreaking = false;
    this.clock = 0;
    this.moved = false;
    this.steps = 0;
    this.tallied = false;
    this.ended = false;
    this.paused = false;
    this.used = {};
    this.freebies = 0;
    this.rescueUsed = false;
    this.extras = 0;
    this.undoStack = [];
    this.dead = false;
    this.ver++;
    this.job = null;
    this.deadPending = false;
    this.hintWant = null;
    this.hintPay = null;
    this.fillWant = null;
    this.undoWant = null;
    this.deadCache.clear();
    this.hintCache.clear();
    this.demoStep = 0;
    this.autoMove = null;
    this.autoWait = 1.2;
    this.idle = 0;
    // 续局：局面、撤销、道具次数、步数按现场还原；已经走过步，再离开照样算中途离开（docs/01 4.2）
    const run = this.run;
    this.run = null;
    const st = run ? Rules.loadState(this.lv, run.state) : null;
    // 没步可走的卡住（还能用道具救）也要续：不是已经结算的输；时间到的输、过关不续（复查 issue #9）
    const stuck = !!st && st.status === Status.LOST && st.loseReason === LoseReason.STUCK;
    if (run && st && (st.status === Status.PLAYING || stuck)) {
      this.s = st;
      this.undoStack = run.undo.map((u) => Rules.loadState(this.lv, u)).filter((u): u is GameState => u !== null);
      this.used = { ...run.used };
      this.freebies = run.freebies;
      this.extras = run.extras;
      this.steps = run.steps;
      this.combo = Combo.load(run.combo);
      this.clock = typeof run.clock === 'number' && run.clock > 0 ? run.clock : 0;
      // fresh：只用了道具、还没走第一步，第一步照旧才算开局（扣命、记 playing）
      this.moved = run.fresh !== true;
      this.deadPending = !stuck;
    }
    this.guide = this.guideSteps();
    // 统计推荐事件（docs/05 第 7 节）：第 1 关的手把手教学开始、教完各一条
    if (this.guide.length > 0) App.platform.track('tutorial_begin', { tutorial: 'guide_1' });
    this.total = this.arg.endless ? ENDLESS_ROW : this.lv.target;
    this.layout(true);
    Flow.onLevelStart(this);
    // 续回卡住的局面：把「卡住了」窗口重新弹出来（撤销、加绳、重来）
    if (stuck) fx.delay(this.node, 0.8, () => Flow.lose(this));
  }

  // ---------------------------------------------------------------- 版式

  /** 整个重画（开局、撤销、复活）；intro = 开局的进场动画 */
  private layout(intro: boolean): void {
    this.bg.destroyAllChildren();
    this.under.destroyAllChildren();
    this.stage.destroyAllChildren();
    this.fly.destroyAllChildren();
    this.skillNodes.clear();
    this.comboHits.clear();
    this.nudged.clear();
    this.pointedNode = null;
    this.hintNode = null;
    this.tutorNode = null;
    this.praiseNode = null;
    this.kindBannerNode = null;
    const eco = App.config.eco;
    // 背景：按章节换（bg/chapter_<id>，Codex 出图：景物在两边和底部，中间淡、低对比，让花跳出来）
    const chs = Chapters.list(eco);
    const ch = chs.length ? `bg/chapter_${chs[Chapters.forLevel(eco, Meta.levelFile(this.arg.level, App.config.levelCount))].id}` : 'bg/home';
    const bgH = Math.max(Screen.H, Screen.W * 1.5);
    lazyImg(this.bg, ch, (bgH * 1024) / 1536, bgH);

    // ---- 顶栏：微信小游戏（有胶囊）挪到胶囊那一行，设置键在最左；App 设置键在最右。关卡号居中，限时关中间换成倒计时
    const hudY = Screen.cap ? Screen.headY : Screen.top - (Screen.notchTop > 0 ? 33 + 8 : 52);
    const levelName = this.arg.daily ? tr('UI_TAB_DAILY') : this.arg.special ? tr('H_FEAT_CHALLENGE') : this.arg.endless ? tr('H_FEAT_ENDLESS') : tr('UI_LEVEL', this.arg.level);
    const rightEdge = Screen.cap ? Screen.headRight : Screen.W / 2 - 24 - 74 - 12;
    let progressRight = -Screen.W / 2;
    const midX = (w: number): number => Math.min(rightEdge - w / 2, Math.max(0, progressRight + 12 + w / 2));
    const timed = this.s.clock !== Infinity;
    const h = Screen.cap ? Screen.headH : 66;
    let x0 = -Screen.W / 2 + 24;
    if (Screen.cap) {
      const gearW = 76;
      at(iconButton(this.stage, 'kit/round_blue', 'kit/ic_gear', gearW, () => Flow.pause(this)), x0 + gearW / 2, hudY);
      x0 += gearW + 10;
    }
    // 左上：金币（进度在下面的收成花廊上）。宽度按最多显示到的数定
    this.coinsCap = capsule(this.stage, Math.round((196 * h) / 66), h, 'icon/coin', fmtCoins(App.save.data.coins), Math.round((34 * h) / 66), 'skin/f_hud', String(COINS_SHOWN_MAX));
    const realW = (this.coinsCap.node.getComponent(UITransform) as UITransform).width;
    at(this.coinsCap.node, x0 + realW / 2, hudY);
    progressRight = x0 + realW;
    this.levelTitle(levelName, hudY, midX, timed);
    this.clockCap = null;
    this.clockSecond = -1;
    this.clockWarn = false;
    if (timed) {
      this.clockSecond = Math.ceil(this.s.clock);
      this.clockCap = capsule(this.stage, Math.round((120 * h) / 66), h, null, mmss(this.s.clock), Math.round((34 * h) / 66), 'skin/f_hud');
      const cw = (this.clockCap.node.getComponent(UITransform) as UITransform).width;
      at(this.clockCap.node, midX(cw), hudY);
    }
    if (!Screen.cap) at(iconButton(this.stage, 'kit/round_blue', 'kit/ic_gear', 74, () => Flow.pause(this)), Screen.W / 2 - 24 - 37, hudY);

    // ---- 技能栏：贴着底部安全区
    const skillY = Screen.bottom + (Screen.safeBottom > 0 ? 10 : 26) + SKILL_S / 2;
    const ids = Skills.ids(eco);
    ids.forEach((sid, i) => this.buildSkill(sid, (i - (ids.length - 1) / 2) * (SKILL_S + SKILL_GAP), skillY));

    // ---- 连击计：技能栏上面一行（放在特效层，不挡点击）。这个玩法没有暂存槽（docs/01 第 3 节）
    this.comboY = skillY + SKILL_S / 2 + 50;
    this.comboRow = box('combo', this.fly, 420, 120);
    at(this.comboRow, 0, this.comboY);
    this.comboBadge = box('badge', this.comboRow, 420, 120);
    // 「连击」：中文用艺术字图，其它语言用字
    if (language() === 'zh_CN') {
      this.comboWord = img(this.comboBadge, 'skin/j_combo_word', 110, 90, 'word');
      (this.comboWord.getComponent(UITransform) as UITransform).setAnchorPoint(0, 0.5);
      this.comboWordW = 110;
    } else {
      const word = text(this.comboBadge, tr('UI_COMBO_WORD'), 44, { align: 'left' });
      word.updateRenderData(true);
      this.comboWord = word.node;
      this.comboWordW = (word.node.getComponent(UITransform) as UITransform).width;
    }
    this.comboNum = box('num', this.comboBadge);
    this.comboRow.active = false;
    // 连击光框（四边柔光）和放射光（垫在玩法后面）
    this.frame = box('frame', this.under, Screen.W, Screen.H);
    for (const sx of [-1, 1]) at(img(this.frame, 'kit/fx_glow', 300, Screen.H * 1.2, 'side'), (sx * Screen.W) / 2, 0);
    for (const sy of [-1, 1]) at(img(this.frame, 'kit/fx_glow', Screen.W * 1.2, 280, 'cap'), 0, (sy * Screen.H) / 2);
    opacity(this.frame).opacity = 0;
    const raysS = Math.hypot(Screen.W, Screen.H) * 1.15;
    this.feverRays = img(this.under, 'kit/fx_rays', raysS, raysS, 'rays');
    opacity(this.feverRays).opacity = 0;

    // ---- 收成花廊（docs/ux/game.md）：顶栏下面一条格子花架，上方居中的页签写「收了几盆 / 要收几盆」，
    // 一排小藤篮横向铺满，收一盆就有一篮插上那种花（撤销、复活重画时照局面补上）
    const rowH = 118;
    const rowW = Screen.W - 32;
    const tabW = 190;
    const tabH = tabW * TAB_ASPECT;
    const rowY = hudY - h / 2 - 12 - tabH + 10 - rowH / 2;
    // 页签垫在底板后面，下沿压进底板的木框里
    at(propTab(this.stage, tabW), 0, rowY + rowH / 2 + tabH / 2 - 12);
    at(propShelf(this.stage, rowW, rowH), 0, rowY);
    // 页签的字单独放一层（压在底板上面）
    this.progress = text(this.stage, `${this.total}/${this.total}`, 38, { color: hex('#7A4A1E'), outline: null });
    at(this.progress.node, 0, rowY + rowH / 2 + tabH / 2 - 8);
    fit(this.progress, tabW - 50, 38, 24);
    // 一格一个盆：格子少的时候不摊太开（间距最多 110），整排居中；满盆的花冠比盆宽，盆沿宽取间距的七成
    const span = rowW - 56;
    const step = Math.min(110, span / this.total);
    const bx0 = -(step * this.total) / 2;
    const bs = Math.min(60, step * 0.7);
    // 盆底落在底板下沿的木搁板上
    const baseY = rowY - rowH / 2 + 22;
    this.baskets = [];
    // 计时无尽：只画这一轮收了的（第 11 盆起花廊清空重来）
    const filled = this.arg.endless ? (this.s.done === 0 ? 0 : ((this.s.done - 1) % ENDLESS_ROW) + 1) : this.s.done;
    const base = this.arg.endless ? this.s.done - filled : 0;
    for (let i = 0; i < this.total; i++) {
      const x = bx0 + step * (i + 0.5);
      const got = i < filled;
      const node = propSlot(this.stage, bs, got ? this.s.collected[base + i] : -1);
      at(node, x, baseY);
      this.baskets.push({ node, x, y: baseY, s: bs, got });
    }

    // ---- 场地：收花篮和连击计之间的全部高度（玩法）
    this.fieldTop = rowY - rowH / 2 - 12;
    this.fieldBottom = this.comboY + 40;
    const fh = this.fieldTop - this.fieldBottom;
    at(this.feverRays, 0, (this.fieldTop + this.fieldBottom) / 2);
    const holder = box('fieldHolder', this.stage, Screen.W, fh);
    at(holder, 0, (this.fieldTop + this.fieldBottom) / 2);
    const ui0 = App.config.ui;
    this.board = new Board(holder, Screen.W - 16, fh, this.s, ui0.board, ui0.flowers, {
      onMove: (from, first, to) => this.guideAllows(from, first, to) && this.doMove(from, first, to),
      canGrab: (rope, first) => this.guide.length === 0 || (this.guide[0][0] === rope && this.guide[0][1] === first),
      onGrab: () => this.clearHint(),
      onCollect: (x, y, color, count, size) => this.collected(x, y + (this.fieldTop + this.fieldBottom) / 2, color, count, size),
      canTouch: () => !this.arg.demo && !this.ended && !this.paused && this.s.status === Status.PLAYING && !this.tutorNode && !this.skillBusy() && !this.finishMove,
      // 拿起、落下轻震一下，收满一盆震得重一点
      sound: (n) => {
        sfx(n);
        if (n === 'bo' || n === 'bowl') buzz('light');
        else if (n === 'bowlDone') buzz('medium');
      },
    });
    this.board.build(this.s, intro);
    // 开局说明（game_ui.json 的 captions：关卡号 → 文案键）：场地下面一行字，不弹窗；收了第一盆就收掉
    this.captionNode = null;
    const cap = this.arg.daily || this.arg.demo || this.arg.special || this.arg.endless ? undefined : App.config.ui.captions[String(this.arg.level)];
    // 存钱罐奖励关没有别的说明时，说一句收满多得多少金币
    const capText = cap ? tr(cap) : this.piggy >= 0 ? tr('UI_PIGGY_TIP', App.config.eco.piggy?.coins ?? 0) : '';
    if (capText && this.s.done === 0) {
      const l = text(this.stage, capText, 34, { color: COLOR.white, outline: COLOR.navy, outlineWidth: 3, width: Math.min(700, Screen.W - 40), lineHeight: 44 });
      at(l.node, 0, this.fieldBottom + 70);
      this.captionNode = l.node;
      if (intro) fx.fadeIn(l.node, 0.3, 0.5);
    }
    this.shownDone = this.s.done;
    this.refreshHud();
    this.refreshSkills();
  }

  private buildSkill(id: string, x: number, y: number): void {
    const S = SKILL_S;
    const node = img(this.stage, 'skin/f_skill', S, S, id);
    at(node, x, y);
    const icon = img(node, `icon/skill_${id}`, 76, 76, 'icon');
    at(icon, 0, 11);
    const name = text(node, skillName(id), 22);
    at(name.node, 0, -37);
    // 字可以比键宽一点（键间空 SKILL_GAP），两个相邻的字之间还留 12；字号不缩（12-03 西 / 俄 / 葡语被缩到 20）
    fit(name, S + SKILL_GAP - 12, 22, 15);
    const badge = slice(node, 'kit/tag_red', BADGE_W, BADGE_H, 'badge');
    at(badge, S / 2 - BADGE_W / 2 + 8, S / 2 - 10);
    const count = text(badge, '', 24);
    at(count.node, 0, 2);
    // 没库存：右上角一枚金黄小牌 + 视频图标 = 点了看广告领（主人 2026-12-02：不再写 FREE）；这一版没广告时是绿色加号（点了金币买）
    const plus = box('more', node, 52, 40);
    at(plus, S / 2 - 14, S / 2 - 10);
    const adTag = slice(plus, 'kit/tag_amber', 52, 40, 'ad');
    at(img(adTag, 'kit/ic_video', 30, 26, 'icon'), 0, 2);
    const buyKey = keyButton(plus, 'green', 'kit/ic_plus', 42, null, 0.56);
    buyKey.name = 'buy';
    const lock = box('lock', node, S, S);
    at(img(lock, 'kit/ic_lock', 38, 38, 'icon'), 0, 12);
    const lockLabel = text(lock, tr('H_ENTRY_LOCKED', Skills.unlockLevel(App.config.eco, id)), 20);
    at(lockLabel.node, 0, -37);
    fit(lockLabel, S - 8, 22, 14);
    onTap(node, () => Flow.useSkill(this, id));
    this.skillNodes.set(id, { node, icon, count, lock, plus, name: name.node, badge });
  }

  /** 技能键：没解锁灰 + 锁；有库存写数量；没库存换看广告小牌（没广告的版本是绿色加号，点了去买）。
   * 前几关的免费次（Skills.levelFree / freeDaily）照旧生效，只是不再在键上写 FREE（主人 2026-12-02：写着 FREE 却点不动——那是本关次数用满了） */
  refreshSkills(): void {
    const save = App.save.data;
    const eco = App.config.eco;
    const lvl = this.arg.daily ? save.level : Math.max(save.level, this.arg.level);
    for (const [id, v] of this.skillNodes) {
      const unlocked = Skills.isUnlocked(eco, id, App.unlockLevel(lvl));
      v.lock.active = !unlocked;
      (v.icon.getComponent(Sprite) as Sprite).grayscale = !unlocked;
      opacity(v.icon).opacity = unlocked ? 255 : 110;
      v.name.active = unlocked;
      const n = Skills.count(save, id);
      // 没库存时看能不能用：'' = 有免费次（不贴牌，点了直接用）；'limit' = 本关次数用满（不贴牌、键变淡）；'empty' = 贴看广告小牌
      const why = n > 0 ? '' : Skills.canUse(save, eco, id, this.used[id] ?? 0, this.freeLevelId, this.usedAll);
      v.badge.active = unlocked && n > 0;
      v.plus.active = unlocked && n <= 0 && why === 'empty';
      if (unlocked && why === 'limit') opacity(v.icon).opacity = 110;
      const ads = App.platform.hasCapability('ads') && App.platform.adsAvailable();
      (v.plus.getChildByName('ad') as Node).active = ads;
      (v.plus.getChildByName('buy') as Node).active = !ads;
      v.count.string = String(Math.min(n, App.config.ui.badgeCap));
      fit(v.count, SKILL_S - 26, 24, 16);
      const bw = Math.max(BADGE_W, Math.round(textWidth(v.count) + 20));
      resizeSlice(v.badge, bw, BADGE_H);
      at(v.badge, SKILL_S / 2 - bw / 2 + 8, SKILL_S / 2 - 10);
    }
    // 撤销：没得撤销时变灰
    const u = this.skillNodes.get('undo');
    if (u && !u.lock.active) {
      const off = this.undoStack.length === 0;
      (u.icon.getComponent(Sprite) as Sprite).grayscale = off;
      opacity(u.icon).opacity = off ? 120 : 255;
    }
  }

  /** 进度、死局时救场技能发光 + 小手（docs/01 1.5） */
  refreshHud(): void {
    this.progress.string = this.progressText();
    this.coinsCap.set(fmtCoins(App.save.data.coins));
    const cfg = App.config.ui.tray;
    const playing = this.s.status === Status.PLAYING;
    const nudge = playing && this.moved && this.dead;
    const hand = nudge ? (cfg.nudgeHand.find((id) => this.skillUsable(id)) ?? null) : null;
    this.pointSkill(hand);
    for (const [id, v] of this.skillNodes) {
      const on = nudge && !v.lock.active && cfg.rescueSkills.includes(id);
      if (on && !this.nudged.has(id)) {
        this.nudged.add(id);
        fx.breathe(v.icon, 0.12, 0.6);
      } else if (!on && this.nudged.has(id)) {
        this.nudged.delete(id);
        Tween.stopAllByTarget(v.icon);
        v.icon.setScale(1, 1, 1);
      }
    }
  }

  private skillUsable(id: string): boolean {
    const v = this.skillNodes.get(id);
    if (!v || v.lock.active) return false;
    const why = Skills.canUse(App.save.data, App.config.eco, id, this.used[id] ?? 0, this.freeLevelId, this.usedAll);
    return (why === '' || why === 'empty') && Flow.hasEffect(this, id) === null;
  }

  private pointSkill(id: string | null): void {
    const node = id === null ? null : (this.skillNodes.get(id)?.node ?? null);
    if (this.pointedNode === node) return;
    this.pointedNode?.getChildByName('finger')?.destroy();
    this.pointedNode = node;
    if (node) addFinger(node);
  }

  // ---------------------------------------------------------------- 输入（玩法）

  /** 走一步（手势、代打、演示都走这里）：走不了返回 false */
  /** 计时无尽：换绳表里没收的还不够两批就再接一批（docs/01 4.17） */
  private feedEndless(): void {
    const c = App.config.eco.endless;
    if (!this.arg.endless || !c) return;
    while (this.endlessWaves.length < this.s.done + c.batch * 2) Endless.more(this.endlessWaves, c, this.endlessRng, App.config.levels.waveMix, this.endlessPal);
  }

  doMove(from: number, first: number, to: number): boolean {
    if (this.ended || this.paused || this.s.status !== Status.PLAYING) return false;
    this.feedEndless();
    if (this.kindBannerNode) this.dismissKindBanner();
    const snap = this.s.clone();
    const ev = Rules.move(this.s, from, first, to);
    if (ev.length === 0) return false;
    this.undoStack.push(snap);
    this.steps++;
    if (this.guide.length > 0) {
      this.guide.shift();
      if (this.guide.length === 0) {
        PlayerData.markTip(App.save.data, 'guide_1');
        App.save.write();
        App.platform.track('tutorial_complete', { tutorial: 'guide_1' });
      }
    }
    this.clearHint();
    if (!this.moved) {
      this.moved = true;
      Flow.onFirstMove(this);
    }
    this.dead = false;
    this.play(ev, snap);
    this.refreshSkills();
    return true;
  }

  /**
   * 收尾自动走（docs/01 1.9）：玩家走完一步、动画停下以后，如果走一步就能过关，替玩家拿起那一段、悬一下再放下，不用再点。
   * 演示、连打、分步教学、无尽不管；玩家手里拿着花时不抢
   */
  private autoFinish(dt: number): void {
    const a = this.arg;
    const c = App.config.ui.finish;
    if (a.demo || a.endless || App.flags.autoplay || this.guide.length > 0 || this.s.status !== Status.PLAYING) {
      this.finishCheck = false;
      this.finishMove = null;
      return;
    }
    if (this.board.busy) return;
    if (!this.finishMove) {
      if (!this.finishCheck || this.board.holding || this.tutorNode) return;
      this.finishCheck = false;
      const m = Rules.finishingMove(this.s, c.maxLeft);
      if (!m) return;
      this.finishMove = m;
      this.finishT = 0;
      this.finishLifted = false;
      this.clearHint();
      return;
    }
    this.finishT += dt;
    const m = this.finishMove;
    if (!this.finishLifted) {
      if (this.finishT < c.after) return;
      if (!this.board.autoPick(m[0], m[1])) {
        this.finishMove = null;
        return;
      }
      this.finishLifted = true;
      this.finishT = 0;
    } else if (this.finishT >= c.lift) {
      this.finishMove = null;
      if (!this.doMove(m[0], m[1], m[2])) this.board.cancelGrab();
    }
  }

  /** 代打两步之间想多久：大多 0.6–1.4 秒，偶尔多想一会儿 */
  private humanPause(): number {
    const r = Math.random();
    return r < 0.12 ? 1.6 + Math.random() * 1.2 : 0.6 + Math.random() * 0.8;
  }

  /**
   * 第 1 关分步教学（docs/ux/game.md）：第一次打第 1 关时，按参考解带着走到收第一盆为止，每一步只让拿指定的那段、只能放到指定的绳，
   * 之后自由操作。教完（收第一盆）才记 seenTips.guide_1，重玩不再教。
   * 续局（issue #23）：从开局按参考解重放，找到和现场一样的那一步，接着教剩下的；对不上（撤销到别处等）就不教
   */
  private guideSteps(): Move[] {
    const a = this.arg;
    if (a.level !== 1 || a.daily || a.demo || a.special || a.endless || App.flags.autoplay) return [];
    if (PlayerData.tipSeen(App.save.data, 'guide_1')) return [];
    // 没走过步：现在的局面就是开局；续局：开局时多给的白绳（连输易化）不知道几根，0–3 根挨个试
    const starts = this.moved ? [0, 1, 2, 3].map((e) => GameState.fromLevel(this.lv, e)) : [this.s.clone()];
    const cur = Rules.key(this.s);
    for (const st of starts) {
      let from = Rules.key(st) === cur ? 0 : -1;
      const out: Move[] = [];
      for (const m of this.lv.ref) {
        out.push(m);
        const ev = Rules.move(st, m[0], m[1], m[2]);
        if (ev.length === 0) break;
        if (ev.some((e) => e.type === 'collect')) break;
        if (from < 0 && Rules.key(st) === cur) from = out.length;
      }
      if (from >= 0) return out.slice(from);
    }
    return [];
  }

  /** 教学中只能走指定的那一步（拿对了、放错了绳：花弹回去） */
  private guideAllows(from: number, first: number, to: number): boolean {
    const g = this.guide[0];
    return !g || (g[0] === from && g[1] === first && g[2] === to);
  }

  /**
   * 局面变了（走一步、用道具、撤销、复活）：在算的旧求解作废；还没圈上的提示技能请求一起取消，不扣次数；
   * 已经亮着的提示也撤掉（用收盆、加绳以后旧提示还圈在原来的位置，绳一挪就对不上了）
   */
  private changed(): void {
    this.ver++;
    if (this.hintNode) this.clearHint();
    if (this.hintWant === 'skill') {
      this.hintWant = null;
      this.hintPay = null;
    }
    this.saveRun();
  }

  /** 主线走过步、还在打：把现场写下来（App 被关掉后能续，services/run.ts）。过关、输了时不写，Flow.endRun 清掉 */
  private saveRun(): void {
    const a = this.arg;
    if (this.ended || a.daily || a.demo || a.special || a.endless) return;
    // 在打，或者没步可走的卡住（还能用道具救，不是结算了的输；复查 issue #9）
    const s = this.s;
    if (s.status !== Status.PLAYING && !(s.status === Status.LOST && s.loseReason === LoseReason.STUCK)) return;
    // 还没走第一步：只有用了道具的才存（fresh）。道具扣了、棋盘变了，不存的话被关掉后白扣（复查 issue #6）；
    // 这时存档没有 playing（还不算开局，不扣命），第一步走了才记
    const fresh = !this.moved;
    if (fresh && this.usedAll === 0) return;
    if (App.save.data.playing !== (fresh ? 0 : a.level)) return;
    writeRun({
      v: 1,
      level: a.level,
      variant: this.variant,
      state: Rules.saveState(this.s),
      undo: this.undoStack.slice(-RUN_UNDO).map((u) => Rules.saveState(u)),
      used: { ...this.used },
      freebies: this.freebies,
      extras: this.extras,
      steps: this.steps,
      combo: this.combo.save(),
      clock: this.clock,
      ...(fresh ? { fresh: true } : {}),
    });
  }

  /** 用道具等改了局面的操作：算出事件并播（道具不能撤销） */
  act(step: () => GameEvent[]): void {
    const before = this.s.clone();
    const ev = step();
    this.undoStack = [];
    this.dead = false;
    this.play(ev, before);
    this.refreshSkills();
  }

  /** 玩法：按事件播表现（命中 = 收一盆：规则收盆时 scoreCombo 记连击，播到 collected() 时出效果；赢了先 Flow.win 入账，celebrate 后出结算页；输了 Flow.lose） */
  /** before：走这一步之前的局面（规则在 this.s 上原地改，动画的起点要按走之前的绳位算） */
  play(events: GameEvent[], before?: GameState): void {
    // 连击当场算（动画播到时只出效果）：过关结算、续局现场都不用等动画
    for (const e of events) if (e.type === 'collect') this.comboHits.set(e.count, this.scoreCombo());
    this.changed();
    let t = 0;
    // 计时无尽：每收一盆加 perPot 秒，换绳接着补
    const ec = App.config.eco.endless;
    if (this.arg.endless && ec) {
      const add = events.filter((e) => e.type === 'collect').length * ec.perPot;
      this.s.clock += add;
      this.s.bonus += add;
      this.feedEndless();
    }
    const added = events.find((e) => e.type === 'addRope');
    if (added && added.type === 'addRope') {
      this.board.added(this.s, added.rope);
      sfx('rope');
      t = 0.4;
    } else if (events.some((e) => e.type === 'move' || e.type === 'fill')) t = this.board.animate(events, this.s, before);
    for (const e of events) {
      if (e.type === 'win') {
        this.ended = true;
        // 先入账、清续局现场（动画中途强退也不会退回上一步、丢奖励或重发），最后一束花飞进篮子、庆祝完再出结算页
        const present = Flow.win(this);
        fx.delay(this.fly, t + 0.6, () => {
          this.celebrate();
          fx.delay(this.fly, 1.2, present);
        });
      } else if (e.type === 'lose') {
        fx.delay(this.fly, t + 0.3, () => Flow.lose(this));
      }
    }
    this.refreshHud();
    this.finishCheck = this.s.status === Status.PLAYING;
    // 死局提醒：分帧算（pumpSolver），预算见 levels.json 的 deadBudget
    this.deadPending = this.s.status === Status.PLAYING && !this.arg.demo;
  }

  /** 第 i 个篮子插上一束花：原地重画成装着花的篮子，弹一下、冒星光 */
  private fillBasket(i: number, color: number): void {
    const b = this.baskets[i];
    if (!b || b.got) return;
    b.got = true;
    propSlot(null, b.s, color, b.node);
    fx.squash(b.node, 0.8);
    const cy = b.y + fullPotLift(b.s);
    fx.sparkle(this.fly, b.x, cy, 10, b.s * 1.5, COLOR.yellow, 26);
    fx.ring(this.fly, b.x, cy, b.s * 0.6, b.s * 2.4, COLOR.yellow, 0.35);
  }

  /**
   * 收了一盆（场地播到盆口冒出花束时调，docs/ux/game.md）：绳上方飘一句夸奖，花束沿弧线飞进下一个空篮子，
   * 篮子弹一下、顶栏进度 +1；算一次连击
   */
  private collected(x: number, y: number, color: number, count: number, size: number): void {
    // 计时无尽：花廊一轮 ENDLESS_ROW 格，满了清空接着收（页签写一共收了几盆）
    const n = this.arg.endless ? ((count - 1) % ENDLESS_ROW) + 1 : Math.min(count, this.total);
    if (this.arg.endless && n === 1 && count > 1) {
      for (const bk of this.baskets) {
        bk.got = false;
        propSlot(null, bk.s, -1, bk.node);
      }
    }
    const b = this.baskets[n - 1];
    if (this.captionNode?.isValid) {
      const cn = this.captionNode;
      this.captionNode = null;
      tween(opacity(cn)).to(0.3, { opacity: 0 }).call(() => cn.destroy()).start();
    }
    // 满盆的花：从绳上那个盆的位置起飞（场地已经把它换成满盆、同样大小），先往上一提，再沿弧线飞进那一格
    const bq = drawFullPot(this.fly, color, size);
    at(bq, x, y);
    const word = text(null, tr(`UI_PRAISE_${((count - 1) % 4) + 1}`), 48, { color: COLOR.yellow, outline: COLOR.navy, outlineWidth: 5 });
    const half = Screen.W / 2 - 110;
    fx.floatUp(this.fly, word.node, Math.max(-half, Math.min(half, x)), y + size * 0.9 + 30, 56, 0.85);
    const land = (): void => {
      bq.destroy();
      // 计时无尽的页签写一共收了几盆（n 只是这一轮的第几格）
      this.shownDone = Math.max(this.shownDone, this.arg.endless ? count : n);
      this.progress.string = this.progressText();
      fx.squash(this.progress.node, 1.2);
      this.fillBasket(n - 1, color);
      sfx('coin');
      buzz('light');
    };
    if (b) {
      tween(bq)
        .to(0.12, { position: new Vec3(x, y + 26, 0), scale: new Vec3(1.06, 1.06, 1) }, { easing: 'quadOut' })
        .call(() => fx.flyArc(bq, b.x, b.y + fullPotLift(b.s), 0.48, 80, 'quadInOut', land, b.s / size))
        .start();
    } else land();
    this.comboAt = this.clock;
    const hit = this.comboHits.get(count);
    this.comboHits.delete(count);
    if (hit) this.showCombo(hit, x, y);
  }

  /**
   * 撤销：退回上一步之前的局面，整个重画（连击当场断）。每走一步前存了快照，可以连续退。
   * 卡住（没步可走）或死局时一次退到最近一个还能过的局面（docs/01 1.7），只算用一次。
   * pay 在真的退的那一刻调（扣次数），返回 false 就不退：卡住时要分帧算退几步，原来先扣、算完才退，
   * 算的时候被强退，扣掉的次数已经存了、局面却没退（复查 issue #1）。退了（或排上了）返回 true
   */
  undo(pay: () => boolean): boolean {
    if (this.undoStack.length === 0) return false;
    // 卡住或死局：退几步要搜（Solver.safeReturnSteps），分帧算好再扣、再退；平时当场扣、退一步
    if (this.dead || !Rules.hasMove(this.s)) {
      this.undoWant = pay;
      return true;
    }
    if (!pay()) return false;
    this.undoBack(1);
    return true;
  }

  /** 退 back 步（快照出栈），整个重画（连击当场断） */
  private undoBack(back: number): void {
    let snap: GameState | undefined;
    for (let i = 0; i < back; i++) snap = this.undoStack.pop() ?? snap;
    if (!snap) return;
    // 倒计时不倒回去；退掉的那几步收盆加的秒数减掉（计时无尽，不然撤销再收同一盆又加一次）。
    // 减完最多留到 1 秒（不当场结束），但不会比撤销前还多：没退掉收盆的撤销时间一点不变
    const cur = this.s.clock;
    snap.clock = cur === Infinity ? Infinity : Math.max(Math.min(cur, 1), cur - (this.s.bonus - snap.bonus));
    // 实验：翻开过的问号花退回去也是翻开的（docs/01 1.7，levels.json 的 undoKeepsReveal）
    if (App.config.levels.undoKeepsReveal) Rules.keepRevealed(this.s, snap);
    this.s = snap;
    // 先断连击再存现场：撤销就断，存的现场里连击也得是断的（原来先存后断，撤销后马上重启会把断掉的连击续回来，复查 issue #8）
    this.combo.miss();
    this.changed();
    this.dead = false;
    this.deadPending = true;
    this.setFever(-1, COLOR.white);
    this.layout(false);
    fx.flash(this.fly, Screen.W, Screen.H, 60);
  }

  /** 直接收盆（docs/01 1.7）：分帧挑一盆（补完不是死局的、缺得最少的），挑好那一刻 pay（扣次数）再补；算的时候再点不算 */
  requestFill(pay: () => boolean): void {
    this.fillWant = pay;
  }

  /** 正在算直接收盆、卡住时的撤销 */
  skillBusy(): boolean {
    return this.fillWant !== null || this.undoWant !== null;
  }

  /** 屏幕尺寸变了（Shell.relayout）：这一局不重开，按当前局面重排（同撤销）；正在播动画就等播完再排 */
  override relayout(): boolean {
    // 已经结束（过关庆祝、输了的弹窗）：不重排，离开时整页重建
    if (this.ended || !this.s) return false;
    for (const n of [this.node, this.bg, this.under, this.stage, this.fly]) size(n, Screen.W, Screen.H);
    const go = () => {
      if (!this.node?.isValid || !this.s || ui.currentName !== 'game') return;
      if (this.board.busy || this.board.holding) {
        fx.delay(this.node, 0.3, go);
        return;
      }
      this.layout(false);
    };
    go();
    return true;
  }

  /** 复活等改了局面以后：整个重画 */
  resync(): void {
    this.undoStack = [];
    this.changed();
    this.dead = false;
    this.deadPending = true;
    this.layout(false);
  }

  /**
   * 提示技能：圈出该拿的那一段和该放的绳（分帧算，算好就圈；能不能用在 Flow.hasEffect 里先查过）。
   * pay 在真的圈上的那一刻调（扣次数），返回 false 就不圈；算的时候局面变了、算出来没步可走都不调
   */
  showSkillHint(pay: () => boolean): void {
    this.hintWant = 'skill';
    this.hintPay = pay;
  }

  /** 提示正在算，或者技能提示已经亮着：再点提示键不扣、不重算 */
  hintBusy(): boolean {
    return this.hintWant === 'skill' || (this.hintNode !== null && this.hintFromSkill);
  }

  /** 这个局面是不是死局：算过的直接用，没算过当场算（撤销退几步、直接收盆挑盆时用，记进缓存） */
  isDead(st: GameState): boolean {
    const k = Rules.key(st);
    let v = this.deadCache.get(k);
    if (v === undefined) {
      v = Solver.deadEnd(st, App.config.levels.deadBudget);
      this.deadCache.set(k, v);
    }
    return v;
  }

  /** 每帧：接着跑没跑完的求解；没有就按需要开一个（先查死局，再算提示）。局面变了的旧求解丢掉 */
  private pumpSolver(): void {
    if (this.s.status !== Status.PLAYING) {
      this.job = null;
      return;
    }
    if (this.job && this.job.ver !== this.ver) this.job = null;
    if (!this.job) this.job = this.nextJob();
    // 每展开一个局面就看一次表：原来一批 16 个局面跑完才看，复杂局面一批能到几十毫秒、超过预算好几倍（复查 issue #1）
    const end = Date.now() + SOLVE_MS;
    while (this.job) {
      const j = this.job;
      const r = j.it.next();
      if (r.done) {
        this.job = null;
        j.done(r.value);
        // 算完一个，这一帧还有时间就接着下一个（多半是缓存里的，马上就好）
        this.job = Date.now() < end ? this.nextJob() : null;
        continue;
      }
      if (Date.now() >= end) break;
    }
  }

  private nextJob(): GamePage['job'] {
    const cfg = App.config.levels;
    const ver = this.ver;
    // 卡住时的撤销：算退几步（快照列表拷一份，算的时候不会变）
    if (this.undoWant) {
      return solveJob(ver, Solver.safeReturnSteps(this.undoStack.slice(), cfg.deadBudget, cfg.deadUndoMax, this.deadCache), (back: number) => {
        const pay = this.undoWant;
        this.undoWant = null;
        if (!pay || !pay()) {
          // 扣不成（极少见）：局面没变，重新查一次死局，照常弹「卡住了」
          this.deadPending = true;
          return;
        }
        // 扣次数（存档）和退回去的局面（续局现场，undoBack → changed）在同一帧写
        this.undoBack(Math.max(1, back));
        this.refreshSkills();
      });
    }
    // 直接收盆：挑一盆，挑好扣次数再补；补哪盆都会卡死就不补、不扣
    if (this.fillWant) {
      return solveJob(ver, Solver.bestFillSteps(this.s.clone(), cfg.deadBudget, this.deadCache), (i: number) => {
        const pay = this.fillWant;
        this.fillWant = null;
        if (i < 0) {
          ui.toast(tr('UI_FILL_UNSAFE'));
          return;
        }
        if (!pay || !pay()) return;
        this.act(() => Rules.fillPot(this.s, i));
      });
    }
    if (this.deadPending) {
      this.deadPending = false;
      const k = Rules.key(this.s);
      const apply = (dead: boolean) => {
        this.deadCache.set(k, dead);
        this.dead = dead;
        this.refreshHud();
        if (dead) Flow.deadEnd(this);
      };
      const hit = this.deadCache.get(k);
      if (hit !== undefined) {
        apply(hit);
        return this.nextJob();
      }
      return solveJob(ver, Solver.deadEndSteps(this.s.clone(), cfg.deadBudget), apply);
    }
    if (this.hintWant) {
      const want = this.hintWant;
      const k = Rules.key(this.s);
      const apply = (m: Move | null) => {
        this.hintCache.set(k, m);
        if (this.hintWant !== want) return;
        this.hintWant = null;
        const pay = this.hintPay;
        this.hintPay = null;
        if (!m) {
          if (want === 'skill') ui.toast(tr('UI_HINT_EMPTY'));
          return;
        }
        // 自动亮的：算好时玩家正拿着花、正在播动画就不亮了（等下次闲着）
        if (want === 'idle' && (this.hintNode || this.board.busy || this.board.holding || this.dead)) return;
        // 技能提示：真的圈上这一刻才扣次数，扣不成就不圈
        if (want === 'skill' && pay && !pay()) return;
        this.clearHint();
        this.hintNode = this.board.hint(m);
        this.hintFromSkill = want === 'skill';
      };
      const hit = this.hintCache.get(k);
      if (hit !== undefined) {
        apply(hit);
        return null;
      }
      return solveJob(ver, Solver.hintSteps(this.s.clone(), cfg.hintBudget, cfg.hintBeam), apply);
    }
    return null;
  }

  // ---------------------------------------------------------------- 连击（底座：换玩法照用，玩法只管在「命中」时调 hitCombo）

  /** 连击按步数的窗口：容量 + base + 关卡难度（economy.json 的 combo.stepWindow） */
  private comboSteps(): number {
    return stepWindowFor(App.config.eco.combo, Rules.maxCap(this.s), this.lv.kind);
  }

  /** 收了一盆：记一次连击（连击送卡当场发，提示晚半拍出） */
  private scoreCombo(): HitResult {
    const r = this.combo.hit(this.clock, App.config.eco.combo, this.rng, this.arg.daily === true, this.steps, this.comboSteps());
    if (r.card) Flow.comboCard(this);
    return r;
  }

  /** 连击的效果（动画播到收盆那一刻） */
  private showCombo(r: HitResult, x = 0, y = this.comboY): void {
    const eco = App.config.eco;
    if (this.ended && this.s.status !== Status.WON) return;
    if (r.tier >= 0) sfx('hit', r.count - eco.combo.startAt);
    if (r.count >= 2) buzz('light');
    if (r.tier < 0) {
      this.comboRow.active = false;
      if (r.count >= 2) this.hitPop(`×${r.count}`, 30 + r.count * 4);
      return;
    }
    const col = COMBO_COLORS[r.tier] ?? COLOR.white;
    const was = this.comboRow.active && !this.comboBreaking;
    this.comboBreaking = false;
    this.comboRow.active = true;
    const dw = artNumber(this.comboNum, `×${r.count}`, 88, 'left');
    const groupW = this.comboWordW + 16 + dw;
    at(this.comboWord, -groupW / 2, 0);
    at(this.comboNum, -groupW / 2 + this.comboWordW + 16, 0);
    if (r.coins > 0) {
      const cl = text(null, `+${r.coins}`, 28, { color: COLOR.yellow });
      at(img(cl.node, 'icon/coin', 28, 28, 'coin'), -34, 0);
      fx.floatUp(this.fly, cl.node, groupW / 2 + 50, this.comboY - 10, 26, 0.6);
    }
    if (!was) {
      Tween.stopAllByTarget(this.comboRow);
      Tween.stopAllByTarget(opacity(this.comboRow));
      at(this.comboRow, 0, this.comboY);
      opacity(this.comboRow).opacity = 255;
      fx.popIn(this.comboRow, 0, 0.25);
    }
    // 数字砸下来：放大 2 倍、略歪，回弹到正
    const ln = this.comboNum;
    Tween.stopAllByTarget(ln);
    ln.setScale(2, 2, 1);
    ln.angle = (Math.random() - 0.5) * 8;
    tween(ln).to(0.26, { scale: new Vec3(1, 1, 1), angle: 0 }, { easing: 'backOut' }).start();
    const bd = this.comboBadge;
    Tween.stopAllByTarget(bd);
    bd.setScale(1.14, 1.14, 1);
    tween(bd).to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();
    fx.sparkle(this.fly, 0, this.comboY, 6 + Math.min(r.count, 10), 110, col, 28);
    fx.glowPop(this.under, x, y, 300 + r.tier * 40, col, 0.3, 240);
    fx.ring(this.under, x, y, 80, 280 + r.tier * 40, col);
    fx.punch(this.stage, 1.008 + r.tier * 0.004);
    this.setFever(r.tier, col);
    this.pulseFrame();
    if (r.tier_up) this.praise(tr(eco.combo.tiers[r.tier].key), r.tier, col);
  }

  private hitPop(s: string, size0: number): void {
    const n = box('pop', null);
    artNumber(n, s, size0);
    n.angle = (Math.random() - 0.5) * 14;
    fx.floatUp(this.fly, n, 0, this.comboY - 6, 24, 0.5);
  }

  /** 连击满屏的常驻部分：四边光框、放射光、光点，随档位换色；tier < 0 全部收掉 */
  private setFever(tier: number, col: Color): void {
    if (tier === this.comboTier) return;
    this.comboTier = tier;
    this.comboColor = col;
    const fop = opacity(this.frame);
    const rop = opacity(this.feverRays);
    Tween.stopAllByTarget(fop);
    Tween.stopAllByTarget(rop);
    if (tier < 0) {
      this.frameHi = 0;
      tween(fop).to(0.3, { opacity: 0 }).start();
      tween(rop).to(0.4, { opacity: 0 }).start();
      return;
    }
    const f = FEVER[Math.min(tier, FEVER.length - 1)];
    for (const g of this.frame.children) (g.getComponent(Sprite) as Sprite).color = col;
    (this.feverRays.getComponent(Sprite) as Sprite).color = col;
    this.frameHi = f.frame;
    this.breatheFrame();
    tween(rop).to(0.4, { opacity: f.rays }).start();
    Tween.stopAllByTarget(this.feverRays);
    tween(this.feverRays).repeatForever(tween(this.feverRays).by(f.turn, { angle: -360 })).start();
  }

  private breatheFrame(): void {
    const op = opacity(this.frame);
    const hi = this.frameHi;
    const period = 1.1 - Math.max(0, this.comboTier) * 0.18;
    tween(op)
      .to(0.2, { opacity: hi })
      .call(() => {
        tween(op)
          .repeatForever(tween(op).to(period / 2, { opacity: Math.round(hi * 0.6) }).to(period / 2, { opacity: hi }))
          .start();
      })
      .start();
  }

  private pulseFrame(): void {
    if (this.frameHi <= 0) return;
    const op = opacity(this.frame);
    Tween.stopAllByTarget(op);
    op.opacity = 255;
    this.breatheFrame();
  }

  private spawnRise(): void {
    const tier = Math.max(0, this.comboTier);
    const s0 = 22 + Math.random() * 30;
    const n = fxImg(this.under, 'kit/fx_spark', s0, s0, 'rise');
    (n.getComponent(Sprite) as Sprite).color = this.comboColor;
    const x = (Math.random() - 0.5) * Screen.W;
    const y0 = Screen.bottom - 30;
    const y1 = Screen.bottom + Screen.H * (0.55 + Math.random() * 0.5);
    const dur = (1.5 + Math.random() * 0.9) * (1 - tier * 0.1);
    at(n, x, y0);
    const op = opacity(n);
    op.opacity = 235;
    tween(n)
      .to(dur, { position: new Vec3(x + (Math.random() - 0.5) * 90, y1, 0), angle: 200 }, { easing: 'quadOut' })
      .call(() => recycleFx(n))
      .start();
    tween(op).delay(dur * 0.55).to(dur * 0.45, { opacity: 0 }).start();
  }

  private boom(x: number, y: number, col: Color, loud = true, layer: Node = this.fly): void {
    fx.glowPop(layer, x, y, 380, col, 0.3);
    fx.ring(layer, x, y, 60, 420, col);
    fx.ring(layer, x, y, 30, 240, COLOR.white);
    fx.sparkle(layer, x, y, 26, 280, col, 52);
    fx.sparkle(layer, x, y, 12, 140, COLOR.white, 30);
    if (loud) sfx('firework');
  }

  /** 连击升档：夸奖词砸下来（中文用艺术字图），整屏闪、放射光、冲击波、屏幕震、彩纸；高档再放烟花 */
  private praise(word: string, tier: number, col: Color): void {
    const y = (this.fieldTop + this.fieldBottom) / 2;
    if (this.praiseNode?.isValid) this.praiseNode.destroy();
    const meter = opacity(this.comboBadge);
    Tween.stopAllByTag(PRAISE_TAG, meter);
    tween(meter).tag(PRAISE_TAG).to(0.08, { opacity: 0 }).delay(1.05).to(0.2, { opacity: 255 }).start();
    const holder = box('praise', this.fly, 420, 200);
    this.praiseNode = holder;
    at(holder, 0, y);
    const glow = img(holder, 'kit/fx_glow', 380, 200, 'glow');
    (glow.getComponent(Sprite) as Sprite).color = col;
    glow.setScale(0.3, 0.3, 1);
    tween(glow).to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    const star = img(holder, 'skin/j_burst', 190, 204, 'burst');
    star.setScale(0.2, 0.2, 1);
    tween(star).to(0.2, { scale: new Vec3(1.1, 1.1, 1) }, { easing: 'quadOut' }).to(0.12, { scale: new Vec3(1, 1, 1) }).start();
    tween(star).by(1.4, { angle: -50 }).start();
    const ww = 290;
    const node =
      language() === 'zh_CN'
        ? img(holder, `skin/j_praise_${tier + 1}`, ww, (ww * (tier === 2 ? 341 : 381)) / 660, 'word')
        : text(holder, word, 68, { color: PRAISE_FILL[tier] ?? COLOR.white, outline: COLOR.navy, outlineWidth: 6 }).node;
    at(node, 0, 6);
    node.setScale(2.4, 2.4, 1);
    node.angle = -8;
    const lop = opacity(node);
    lop.opacity = 0;
    tween(lop).to(0.08, { opacity: 255 }).start();
    tween(node)
      .to(0.15, { scale: new Vec3(0.9, 0.9, 1), angle: 0 }, { easing: 'quadIn' })
      .call(() => this.praiseImpact(y, tier, col))
      .to(0.14, { scale: new Vec3(1.06, 1.06, 1) }, { easing: 'quadOut' })
      .to(0.1, { scale: new Vec3(1, 1, 1) })
      .start();
    // 停一下，缩小飞进连击计
    fx.delay(this.fly, 0.9, () => {
      if (!holder.isValid) return;
      fx.flyArc(holder, 0, this.comboY, 0.3, 40, 'quadIn', () => {
        if (holder.isValid) holder.destroy();
        if (!this.comboRow.active) return;
        const bd = this.comboBadge;
        Tween.stopAllByTarget(bd);
        bd.setScale(1.3, 1.3, 1);
        tween(bd).to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        fx.sparkle(this.fly, 0, this.comboY, 12, 140, col, 32);
      }, 0.15);
      tween(opacity(holder)).delay(0.14).to(0.16, { opacity: 0 }).start();
    });
    sfx('tier', tier + 1);
  }

  private praiseImpact(y: number, tier: number, col: Color): void {
    const half = Screen.W / 2;
    const reach = Math.hypot(Screen.W, Screen.H);
    buzz(tier >= 2 ? 'heavy' : 'medium');
    fx.trauma(this.stage, 0.5 + tier * 0.12, 20);
    fx.flash(this.under, Screen.W, Screen.H, 90 + tier * 25, col);
    fx.rayBurst(this.under, 0, y, reach * 1.2, col, 0.6, 190);
    fx.ring(this.under, 0, y, 140, reach * 1.1, col, 0.55);
    fx.ring(this.under, 0, y, 100, 620, COLOR.white, 0.4);
    fx.sparkle(this.under, 0, y, 18 + tier * 4, 340, col, 44);
    const n = 16 + tier * 10;
    fx.cannon(this.under, -half - 10, this.fieldBottom - 20, 66, n, 900 + tier * 110);
    fx.cannon(this.under, half + 10, this.fieldBottom - 20, 114, n, 900 + tier * 110);
    const mid = (this.fieldTop + this.fieldBottom) / 2;
    const span = (this.fieldTop - this.fieldBottom) / 2;
    for (let i = 0; i < (tier >= 3 ? 5 : tier >= 2 ? 3 : 0); i++) {
      fx.delay(this.under, 0.12 + i * 0.14, () => {
        this.boom((Math.random() - 0.5) * (Screen.W - 160), mid + (Math.random() - 0.5) * span * 1.4, COMBO_COLORS[(tier + i) % COMBO_COLORS.length], i % 2 === 0, this.under);
      });
    }
  }

  /** 过关庆祝：闪白、放射光、震屏、两角喷彩纸、四发烟花；连击计和满屏收掉 */
  private celebrate(): void {
    this.comboRow.active = false;
    this.setFever(-1, COLOR.white);
    const mid = (this.fieldTop + this.fieldBottom) / 2;
    const half = Screen.W / 2;
    fx.flash(this.fly, Screen.W, Screen.H, 170);
    fx.rayBurst(this.fly, 0, mid, Math.hypot(Screen.W, Screen.H) * 1.2, COLOR.yellow, 0.8, 170);
    fx.ring(this.fly, 0, mid, 140, Screen.H * 1.2, COLOR.white, 0.6);
    fx.trauma(this.stage, 0.6, 20);
    fx.cannon(this.fly, -half - 10, this.fieldBottom - 20, 68, 60, 1250);
    fx.cannon(this.fly, half + 10, this.fieldBottom - 20, 112, 60, 1250);
    const cols = [new Color(255, 214, 64), new Color(110, 215, 255), new Color(255, 120, 200), new Color(140, 255, 120)];
    [[-160, mid + 200], [180, mid + 90], [-40, mid - 60], [150, mid - 220]].forEach(([x, y], i) => {
      fx.delay(this.fly, 0.1 + i * 0.2, () => {
        this.boom(x, y, cols[i]);
        buzz('light');
      });
    });
    buzz('heavy');
  }

  /** 好一会儿没收盆：连击条和背景特效悄悄淡出（连击本身还在，下一次在步数窗口内收盆接着数） */
  private fadeCombo(): void {
    this.comboBreaking = true;
    this.setFever(-1, COLOR.white);
    const row = this.comboRow;
    const op = opacity(row);
    Tween.stopAllByTarget(op);
    tween(op)
      .to(0.4, { opacity: 0 })
      .call(() => {
        this.comboBreaking = false;
        row.active = false;
        op.opacity = 255;
      })
      .start();
  }

  /** 断连：数字变灰，整块抖一下往下掉、淡出 */
  private missCombo(): void {
    const had = this.comboRow.active && !this.comboBreaking;
    this.combo.miss();
    this.setFever(-1, COLOR.white);
    if (!had) return;
    this.comboBreaking = true;
    for (const g of this.comboNum.children) {
      const sp = g.getComponent(Sprite);
      if (sp) sp.grayscale = true;
    }
    const row = this.comboRow;
    Tween.stopAllByTarget(row);
    const y = this.comboY;
    tween(row)
      .to(0.05, { position: new Vec3(-6, y, 0) })
      .to(0.05, { position: new Vec3(6, y, 0) })
      .to(0.05, { position: new Vec3(0, y, 0) })
      .to(0.25, { position: new Vec3(0, y - 24, 0) }, { easing: 'quadIn' })
      .call(() => {
        this.comboBreaking = false;
        row.active = false;
        at(row, 0, y);
        opacity(row).opacity = 255;
      })
      .start();
    const op = opacity(row);
    Tween.stopAllByTarget(op);
    tween(op).delay(0.15).to(0.25, { opacity: 0 }).start();
  }

  // ---------------------------------------------------------------- 每帧

  private update(dt: number): void {
    if (!this.node?.active || !this.s || this.ended) return;
    if (this.paused || ui.currentName !== 'game' || popupCount() > 0) return;
    this.clock += dt;
    this.board.tick(dt);
    // 连击到点就断
    if (this.comboRow.active && !this.comboBreaking && this.combo.broken(this.clock, App.config.eco.combo, this.steps, this.comboSteps())) this.missCombo();
    // 连击条和背景特效每次收盆亮 showSeconds 秒就淡出（连击本身还在，下一次收盆接着数、重新弹出，docs/01 4.10）
    else if (this.comboRow.active && !this.comboBreaking && this.clock - this.comboAt > (App.config.eco.combo.showSeconds ?? App.config.eco.combo.windowSeconds)) this.fadeCombo();
    if (this.comboTier >= 0) {
      this.riseT += dt * FEVER[Math.min(this.comboTier, FEVER.length - 1)].rise;
      while (this.riseT >= 1) {
        this.riseT -= 1;
        this.spawnRise();
      }
    }
    // 限时关：走第一步才开始走
    if (this.s.status === Status.PLAYING && this.moved) {
      const ev = Rules.tick(this.s, dt);
      if (ev.length) this.play(ev);
      this.syncClock();
    }
    // 闲着不点：亮提示（手里拿着花不算闲着）
    this.idle = this.board.holding ? 0 : this.idle + dt;
    const hint = App.config.ui.hint;
    // 前几关等得短；第一关一步还没走时几乎马上演示（开局引导）
    const early = this.arg.level <= hint.tutorialLevels;
    const wait = early ? (this.moved || this.arg.level > 1 ? hint.tutorialSeconds : hint.firstSeconds) : hint.seconds;
    // 死局不亮：能走的只有来回挪的那几步，指出来只会让人来回绕
    // 分步教学：一直圈着这一步（走完、拿起时撤掉，闲下来马上再圈下一步）
    if (this.guide.length > 0) {
      if (!this.hintNode && !this.board.busy && !this.board.holding && this.s.status === Status.PLAYING) this.hintNode = this.board.hint(this.guide[0]);
    } else if (!this.arg.demo && !App.flags.autoplay && !this.dead && !this.deadPending && !this.hintNode && !this.hintWant && !this.tutorNode && !this.board.busy && this.idle > wait && this.s.status === Status.PLAYING) {
      this.hintWant = 'idle';
    }
    this.pumpSolver();
    this.autoFinish(dt);
    if (this.tutor && !this.tutorNode) Flow.checkTutorial(this);
    // 玩法：演示（调试页）route 按参考解点、bot 机器人按提示点；连打（./run.sh auto、调试页「从这关连打」）也按提示点。
    // 直播录屏用：节奏像真人——想一会儿（随机）→ 像点选一样先拿起那一段、悬一下 → 放下；收了盆多停一下。画面上不出任何「电脑在打」的字
    const demo = this.arg.demo;
    if ((demo || App.flags.autoplay) && this.s.status === Status.PLAYING && !this.board.busy) {
      this.autoT += dt;
      if (this.autoMove) {
        if (this.autoT >= this.autoWait) {
          const m = this.autoMove;
          this.autoMove = null;
          this.autoT = 0;
          this.autoWait = this.humanPause();
          const done0 = this.s.done;
          if (!this.doMove(m[0], m[1], m[2])) this.board.cancelGrab();
          else if (this.s.done > done0) this.autoWait += 0.5 + Math.random() * 0.6;
        }
      } else if (this.autoT >= this.autoWait) {
        const m: Move | null | undefined = demo === 'route' ? this.lv.ref[this.demoStep] : Solver.hint(this.s, App.config.levels.hintBudget, App.config.levels.hintBeam);
        if (demo) this.demoStep++;
        // 机器人打一关最多 400 步：按提示绕圈子过不去就停
        if (m && !(demo === 'bot' && this.demoStep > 400)) {
          this.autoT = 0;
          if (this.board.autoPick(m[0], m[1])) {
            this.autoMove = m;
            this.autoWait = 0.28 + Math.random() * 0.22;
          } else {
            this.doMove(m[0], m[1], m[2]);
            this.autoWait = this.humanPause();
          }
        } else if (demo) Flow.demoStuck(this);
      }
    }
  }

  private syncClock(): void {
    const cap = this.clockCap;
    if (!cap) return;
    const sec = Math.ceil(this.s.clock);
    if (sec === this.clockSecond) return;
    this.clockSecond = sec;
    cap.set(mmss(this.s.clock));
    const warn = this.s.clock <= App.config.ui.clock.warn;
    if (warn) {
      fx.squash(cap.node, 1.12);
      sfx('tick');
    }
    if (warn !== this.clockWarn) {
      this.clockWarn = warn;
      cap.label.color = warn ? COLOR.red : COLOR.white;
    }
  }

  /** 顶栏的关卡号：难关、超难关描边换色，右边挂同色小牌子 */
  private levelTitle(levelName: string, hudY: number, midX: (w: number) => number, timed: boolean): void {
    const kind = this.arg.daily || this.arg.special || this.arg.endless ? 'normal' : levelKind(this.arg.level);
    const lv = text(this.stage, levelName, 30, kind === 'normal' ? {} : { outline: KIND_STYLE[kind].outline });
    const tw = textWidth(lv);
    this.kindTagNode = null;
    if (kind === 'normal') {
      at(lv.node, midX(tw), hudY);
      lv.node.active = !timed;
      return;
    }
    const tag = kindTag(this.stage, kind, 40);
    const tagW = (tag.getComponent(UITransform) as UITransform).width;
    const total = tw + 8 + tagW;
    const x0 = midX(total) - total / 2;
    at(lv.node, x0 + tw / 2, hudY);
    at(tag, x0 + tw + 8 + tagW / 2, hudY);
    lv.node.active = !timed;
    tag.active = !timed;
    this.kindTagNode = tag;
  }

  /** 开局说明看完后：难关、超难关出横幅 */
  showIntro(): void {
    const kind = this.arg.daily || this.arg.special || this.arg.endless ? 'normal' : levelKind(this.arg.level);
    if (kind === 'normal' || this.ended) return;
    const b = kindBanner(this.stage, kind, this.lv.target, Bonus.canDouble(App.save.data, App.config.eco, this.arg.level, kind));
    this.kindBannerNode = b;
    const y = Screen.H * 0.12;
    at(b, -Screen.W, y);
    sfx('warn');
    const cfg = App.config.ui.kindBanner;
    tween(b)
      .to(cfg.slideIn, { position: new Vec3(0, y, 0) }, { easing: 'backOut' })
      .delay(cfg.hold)
      .call(() => this.dismissKindBanner())
      .start();
  }

  private dismissKindBanner(): void {
    const b = this.kindBannerNode;
    if (!b || !b.isValid) return;
    this.kindBannerNode = null;
    Tween.stopAllByTarget(b);
    const tag = this.kindTagNode;
    const to = tag && tag.isValid && tag.active ? tag.position.clone() : new Vec3(Screen.W, b.position.y, 0);
    tween(b)
      .to(App.config.ui.kindBanner.fly, { position: to, scale: new Vec3(0.2, 0.2, 1) }, { easing: 'quadIn' })
      .call(() => {
        b.destroy();
        if (tag && tag.isValid) fx.squash(tag, 1.2);
      })
      .start();
  }

  /** 新技能教学：压暗全屏，只留这个技能键能点，上方一句「试试新技能」+ 手指 */
  startTutorial(id: string, onUse: () => void): void {
    const v = this.skillNodes.get(id);
    if (!v || this.tutorNode) return;
    this.clearHint();
    const layer = box('tutor', this.stage, Screen.W * 2, Screen.H * 2);
    this.tutorNode = layer;
    const shade = tint(layer, Screen.W * 2, Screen.H * 2, new Color(30, 16, 4, 160), 'shade');
    blockInput(shade);
    opacity(shade).opacity = 0;
    tween(opacity(shade)).to(0.2, { opacity: 255 }).start();
    const p = v.node.position;
    const ring = img(layer, 'kit/fx_ring', 190, 190, 'ring');
    (ring.getComponent(Sprite) as Sprite).color = new Color(255, 243, 107, 255);
    at(ring, p.x, p.y);
    fx.breathe(ring, 0.1, 0.8);
    const copy = img(layer, 'skin/f_skill', SKILL_S, SKILL_S, 'copy');
    at(copy, p.x, p.y);
    at(img(copy, `icon/skill_${id}`, 76, 76, 'icon'), 0, 11);
    onTap(copy, () => {
      this.endTutorial();
      onUse();
    });
    const tip = text(layer, tr('UI_SKILL_TRY', skillName(id)), 40, { color: COLOR.yellow });
    at(tip.node, 0, p.y + 190);
    fx.popIn(tip.node, 0.1, 0.25);
    addFinger(copy);
    sfx('unlock');
  }

  endTutorial(): void {
    this.tutor = '';
    this.tutorNode?.destroy();
    this.tutorNode = null;
  }

  private clearHint(): void {
    this.idle = 0;
    // 自动亮的提示还没算好、玩家已经动了：不要了（提示技能的请求在局面变了时取消，见 changed）
    if (this.hintWant === 'idle') this.hintWant = null;
    this.hintNode?.destroy();
    this.hintNode = null;
    this.hintFromSkill = false;
  }

  /** 特效层（流程里飘字用） */
  fxLayer(): Node {
    return this.fly;
  }
}

/** 引导手指：指着目标上下点 */
function addFinger(target: Node): void {
  const f = img(target, 'skin/j_finger', 84, 120, 'finger');
  const x = 42 - 0.3 * 84;
  const y = -60 - 20;
  at(f, x + 6, y);
  f.angle = 18;
  tween(f)
    .repeatForever(
      tween(f)
        .to(0.35, { position: new Vec3(x + 6, y + 18, 0), scale: new Vec3(0.92, 0.92, 1) }, { easing: 'quadOut' })
        .to(0.35, { position: new Vec3(x + 6, y, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadIn' }),
    )
    .start();
}
