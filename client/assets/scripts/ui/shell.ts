// 界面外壳：分层、页面切换、顶栏、提示条。
// 没有底栏：主页是总入口，别的页面都从主页点进去、左上角返回（docs/01）；顶栏按需显示：主页、商店。
import { EventKeyboard, Input, KeyCode, Label, Node, UITransform, Vec3, input, tween } from 'cc';
import * as Album from '../core/meta/album';
import * as PlayerData from '../core/meta/playerData';
import * as Lives from '../core/meta/lives';
import { App } from '../services/app';
import { now } from '../services/clock';
import { fadeIn, popIn } from './fx';
import { COINS_SHOWN_MAX, COLOR, Capsule, at, fmtCoins, blockInput, box, capsule, fit, keyButton, onTap, opacity, pageTitle, setImg, size, slice, text, tint } from './kit';
import { closeAllPopups, initPopups, relayoutPopups, topPopup } from './popup';
import { Screen } from './screen';
import { Sheet } from './sheet';

/** 根页面：回到这里返回历史就清空 */
const HOME = 'home';
/** 按关开放的页面对应的功能开放项；没开放时点进去是锁页（docs/01） */
const PAGE_FEATURE: Record<string, string> = { collect: 'album', tasks: 'tasks', map: 'levelSelect' };
/** 页面最底下留的空（再加上机型的安全区，Screen.bottom 已经算进去了） */
export const PAGE_BOTTOM = 24;

/** 子页面页头的中线离屏幕顶多远、返回键多大、标题牌多高 */
export const HEAD_Y = 76;
const HEAD_KEY = 88;
/** 微信小游戏里的返回键（页头在胶囊那一行，比平常小一点） */
const HEAD_KEY_CAP = 76;
/** 页标题横幅高（界面第 3 版：约 480×88、字 44–48，art/briefs/ui-remake-v3.md） */
const HEAD_TITLE = 88;
/** 微信小游戏里标题在胶囊那一行，保持原来的 76 */
const HEAD_TITLE_CAP = 76;
/** 页头下面的内容从这里开始（离屏幕顶） */
export const HEAD_BOTTOM = 136;

/** 金币条：宽、高、字号 */
const COINS_W = 196;
const COINS_H = 64;

/** 微信小游戏里子页面的金币条放在胶囊那一行下面：它的中线 */
function coinsRowY(): number {
  return Screen.headY - Screen.headH / 2 - 10 - COINS_H / 2;
}

/**
 * 子页面的页头（各页同一个位置、同一个大小）：左上角返回键，标题牌居中；要花金币的页面右边再放一条金币数。
 * 微信小游戏（有胶囊按钮）：返回键和标题挪到胶囊那一行、和胶囊一样高（标题居中，太长就缩小，不压胶囊），
 * 金币条放到下一行的右上角（上面太空；金币别和标题挤一行）。
 * 金币条是局内那种半透明深蓝底、白字（不要白底）。
 * 页面内容从 headBottom(有没有金币条) 往下排。返回金币条（没要就是 null），页面刷新时自己改数字
 */
