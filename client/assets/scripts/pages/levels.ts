// 选关（docs/09）。界面第 4 版（2026-12-03，选关效果图第 2 稿）：画了整章长图的章节（先是第 1 章）场景和小路就是长图，关卡牌按图上的坐标摆在路上，页头底部都是切图（game_ui.json levels）；其余章节照第 3 版。
// 一页 20 关，一章 20 关时一页就是一章；标题是这一页第一关所在章节的名字，背景是这一章的局内背景。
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
import { at, box, fit, fmtCoins, hex, img, lazyImg, onTap, opacity } from '../ui/kit';
import { Screen } from '../ui/screen';
import { Sheet, putParts, sheetText } from '../ui/sheet';
import { Page, ui } from '../ui/shell';
import { Scroller } from '../ui/scroll';
import { levelKind } from '../game/levelKind';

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
/** 章名、「当前」最多多宽（缎带、小牌两端卷边里不写字） */
const TITLE_ROOM = 280;
const CURRENT_ROOM = 84;
/** 关卡牌显示在效果图的哪一段（y 从上到下）：页头下沿到底部上沿 */
const NODE_BAND = [108, 1232];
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
  private coins: Label | null = null;
  /** 整章长图（跟着滚动区滚，翻页滑入时一起滑） */
  private map: Node | null = null;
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
    if (this.coins?.isValid) this.coins.string = fmtCoins(s.coins);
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
    const cfg = App.config.ui.levels;
    const S = new Sheet(cfg);
    const first = this.pageNo * PER_PAGE + 1;
    // 最后一页只画到最后一关（第 121–125 关那一页只有 5 格）
    const last = Math.min(first + PER_PAGE - 1, App.config.levelCount);
    const count = last - first + 1;
    const seaIdx = this.seaOf(first);
    // 第 4 版：画了整章长图的章节（game_ui.json levels.chapters），场景和小路就是长图，关卡牌按图上的坐标摆在路上；
    // 还没画的章节照旧：章节局内背景 + 程序摆的蜿蜒小路
    const art = count === PER_PAGE ? cfg.chapters[String(seaIdx + 1)] : undefined;
    const sea = art ? `art${seaIdx}` : App.config.eco.chapters?.[seaIdx]?.id ?? 'shore';
    if (sea !== this.sea) {
      this.sea = sea;
      this.bg.destroyAllChildren();
      if (!art) {
        const bgH = Math.max(Screen.H, Screen.W * 1.5);
        lazyImg(this.bg, `bg/chapter_${sea}`, (bgH * 1024) / 1536, bgH);
      }
    }
    const navY = S.y(cfg.sprites.pill_page.y);
    this.map = null;
    let sc: Scroller;
    let contentH: number;
    let viewH: number;
    let pos: (i: number) => [number, number];
    if (art) {
      // 长图铺满整屏、页头和底部压在上面，跟着滚；关卡牌只在页头下沿和底部上沿之间显示（效果图第 2 稿的取景），
      // 不从缎带、页码后面露出来。宽屏按宽放大（关卡牌大小不变，只放大间距）
      const k = Math.max(1, Screen.W / 750);
      const bandTop = S.y(NODE_BAND[0]);
      const bandBot = S.y(NODE_BAND[1]);
      const tg = Screen.H / 2 - bandTop;
      const bg = bandBot + Screen.H / 2;
      viewH = bandTop - bandBot;
      const map = box('map', v);
      for (const st of art.strips) at(lazyImg(map, st.k, 750 * k, st.h * k), 0, -(st.y + st.h / 2) * k);
      sc = new Scroller(v, Screen.W, viewH);
      at(sc.node, 0, (bandTop + bandBot) / 2);
      sc.onScroll = (off) => map.isValid && at(map, 0, Screen.H / 2 + off);
      contentH = art.h * k - tg - bg;
      pos = (i) => [(art.levels[i][0] - 375) * k, -(art.levels[i][1] * k - tg)];
      this.map = map;
    } else {
      const top = S.y(cfg.sprites.pill_replay.y + cfg.sprites.pill_replay.h / 2) - 8;
      const bottom = navY + 60;
      viewH = top - bottom;
      sc = new Scroller(v, Screen.W, viewH);
      at(sc.node, 0, (top + bottom) / 2);
      // 小路从下往上：第 1 块木牌在最下面。content 的 (0,0) 在视口顶边，往下是负
      const pad = NODE * 0.75 + 20;
      const ch = (count - 1) * STEP_Y + pad * 2;
      contentH = ch;
      pos = (i) => [LANES[i % LANES.length] * LANE_X, -ch + pad + i * STEP_Y];
      for (let i = 0; i < count - 1; i++) {
        const [x0, y0] = pos(i);
        const [x1, y1] = pos(i + 1);
        for (let d = 1; d <= DOTS; d++) {
          const t = d / (DOTS + 1);
          const dot = img(sc.content, 'kit/fx_glow', 30, 30, 'dot');
          (dot.getComponent(Sprite) as Sprite).color = hex('#FFF4D8');
          opacity(dot).opacity = first + i < s.level ? 235 : 150;
          at(dot, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        }
      }
    }
    const panel = sc.node;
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
    // 有长图时当前关滚到整屏正中（效果图的取景：滚动区上沿到屏幕中线的距离），没有时滚到滚动区正中
    const mid = art ? S.y(NODE_BAND[0]) : viewH / 2;
    sc.scrollTo(curY ? curY - mid : contentH - viewH);
    this.head(v, S, tr(`CHAPTER_${seaIdx + 1}`), first, last);
    if (dir !== 0) {
      panel.setPosition(dir * 90, panel.position.y, 0);
      tween(panel).to(0.18, { position: new Vec3(0, panel.position.y, 0) }, { easing: 'quadOut' }).start();
      fx.fadeIn(panel, 0.18);
      if (art && this.map) fx.fadeIn(this.map, 0.18);
    } else {
      fx.popIn(panel, 0, 0.25);
    }
  }

  /** 页头（返回、章名缎带、金币、重玩奖励）和底部（翻章键、页码），照选关效果图第 2 稿的切图 */
  private head(v: Node, S: Sheet, title: string, first: number, last: number): void {
    const sp = App.config.ui.levels.sprites;
    const grp = (id: string, ids: string[], tap?: () => void): Node => {
      const b = sp[id];
      const n = S.group(v, id, b.x, b.y, b.w, b.h);
      for (const i of ids) S.put(n, i);
      if (tap) onTap(n, tap, { press: 0.92 });
      return n;
    };
    grp('btn_back', ['btn_back_shadow', 'btn_back'], () => ui.back());
    const rib = grp('title_ribbon', ['title_ribbon_shadow', 'title_ribbon']);
    const t = S.label(rib, 'chapter_title', title);
    fit(t, TITLE_ROOM, t.fontSize, 26);
    const coin = grp('hud_topbar_pill', ['hud_topbar_pill_shadow', 'hud_topbar_pill', 'hud_icon_coin', 'hud_topbar_plus'], () => ui.go('shop'));
    this.coins = S.label(coin, 'coin_balance', '');
    const rp = grp('pill_replay', ['pill_replay_shadow', 'pill_replay']);
    this.replay = S.label(rp, 'replay_left', '');
    this.refresh();
    // 翻章：翻到头的那一边用灰键、点了没反应（下一章的灰键用上一章的灰键翻过来）
    if (this.pageNo === 0) grp('btn_page_prev_off', ['btn_page_prev_off_shadow', 'btn_page_prev_off']);
    else grp('btn_page_prev', ['btn_page_prev_shadow', 'btn_page_prev'], () => this.turn(-1));
    if (this.pageNo >= this.pages - 1) {
      const off = sp.btn_page_prev_off;
      const n = S.group(v, 'btn_page_next', sp.btn_page_next.x, off.y, off.w, off.h);
      S.put(n, 'btn_page_prev_off_shadow', { rel: 'btn_page_prev_off' });
      S.put(n, 'btn_page_prev_off', { rel: 'btn_page_prev_off' });
      n.setScale(-1, 1, 1);
    } else grp('btn_page_next', ['btn_page_next_shadow', 'btn_page_next'], () => this.turn(1));
    const pg = grp('pill_page', ['pill_page_shadow', 'pill_page']);
    S.label(pg, 'page_range', `${first} - ${last}`);
  }

  /** 一关的牌子（第 4 版切图）：牌身按状态（已过 / 当前 / 没到 / 难关 / 超难关），上面叠勾、锁、难度角标、星、「当前」小牌 */
  private cell(parent: Node, n: number): Node {
    const s = App.save.data;
    const N = App.config.ui.levels.node;
    const kind = levelKind(n);
    const done = n < s.level;
    const cur = n === s.level;
    // 试玩模式下后面没打的关也能点开（App.reach）：和打过的一样上色，不打勾、不上锁
    const open = n <= App.reach();
    const holder = box(`lv${n}`, parent, CELL, CELL);
    const ball = box('ball', holder, CELL, CELL);
    const state = cur ? 'current' : !open ? 'locked' : kind === 'hard' ? 'hard' : kind === 'boss' ? 'boss' : 'done';
    putParts(ball, N.states[state]);
    const num = sheetText(ball, N.numbers[state], String(n));
    at(num.node, N.numbers[state].x, -N.numbers[state].y);
    fit(num, NODE - 30, num.fontSize, 26);
    // 难关火苗、超难关闪电（docs/09）；没到的也标（灰的），提前看得到哪一关难
    if (kind !== 'normal') putParts(holder, N.parts[`${kind === 'hard' ? 'flame' : 'bolt'}${open ? '' : '_gray'}`]);
    if (done) {
      putParts(holder, N.parts.check);
      // 过了的关：三个星槽，拿到几颗亮几颗（docs/01）。加星级之前过的关没有记录，按一颗算
      const got = Math.max(1, Stars.best(s, n));
      N.starSlots.forEach((slot, i) => {
        const g = at(box(`star${i}`, holder), slot.x, -slot.y);
        g.angle = slot.r;
        putParts(g, N.parts[i < got ? 'star_full' : 'star_empty']);
      });
    } else if (cur) {
      putParts(holder, N.parts.tag_current);
      const t = N.currentLabel;
      const l = sheetText(holder, t, tr('LV_CURRENT'));
      // 效果图里「当前」是深棕实心字，描边和字同色会糊成一团
      l.enableOutline = false;
      at(l.node, t.x, -t.y);
      fit(l, CURRENT_ROOM, t.size, 18);
    } else if (!open) {
      putParts(holder, N.parts.lock);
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
