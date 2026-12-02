// 选关（docs/09）。一页 20 关，一章 20 关时一页就是一章；标题是这一页第一关所在章节的名字，背景是这一章的局内背景。
// 界面第 3 版（2026-12-02，主人认可的效果图 art/raw/ui-remake-v3-1202/第1批/04 选关.png）：这一页的 20 关是一条从下往上蜿蜒的小路，
// 木牌左 → 中 → 右 → 中来回摆，上下滑动看；左右翻章（底下两个键，或横着划）。
// 已过关蓝色 + 绿勾 + 星；当前关绿色、会呼吸 +「当前」；难关、超难关有角标；没到的灰色带锁。打开时停在当前关那一页、当前关滚到中间。
import { EventTouch, Label, Node, Sprite, Tween, Vec3, tween } from 'cc';
import * as Daily from '../core/meta/daily';
import * as Meta from '../core/meta/meta';
import * as Chapters from '../core/meta/chapters';
import * as Stars from '../core/meta/stars';
import { App } from '../services/app';
import { sfx } from '../services/audio';
import { today } from '../services/clock';
import * as Flow from '../game/flow';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, box, capsule, fit, hex, img, keyButton, lazyImg, onTap, opacity, slice, text } from '../ui/kit';
import { Screen } from '../ui/screen';
import { HEAD_BOTTOM, PAGE_BOTTOM, Page, pageHead, ui } from '../ui/shell';
import { Scroller } from '../ui/scroll';
import { KIND_STYLE, levelKind } from '../game/levelKind';

const PER_PAGE = 20;
/** 一关占的格子多大、关卡木牌多大 */
const CELL = 158;
const NODE = 132;
/** 小路：相邻两关上下差多少；木牌左右摆到哪（左 → 中 → 右 → 中） */
const STEP_Y = 160;
const LANE_X = 200;
const LANES = [-1, 0, 1, 0];
/** 小路上两块木牌之间的小圆点 */
const DOTS = 4;
/** 写重玩次数的那一行多高 */
const HEAD_ROW = 48;
/** 手指横着划过这么远就翻页 */
const SWIPE = 70;

/** show 的参数里的 sea（从地图点进来时有）；Cocos 的 Babel 不认 as X | Y，用函数收窄 */
function seaArg(arg: unknown): number | undefined {
  if (typeof arg !== 'object' || arg === null) return undefined;
  const v = (arg as Record<string, unknown>).sea;
  return typeof v === 'number' ? v : undefined;
}

export class LevelsPage extends Page {
  private bg!: Node;
  private sea = '';
  private root!: Node;
  private view: Node | null = null;
  private replay: Label | null = null;
  private pageNo = 0;
  private downX = 0;
  private downY = 0;