export function pageHead(parent: Node, title: string, o: { onBack?: () => void; coins?: boolean } = {}): Capsule | null {
  const y = Screen.headY;
  const onBack = o.onBack ?? (() => ui.back());
  // 微信版返回键 76（原来和胶囊一样高 61，太小）
  const key = Screen.cap ? HEAD_KEY_CAP : HEAD_KEY;
  const back = keyButton(parent, 'blue', 'kit/ic_back', key, onBack);
  at(back, -Screen.W / 2 + 24 + key / 2, y);
  back.name = 'back';
  if (Screen.cap) {
    // 标题牌和平常一样大（缩到胶囊高太小了），居中；最宽只能到胶囊左边那个圆按钮前面（两边对称），字太长就缩小
    // 宽度按字来、两边留得窄一点，不撑到最小 220（标题牌再小一点，别贴着胶囊左边的圆按钮）。
    // 字号各页统一、不缩（标题文字大小统一）：放得下就居中；长标题（每日挑战）往左挪到圆按钮前面，
    // 返回键和圆按钮之间也放不下（很长的英文）才缩字
    const lo = -Screen.W / 2 + 24 + key + 12;
    const hi = Screen.headRight - 8;
    const t = pageTitle(parent, title, HEAD_TITLE_CAP, Math.floor(hi - lo), 150, 0.8);
    const tw = (t.getComponent(UITransform) as UITransform).width;
    at(t, Math.max(lo + tw / 2, Math.min(0, hi - tw / 2)), y);
  } else {
    // 第 3 版：横幅尽量宽（约 480），夹在返回键和右边金币条之间、居中对称；字长的才往宽里撑。
    // 有金币条的页（商店、抽奖）右边窄：居中放不下时横幅往左挪、用返回键和金币条之间的整段，字号不缩（12-03 法 / 俄 / 土语「商店」被缩到 36）
    const lo = -Screen.W / 2 + 24 + key + 12;
    const hi = o.coins ? Screen.W / 2 - 24 - COINS_W - 12 : -lo;
    const sym = Math.floor(Math.min(-lo, hi) * 2);
    const t = pageTitle(parent, title, HEAD_TITLE, Math.floor(hi - lo), Math.min(480, sym));
    const tw = (t.getComponent(UITransform) as UITransform).width;
    at(t, tw <= sym ? 0 : Math.max(lo + tw / 2, Math.min(0, hi - tw / 2)), y);
  }
  if (!o.coins) return null;
  // 宽度按「9999」定（宽度自适应，右边别空一大截；数字多少条都一样宽，不跳）
  const c = capsule(parent, COINS_W, COINS_H, 'icon/coin', fmtCoins(App.save.data.coins), 30, 'skin/f_hud', String(COINS_SHOWN_MAX));
  const cw = (c.node.getComponent(UITransform) as UITransform).width;
  at(c.node, Screen.W / 2 - 24 - cw / 2, Screen.cap ? coinsRowY() : y);
  return c;
}

/**
 * 子页面的内容从哪往下排（y）：页头下面。微信小游戏里有金币条的页面（金币条在胶囊那一行下面）再往下让出金币那一行
 */
export function headBottom(coins = false): number {
  const base = Screen.headTop - HEAD_BOTTOM;
  return Screen.cap && coins ? Math.min(base, coinsRowY() - COINS_H / 2 - 8) : base;
}

export abstract class Page {
  node!: Node;
  /** 这一页要不要顶栏（金币、生命、设置）：用得到才放，见 docs/01 */
  readonly topBar: boolean = false;
  abstract build(root: Node): void;
  /** 每次切到这一页时调；arg 是 go() 传进来的参数 */
  show(_arg?: unknown): void {}
  hide(): void {}
  /** 存档变了（领奖、花钱）后重画数字、红点 */
  refresh(): void {}
  /**
   * 屏幕尺寸、安全区变了（网页改窗口大小、折叠屏展开）而这一页正开着、又不能整页重建时调（局内：按当前局面重排）。
   * 返回 false = 这一页留到离开时再重建（Shell 记着）
   */
  relayout(): boolean {
    return false;
  }
  /** 返回键；返回 false 表示自己处理了 */
  back(): boolean {
    return true;
  }
}

/**
 * 主页顶栏（界面第 4 版，docs/ux/home.md）：照定稿效果图摆切图——左上头像金框，右边两枚奶油胶囊：
 * 金币（金币压在左端、深棕数字、右端绿色加号）和生命（红心、5/5，回满前写数量 + 倒计时）。
 * 位置、字号、颜色都在 game_ui.json 的 home（ui/sheet.ts），贴屏幕顶（安全区下面）
 */
class TopBar {
  node: Node;
  /** 金币数字和图标（别的页面飞金币时当落点） */
  readonly coins: Label;
  readonly coinIcon: Node;
  private lives: Label;
  private timer: Label;
  private heart: Node;
  private avatar: Node;
  private frame: Node;
  private lifeTap: Node;
  private shownCoins = -1;
  private shownAvatar = '';
  private sheet: Sheet;

  constructor(parent: Node, actions: { coins: () => void; lives: () => void; settings: () => void; profile: () => void }) {
    const S = new Sheet(App.config.ui.home);
    this.sheet = S;
    this.node = box('topbar', parent, Screen.W, Screen.H);
    // 头像：金框下面压一层柔影，框里是水豚头像（换成收藏生物时换图）
    const av = S.sprite('avatar_frame');
    const ag = S.group(this.node, 'avatar', av.x, av.y, av.w, av.h);
    S.put(ag, 'avatar_frame_shadow');
    this.avatar = S.put(ag, 'avatar_capy', { name: 'avatar' });
    this.frame = S.put(ag, 'avatar_frame', { name: 'avatarFrame' });
    onTap(ag, actions.profile);
    // 金币胶囊
    const cp = S.sprite('topbar_pill_coins');
    const coinTap = S.group(this.node, 'coins', cp.x, cp.y, cp.w, cp.h);
    S.put(coinTap, 'topbar_pill_shadow_coins');
    S.put(coinTap, 'topbar_pill_coins');
    S.put(coinTap, 'topbar_plus');
    this.coinIcon = S.put(coinTap, 'icon_coin', { name: 'icon' });
    this.coins = S.label(coinTap, 'coin_count', String(COINS_SHOWN_MAX));
    onTap(coinTap, actions.coins);
    // 生命胶囊
    const lp = S.sprite('topbar_pill_energy');
    const lifeTap = S.group(this.node, 'lives', lp.x, lp.y, lp.w, lp.h);
    this.lifeTap = lifeTap;
    S.put(lifeTap, 'topbar_pill_shadow_energy');
    S.put(lifeTap, 'topbar_pill_energy');
    this.heart = S.put(lifeTap, 'icon_heart', { name: 'icon' });
    this.lives = S.label(lifeTap, 'energy_count', '5/5');
    this.timer = S.label(lifeTap, 'energy_count', '');
    this.timer.fontSize = Math.round(this.timer.fontSize * TIMER_FONT);
    onTap(lifeTap, actions.lives);
    // 没有生命系统（economy.json 的 lives.enabled）：生命条不显示
    lifeTap.active = Lives.enabled(App.config.eco);
  }

  refresh(): void {
    const s = App.save.data;
    const eco = App.config.eco;
    const t = now();
    const S = this.sheet;
    if (this.shownCoins !== s.coins) {
      const base = S.L.texts.coin_count.size;
      this.coins.string = fmtCoins(s.coins);
      fit(this.coins, COIN_ROOM, base, Math.round(base * 0.6));
      if (this.shownCoins >= 0) popIn(this.coins.node, 0, 0.2);
      this.shownCoins = s.coins;
    }
    // 集齐收藏的头像框：换成金色
    const fr = S.sprite('avatar_frame');
    setImg(this.frame, Album.hasFrame(s) ? 'skin/f_avatar_gold' : fr.k, fr.w, fr.h);
    // 头像换成收藏生物（docs/01）
    const av = PlayerData.avatarOf(s);
    if (av !== this.shownAvatar) {
      this.shownAvatar = av;
      const cap = S.sprite('avatar_capy');
      if (av) setImg(this.avatar, `card/${av}`, cap.w * 0.86, cap.w * 0.86);
      else setImg(this.avatar, cap.k, cap.w, cap.h);
    }
    if (!this.lifeTap.active) return;
    const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const hs = S.sprite('icon_heart');
    let tail = '';
    if (Lives.isUnlimited(s, t)) {
      setImg(this.heart, 'icon/heart_inf', hs.w, hs.h);
      this.lives.string = '∞';
      tail = mmss(Lives.unlimitedLeft(s, t));
    } else {
      setImg(this.heart, hs.k, hs.w, hs.h);
      const n = Lives.count(s, eco, t);
      const full = n >= eco.lives.max;
      this.lives.string = full ? `${n}/${eco.lives.max}` : String(n);
      if (!full) tail = mmss(Lives.secondsToNext(s, eco, t));
    }
    // 回满前：数量往左挪，右边写倒计时（小一号）
    this.timer.string = tail;
    const tx = S.L.texts.energy_count;
    const g = S.sprite('topbar_pill_energy');
    const cx = tx.x - g.x;
    at(this.lives.node, tail ? cx - LIFE_SPLIT : cx, this.lives.node.position.y);
    at(this.timer.node, cx + LIFE_SPLIT * 0.9, this.lives.node.position.y);
  }
}

/** 金币数字最多多宽（金币图标和加号之间） */
const COIN_ROOM = 128;
/** 生命倒计时比数量小多少（倍数） */
const TIMER_FONT = 0.7;
/** 回满前数量和倒计时各往两边挪多少 */
const LIFE_SPLIT = 38;

export class Shell {
  root!: Node;
  bg!: Node;
  pages!: Node;
  bars!: Node;
  popups!: Node;
  toasts!: Node;
  fx!: Node;
  topbar!: TopBar;
  private registry = new Map<string, () => Page>();
  private built = new Map<string, Page>();
  private current: { name: string; page: Page; arg?: unknown } | null = null;
  /** 屏幕尺寸变了、当时开着没重建的页面：离开时丢掉，下次进来按新尺寸重建 */
  private stale = new Set<string>();
  /** 从主页一路点进来经过的页面，返回键照着它往回走 */
  private history: string[] = [];