  build(root: Node): void {
    this.root = root;
    this.bg = box('bg', root);
    root.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
      this.downX = e.getUILocation().x;
      this.downY = e.getUILocation().y;
    });
    root.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
      const dx = e.getUILocation().x - this.downX;
      const dy = e.getUILocation().y - this.downY;
      // 横着划才翻章；上下滑是在滚小路
      if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) this.turn(dx < 0 ? 1 : -1);
    });
  }

  /** 一共几页：到当前关那一页为止，再往后多给一页（让人看到后面还有），不超过总关数（关卡不循环，docs/01 4.12） */
  private get pages(): number {
    const reachPage = Math.floor((Math.min(App.reach(), App.config.levelCount) - 1) / PER_PAGE) + 2;
    return Math.min(Math.ceil(App.config.levelCount / PER_PAGE), reachPage);
  }

  /** arg.sea：从地图点进来的那个章节，停在它那一页；不给就停在当前关那一页 */
  override show(arg?: unknown): void {
    const sea = seaArg(arg);
    const from = sea !== undefined ? App.config.eco.chapters?.[sea]?.levelFrom : undefined;
    this.pageNo = from !== undefined ? Math.floor((from - 1) / PER_PAGE) : Math.floor((App.save.data.level - 1) / PER_PAGE);
    this.pageNo = Math.min(this.pageNo, this.pages - 1);
    this.render(0);
  }

  /** 这一页是哪个章节（按这一页第一关算） */
  private seaOf(first: number): number {
    const eco = App.config.eco;
    return Chapters.forLevel(eco, Meta.levelFile(first, App.config.levelCount));
  }

  override refresh(): void {
    const s = App.save.data;
    Daily.roll(s, today());
    const left = Math.max(0, App.config.eco.replay.rewardedPerDay - s.daily.replay);
    if (this.replay?.isValid) this.replay.string = tr('LV_REPLAY_LEFT', left, App.config.eco.replay.rewardedPerDay);
  }

  private turn(d: number): void {
    const next = Math.max(0, Math.min(this.pages - 1, this.pageNo + d));
    if (next === this.pageNo) return;
    this.pageNo = next;
    sfx('tab');
    this.render(d);
  }

  /** 画这一页；dir 是翻页方向（1 往后、-1 往前、0 刚打开），新的一页从那一边滑进来 */
  private render(dir: number): void {
    this.view?.destroy();
    const v = box('view', this.root, Screen.W, Screen.H);
    this.view = v;
    const s = App.save.data;
    const first = this.pageNo * PER_PAGE + 1;
    // 页头写章节名；背景换成这片章节的局内背景
    const seaIdx = this.seaOf(first);
    const sea = App.config.eco.chapters?.[seaIdx]?.id ?? 'shore';
    if (sea !== this.sea) {
      this.sea = sea;
      this.bg.destroyAllChildren();
      const bgH = Math.max(Screen.H, Screen.W * 1.5);
      lazyImg(this.bg, `bg/chapter_${sea}`, (bgH * 1024) / 1536, bgH);
    }
    pageHead(v, tr(`CHAPTER_${seaIdx + 1}`));
    // 版面：页头下面一行写今日重玩奖励还剩几次；下面到翻页键上面是一条能上下滑的小路（没有面板，木牌直接立在背景上）
    const navY = Screen.bottom + PAGE_BOTTOM + 50;
    const top = Screen.headTop - HEAD_BOTTOM - 8;
    const bottom = navY + 60;
    const replayCap = capsule(v, 420, HEAD_ROW, null, '', 26);
    at(replayCap.node, 0, top - HEAD_ROW / 2);
    this.replay = replayCap.label;
    this.refresh();
    const viewTop = top - HEAD_ROW - 8;
    const sc = new Scroller(v, Screen.W, viewTop - bottom);
    at(sc.node, 0, (viewTop + bottom) / 2);
    const panel = sc.node;
    // 最后一页只画到最后一关（第 121–125 关那一页只有 5 格）
    const last = Math.min(first + PER_PAGE - 1, App.config.levelCount);
    const count = last - first + 1;
    // 小路从下往上：第 1 块木牌在最下面。content 的 (0,0) 在视口顶边，往下是负
    const pad = NODE * 0.75 + 20;
    const contentH = (count - 1) * STEP_Y + pad * 2;
    const pos = (i: number): [number, number] => [LANES[i % LANES.length] * LANE_X, -contentH + pad + i * STEP_Y];
    // 先画路上的小圆点（在木牌下面）
    for (let i = 0; i < count - 1; i++) {
      const [x0, y0] = pos(i);
      const [x1, y1] = pos(i + 1);
      for (let k = 1; k <= DOTS; k++) {
        const t = k / (DOTS + 1);
        const d = img(sc.content, 'kit/fx_glow', 30, 30, 'dot');
        (d.getComponent(Sprite) as Sprite).color = hex('#FFF4D8');
        opacity(d).opacity = first + i < s.level ? 235 : 150;
        at(d, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      }
    }
    let curY = 0;
    for (let i = 0; i < count; i++) {
      const cell = this.cell(sc.content, first + i);
      const [x, y] = pos(i);
      at(cell, x, y);
      if (first + i === s.level) {
        fx.breathe(cell, 0.05, 1.2);
        curY = -y;
      }
    }
    sc.setContentHeight(contentH);
    // 当前关在这一页就把它滚到视口中间；不在（翻到别的章）就停在最下面（这一章的第一关）
    const h = viewTop - bottom;
    sc.scrollTo(curY ? curY - h / 2 : contentH - h);
    // 翻页：左右两个键，中间写这一页是第几关到第几关
    const range = capsule(v, 240, 64, null, `${first} - ${last}`, 32);
    at(range.node, 0, navY);
    const prev = keyButton(v, 'blue', 'kit/ic_back', 84, () => this.turn(-1));
    at(prev, -190, navY);
    const next = keyButton(v, 'blue', 'kit/ic_back', 84, () => this.turn(1));
    at(next, 190, navY);
    (next.getChildByName('glyph') as Node).setScale(-1, 1, 1);
    for (const [key, off] of [[prev, this.pageNo === 0], [next, this.pageNo >= this.pages - 1]] as const) {
      if (!off) continue;
      // 翻到头了：键留着占位，变淡、点了没反应
      opacity(key).opacity = 90;
    }
    if (dir !== 0) {
      panel.setPosition(dir * 90, panel.position.y, 0);
      tween(panel).to(0.18, { position: new Vec3(0, panel.position.y, 0) }, { easing: 'quadOut' }).start();
      fx.fadeIn(panel, 0.18);
    } else {
      fx.popIn(panel, 0, 0.25);
    }
  }

  /** 一关的格子：圆牌 + 关卡号，上面的小标记说明状态 */
  private cell(parent: Node, n: number): Node {
    const s = App.save.data;
    const kind = levelKind(n);
    const done = n < s.level;
    const cur = n === s.level;
    // 试玩模式下后面没打的关也能点开（App.reach）：和打过的一样上色，不打勾、不上锁
    const open = n <= App.reach();
    const holder = box(`lv${n}`, parent, CELL, CELL);
    const skin = cur ? 'skin/f_node_green' : !open ? 'skin/f_node_gray' : kind !== 'normal' ? KIND_STYLE[kind].node : 'skin/f_node_blue';
    const ball = img(holder, skin, NODE, NODE, 'ball');
    const num = text(ball, String(n), open ? 44 : 34);
    at(num.node, 0, open ? 8 : 24);
    fit(num, NODE - 30, open ? 44 : 34, 22);
    if (kind !== 'normal') {
      // 难关红橙色 + 小火苗、超难关紫色 + 闪电（docs/09）；没到的也标，提前看得到哪一关难。
      // 当前关是绿的，角标照样在
      const st = KIND_STYLE[kind];
      const badge = img(holder, st.tag, 48, 48, 'kindBadge');
      at(badge, -NODE * 0.36, NODE * 0.36);
      at(img(badge, st.icon, 40, 40, 'icon'), 0, 1);
    }
    if (done) {
      at(img(holder, 'kit/ic_check', 40, 40, 'check'), NODE * 0.36, NODE * 0.36);
      // 过了的关：圆牌下沿三颗小星，拿到几颗亮几颗（docs/01）。加星级之前过的关没有记录，按一颗算
      const got = Math.max(1, Stars.best(s, n));
      for (let i = 0; i < 3; i++) {
        const st = img(holder, 'icon/star', 30, 30, `star${i}`);
        at(st, (i - 1) * 30, -NODE * 0.5 + 4 + (i === 1 ? -5 : 0));
        if (i >= got) {
          (st.getComponent(Sprite) as Sprite).grayscale = true;
          opacity(st).opacity = 150;
        }
      }
    } else if (cur) {
      const tag = slice(holder, 'kit/btn_yellow', 96, 40, 'current');
      at(tag, 0, -NODE * 0.5 + 2);
      const l = text(tag, tr('LV_CURRENT'), 22);
      at(l.node, 0, 2);
      fit(l, 80, 22, 14);
    } else if (!open) {
      at(img(ball, 'kit/ic_lock', 32, 32, 'lock'), 0, -14);
    }
    onTap(holder, () => this.open(n, ball), { sound: null });
    return holder;
  }

  private open(n: number, ball: Node): void {
    if (n > App.reach()) {
      fx.shake(ball, 8);
      sfx('blocked');
      ui.toast(tr('LV_LOCKED'));
      return;
    }
    sfx('tap');
    Tween.stopAllByTarget(ball);
    Flow.startLevel(n);
  }
}