  /** 当前页面的名字（没有页面时是空串） */
  get pageName(): string {
    return this.current?.name ?? '';
  }

  init(canvas: Node, topActions: ConstructorParameters<typeof TopBar>[1]): void {
    this.root = box('ui', canvas, Screen.W, Screen.H);
    this.bg = box('bg', this.root, Screen.W, Screen.H);
    this.pages = box('pages', this.root, Screen.W, Screen.H);
    this.bars = box('bars', this.root, Screen.W, Screen.H);
    this.popups = box('popups', this.root, Screen.W, Screen.H);
    this.fx = box('fx', this.root, Screen.W, Screen.H);
    this.toasts = box('toasts', this.root, Screen.W, Screen.H);
    initPopups(this.popups);
    this.topbar = new TopBar(this.bars, topActions);
    input.on(Input.EventType.KEY_DOWN, (e: EventKeyboard) => this.onBackKey(e));
  }

  private lastBackKey = 0;
  /**
   * 安卓返回键（电脑上退格键）：挡操作时不理 → 关最上面的弹窗 → 当前页 back() 再按历史回上一页 → 主页上什么都不做（docs/09 第 3 节）。
   * Cocos 3.8 安卓上返回键可能是原始键码 4，不一定映射成 MOBILE_BACK（基准 01 第 2c 节）
   */
  private onBackKey(e: EventKeyboard): void {
    const code = e.keyCode as number;
    if (code !== KeyCode.MOBILE_BACK && code !== KeyCode.BACKSPACE && code !== 4) return;
    const t = Date.now();
    if (t - this.lastBackKey < 300) return;
    this.lastBackKey = t;
    if (this.toasts.getChildByName('busy')) return;
    const top = topPopup();
    if (top) {
      if (top.closable) top.close();
      return;
    }
    if (!this.current || this.current.name === HOME) return;
    this.back();
  }

  register(name: string, make: () => Page): void {
    this.registry.set(name, make);
  }

  page<T extends Page>(name: string): T {
    let p = this.built.get(name);
    if (!p) {
      const make = this.registry.get(name);
      if (!make) throw new Error(`没有这个页面：${name}`);
      p = make();
      p.node = box(name, this.pages, Screen.W, Screen.H);
      p.build(p.node);
      p.node.active = false;
      this.built.set(name, p);
    }
    return p as T;
  }

  get currentName(): string {
    return this.current?.name ?? '';
  }

  /** 切页面。主页是根，别的页面进历史，返回键回到上一页；回到主页历史清空 */
  go(name: string, arg?: unknown): void {
    this.open(name, arg, true);
  }

  private open(name: string, arg: unknown, push: boolean): void {
    // 没开放的功能：换成锁页（docs/01：入口是灰的带锁，但可以点进去看锁页）
    const f = PAGE_FEATURE[name];
    if (f && !App.featureOpen(f)) {
      name = 'lock';
      arg = { feature: f };
    }
    const next = this.page(name);
    const prev = this.current;
    if (prev && prev.name === name) {
      prev.arg = arg;
      next.show(arg);
      this.refreshTopbar();
      return;
    }
    closeAllPopups();
    // 进了哪一页（Firebase 的屏幕浏览报告，docs/05 第 7 节）；同一页刷新不记
    App.platform.track('screen_view', { screen_name: name, screen_class: name });
    if (prev) {
      prev.page.hide();
      prev.page.node.active = false;
      if (this.stale.delete(prev.name)) {
        prev.page.node.destroy();
        this.built.delete(prev.name);
      }
    }
    // 要去的页面已经在历史里（如 局内 → 结算 → 下一关）：退回到那一层，历史不会越走越长
    const seen = this.history.indexOf(name);
    if (name === HOME) this.history = [];
    else if (seen >= 0) this.history.length = seen;
    else if (prev && push) this.history.push(prev.name);
    this.current = { name, page: next, arg };
    next.node.active = true;
    next.show(arg);
    fadeIn(next.node, 0.15);
    this.topbar.node.active = next.topBar;
    // show() 已经把页面画好了，这里只刷顶栏：原来还调一遍页面的 refresh()，收藏、任务、地图等整页又重建一次，
    // 刚建好的进场动画也被销毁
    this.refreshTopbar();
  }

  back(): void {
    if (!this.current || !this.current.page.back()) return;
    this.open(this.history.pop() ?? HOME, undefined, false);
  }

  private refreshTopbar(): void {
    try {
      if (this.topbar.node.active) this.topbar.refresh();
    } catch (e) {
      reportError('topbar.refresh', e);
    }
  }

  /** 存档变了以后调：当前页、顶栏一起刷新 */
  refresh(): void {
    // 各自兜住：一块出错不连累别的
    for (const [name, f] of [
      ['page', () => this.current?.page.refresh()],
      ['topbar', () => this.topbar.node.active && this.topbar.refresh()],
    ] as const) {
      try {
        f();
      } catch (e) {
        reportError(`${name}.refresh`, e);
      }
    }
  }

  /** 换语言：页面全部按新文案重建，回到当前页（局内、结算、锁页回主页） */
  rebuild(topActions: ConstructorParameters<typeof TopBar>[1]): void {
    const name = this.current?.name ?? HOME;
    closeAllPopups();
    for (const p of this.built.values()) p.node.destroy();
    this.built.clear();
    this.current = null;
    this.history = [];
    this.topbar.node.destroy();
    this.topbar = new TopBar(this.bars, topActions);
    this.go(name === 'game' || name === 'result' || name === 'lock' ? HOME : name);
  }

  /**
   * 屏幕尺寸、安全区变了（Screen 已按新尺寸算好）：没开着的页面丢掉、下次进来按新尺寸建；开着的页面重建后回到原处
   * （每日挑战不重播开箱）；局内不重开这一局，按当前局面重排；结算页留到离开时再重建。弹窗不关（复活、暂停这些关了会卡住）
   */
  relayout(topActions: ConstructorParameters<typeof TopBar>[1]): void {
    for (const n of [this.root, this.bg, this.pages, this.bars, this.popups, this.fx, this.toasts]) size(n, Screen.W, Screen.H);
    // 开着的弹窗：挡点击的整屏、压暗遮罩跟着改（原来停在旧尺寸，窗口变大后边上能点穿）
    relayoutPopups();
    const cur = this.current;
    for (const [name, p] of Array.from(this.built)) {
      if (cur && cur.name === name && (name === 'game' || name === 'result')) continue;
      p.node.destroy();
      this.built.delete(name);
    }
    const barOn = this.topbar.node.active;
    this.topbar.node.destroy();
    this.topbar = new TopBar(this.bars, topActions);
    this.topbar.node.active = barOn;
    if (!cur) return;
    if (cur.name === 'game' || cur.name === 'result') {
      if (!cur.page.relayout()) this.stale.add(cur.name);
    } else {
      const p = this.page(cur.name);
      cur.page = p;
      p.node.active = true;
      p.show(cur.name === 'daily' ? undefined : cur.arg);
    }
    this.refreshTopbar();
  }

  /** 屏幕中间偏上的一条提示，1.6 秒后消失 */
  toast(msg: string): void {
    const n = slice(this.toasts, 'kit/capsule', Math.min(Screen.W - 80, msg.length * 30 + 90), 80, 'toast');
    at(n, 0, 220);
    text(n, msg, 32);
    popIn(n, 0, 0.2);
    tween(n)
      .delay(1.4)
      .by(0.3, { position: new Vec3(0, 40, 0) })
      .call(() => n.destroy())
      .start();
    tween(opacity(n)).delay(1.4).to(0.3, { opacity: 0 }).start();
  }

  /** 全屏压暗挡住操作（广告、读关卡时） */
  busy(on: boolean): void {
    const old = this.toasts.getChildByName('busy');
    if (!on) {
      old?.destroy();
      return;
    }
    if (old) return;
    const b = tint(this.toasts, Screen.W, Screen.H, COLOR.dim, 'busy');
    blockInput(b);
    opacity(b).opacity = 120;
  }
}

export const ui = new Shell();

let errorSink: ((msg: string) => void) | null = null;
export function setErrorSink(f: (msg: string) => void): void {
  errorSink = f;
}
/** 调试构建把错误画在屏幕顶上（Mac 上截图就能看到），正式构建只写日志 */
export function reportError(where: string, e: unknown): void {
  const msg = `${where}: ${e instanceof Error ? `${e.message}\n${(e.stack ?? '').split('\n').slice(1, 4).join('\n')}` : String(e)}`;
  console.error(msg);
  errorSink?.(msg);
}

/** 进场：依次弹出（总时长 ≤ 0.8 秒，docs/09） */
export function enterStagger(nodes: Node[], step = 0.06): void {
  nodes.forEach((n, i) => popIn(n, Math.min(0.5, i * step), 0.3));
}

export function width(n: Node): number {
  return (n.getComponent(UITransform) as UITransform).width;
}
