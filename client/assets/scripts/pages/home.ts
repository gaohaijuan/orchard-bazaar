// 主页：全游戏的总入口，没有底栏（docs/09）。
// 界面第 3 版（docs/ux/home.md）：logo 下面左右各一列最多三个泡泡入口——左列每日挑战、任务、玩法（特殊挑战 + 计时无尽，点开二选一），
// 右列商店、收藏、抽奖；没开放的入口不显示，各列从上往下排紧。签到每天第一次回主页能领时自动弹，平时从头像下面的小日历键进。
// 最下面是「开始」，左边设置键、右边选关键。
// 界面第 4 版（主人 2026-12-02 定稿效果图第 6 稿）：背景、顶栏、入口、果车、底部三键都是效果图的切图，按 game_ui.json 的 home 摆（ui/sheet.ts）。
// 动效：logo 呼吸、果车轻轻浮动、「开始」呼吸、有红点的入口隔一会晃一下；进场依次弹出（≤ 0.8 秒）。光柱和飘落的水果去掉了（效果图里没有，盖在新背景上发白）。
import { Node, Sprite, Tween, UITransform } from 'cc';
import * as Album from '../core/meta/album';
import * as DailyChallenge from '../core/meta/dailyChallenge';
import * as Features from '../core/meta/features';
import * as Meta from '../core/meta/meta';
import * as SignIn from '../core/meta/signIn';
import * as Special from '../core/meta/special';
import * as Tasks from '../core/meta/tasks';
import * as Wheel from '../core/meta/wheel';
import { App } from '../services/app';
import { today } from '../services/clock';
import * as Flow from '../game/flow';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, button, fit, hex, img, lazyImg, onTap, opacity, redDot, resizePlate, text, textWidth } from '../ui/kit';
import { openPopup, popupCount } from '../ui/popup';
import { agePopup, settingsPopup } from '../ui/popups';
import { Screen } from '../ui/screen';
import { Sheet } from '../ui/sheet';
import type { SheetSprite } from '../core/config';
import { Page, enterStagger, ui } from '../ui/shell';
import { signInPopup } from './signin';
import { kindTag, levelKind } from '../game/levelKind';

/** 入口的点击区（以泡泡中心为原点，盖住泡泡和下面的标签牌） */
const ENTRY_HIT_W = 140;
const ENTRY_HIT_H = 200;
/** 效果图里各入口叫什么（坐标表 game_ui.json home 里的 id 后缀） */
const SHEET_ID: Record<string, string> = { daily: 'daily', tasks: 'tasks', play: 'play', shop: 'shop', album: 'collect', wheel: 'wheel' };
/** 入口标签牌：效果图宽 132；字长的语言（德、俄、法……）牌子跟着字往宽里撑，字号不缩（docs/10 第 8 节），
 * 最宽 164（左右两列标签中心离屏幕边 88，撑到 164 还离边 6）；字两边各留 LABEL_PAD（圆头里不写字） */
const LABEL_MIN = 132;
const LABEL_MAX = 164;
const LABEL_PAD = 14;
/** 方键（设置、选关）上的小字最宽：键宽 141 两边各留 6 */
const KEY_TEXT_PAD = 6;
/** 选关键没开放时的锁 */
const LOCK = 40;

/** 一个入口是什么：features 是按关开放的功能（有一样开放就显示；一开始就有的为空），name 是标签的文案键，open 是点了以后做什么 */
interface EntryDef {
  id: string;
  features: string[];
  name: string;
  open: () => void;
}

interface Entry {
  def: EntryDef;
  /** 标签牌多宽（字太长时按它缩小） */
  labelW: number;
  /** 标签的字号（入口 24，选关键 26） */
  font: number;
  node: Node;
  icon: Node;
  /** 只有选关键还画锁；两侧入口没开放就不显示 */
  lock: Node | null;
  dot: Node;
  label: ReturnType<typeof text> | null;
  /** 两侧入口的标签牌和它的柔影（跟着字撑宽） */
  plates?: { plate: Node; shadow: Node; h: number; sh: number; extra: number };
  /** 两侧入口在哪一列、排第几（没开放的不显示，其余往上排紧） */
  col?: -1 | 1;
}

/** 「玩法」入口里的两种玩法（docs/ux/home.md 第 3 版） */
const MODES: { feature: string; icon: string; name: string; start: () => void }[] = [
  { feature: 'challenge', icon: 'icon/entry_challenge', name: 'H_FEAT_CHALLENGE', start: () => Flow.startSpecial() },
  { feature: 'endless', icon: 'icon/entry_endless', name: 'H_FEAT_ENDLESS', start: () => Flow.startEndless() },
];

/** 今天自动弹过签到窗没有（同一次运行里一天只自动弹一次；领过了 canClaim 就是假，重开 App 也不会再弹） */
let autoSignInDay = -1;

export class HomePage extends Page {
  override readonly topBar = true;
  /** 入口，按 id 找（按关开放的那几个，id 就是功能开放项的名字） */
  private entries = new Map<string, Entry>();
  /** 「开始」键（效果图切图拼的组） */
  private start!: Node;
  private startH = 0;
  private S!: Sheet;
  /** 两侧入口每一列从上往下几个位置（效果图里泡泡的中心） */
  private rows: Record<number, SheetSprite[]> = {};
  private levelLabel!: ReturnType<typeof text>;
  private tag: Node | null = null;
  private startW = 0;
  /** 顶上的标题 logo */
  private logo!: Node;
  /** 中间的主角画面（果车） */
  private hero!: Node;
  private heroY = 0;
  /** 每次进主页重新起一轮动画；上一轮还没到点的定时回调看到号变了就不再接着跑 */
  private animGen = 0;

  build(root: Node): void {
    // 界面第 4 版（主人 2026-12-02 定稿第 6 稿）：所有东西按效果图的切图和坐标表摆（game_ui.json 的 home，ui/sheet.ts）
    const S = new Sheet(App.config.ui.home);
    this.S = S;
    // 背景：果园集市长图（按最长屏画，短屏上下裁掉），宽铺满、居中
    const bg = S.sprite('bg_home');
    const bgW = Math.max(Screen.W, bg.w);
    lazyImg(root, bg.k, bgW, (bgW * bg.h) / bg.w);
    // 果车脚下的柔影（不跟果车一起浮动）、果车、logo
    const sh = S.sprite('cart_shadow');
    S.put(S.group(root, 'heroShadow', sh.x, sh.y), 'cart_shadow');
    const cart = S.sprite('home_cart');
    this.hero = S.group(root, 'hero', cart.x, cart.y);
    S.put(this.hero, 'home_cart');
    this.heroY = this.hero.position.y;
    const logo = S.sprite('logo');
    this.logo = S.group(root, 'logo', logo.x, logo.y);
    S.put(this.logo, 'logo');
    // 入口：左列每日挑战、任务、玩法，右列商店、收藏、抽奖；位置在 refresh 里按开放了几个往上排紧
    const left: EntryDef[] = [
      { id: 'daily', features: ['daily'], name: 'UI_TAB_DAILY', open: () => ui.go('daily') },
      { id: 'tasks', features: ['tasks'], name: 'UI_TAB_TASKS', open: () => ui.go('tasks') },
      { id: 'play', features: MODES.map((m) => m.feature), name: 'H_FEAT_PLAY', open: () => this.playPopup() },
    ];
    const right: EntryDef[] = [
      { id: 'shop', features: [], name: 'UI_TAB_SHOP', open: () => ui.go('shop') },
      { id: 'album', features: ['album'], name: 'H_FEAT_COLLECTION', open: () => ui.go('collect') },
      { id: 'wheel', features: ['wheel'], name: 'H_FEAT_WHEEL', open: () => ui.go('wheel') },
    ];
    this.rows = { [-1]: left.map((d) => S.sprite(`entry_bubble_${SHEET_ID[d.id]}`)), [1]: right.map((d) => S.sprite(`entry_bubble_${SHEET_ID[d.id]}`)) };
    left.forEach((d) => this.entry(root, d, -1));
    right.forEach((d) => this.entry(root, d, 1));
    this.signInKey(root);
    // 底部：「设置 · 开始 · 选关」
    const st = S.sprite('btn_start');
    this.start = S.group(root, 'start', st.x, st.y, st.w, st.h);
    S.put(this.start, 'btn_start_shadow');
    S.put(this.start, 'btn_start');
    S.label(this.start, 'start', tr('UI_PLAY'));
    this.levelLabel = S.label(this.start, 'level', '');
    this.startW = st.w;
    this.startH = st.h;
    onTap(this.start, () => Flow.startLevel(App.save.data.level), { press: 0.96 });
    this.settingsKey(root);
    this.levelsKey(root);
  }

  /** 一个红点（带柔影），放在 n 里：at 是效果图里画了红点的那一处（别的入口借它的相对位置） */
  private dot(n: Node, at: string, rel: string): Node {
    const S = this.S;
    const r = S.sprite(rel);
    const d = S.sprite(at);
    const g = S.originOf(n);
    const dot = S.sub(n, 'dot', g.ex + d.x - r.x, g.ey + d.y - r.y);
    const shadow = at.replace('red_dot_', 'red_dot_shadow_');
    S.put(dot, shadow, { rel: at });
    S.put(dot, at, { rel: at });
    return dot;
  }

  /** 两侧的一个入口：泡泡（带柔影）+ 图标 + 下面的青绿标签牌；节点原点在泡泡中心 */
  private entry(root: Node, def: EntryDef, col: -1 | 1): void {
    const S = this.S;
    const id = SHEET_ID[def.id];
    const b = S.sprite(`entry_bubble_${id}`);
    const n = S.group(root, def.id, b.x, b.y, ENTRY_HIT_W, ENTRY_HIT_H);
    S.put(n, `entry_bubble_shadow_${id}`);
    S.put(n, `entry_bubble_${id}`);
    const lsh = S.put(n, `entry_label_shadow_${id}`);
    const lpl = S.put(n, `entry_label_${id}`);
    const lp = S.sprite(`entry_label_${id}`);
    const ls = S.sprite(`entry_label_shadow_${id}`);
    S.put(n, `entry_${id}_shadow_${id}`);
    const ic = S.put(n, `entry_${id}_${id}`, { name: 'icon' });
    const label = S.label(n, id, tr(def.name));
    // 只有每日挑战、任务、抽奖画了红点，别的借同一列的相对位置
    const dotAt = S.L.sprites[`red_dot_${id}`] ? `red_dot_${id}` : 'red_dot_daily';
    const dot = this.dot(n, dotAt, dotAt === 'red_dot_daily' ? 'entry_bubble_daily' : `entry_bubble_${id}`);
    // 没有底栏了，切页的「嘟嘟」声放在入口上
    onTap(n, () => this.tapEntry(def), { sound: 'tab' });
    this.entries.set(def.id, { def, labelW: LABEL_MIN, font: S.L.texts[id].size, node: n, icon: ic, lock: null, dot, label, col, plates: { plate: lpl, shadow: lsh, h: lp.h, sh: ls.h, extra: ls.w - lp.w } });
  }

  /** 签到小日历键：头像正下方，签到没开放时不显示；能领时带红点（docs/ux/home.md 第 3 版） */
  private signInKey(root: Node): void {
    const S = this.S;
    const def: EntryDef = { id: 'signin', features: ['signin'], name: 'H_FEAT_SIGNIN', open: () => signInPopup(() => ui.refresh()) };
    const c = S.sprite('calendar_btn_calendar');
    const n = S.group(root, 'signin', c.x, c.y, c.w, c.h);
    S.put(n, 'calendar_btn_shadow_calendar');
    S.put(n, 'calendar_btn_calendar');
    S.put(n, 'calendar_icon_shadow_calendar');
    const ic = S.put(n, 'calendar_icon_calendar', { name: 'icon' });
    const dot = this.dot(n, 'red_dot_calendar', 'calendar_btn_calendar');
    onTap(n, () => this.tapEntry(def), { sound: 'tab' });
    this.entries.set(def.id, { def, labelW: 0, font: 0, node: n, icon: ic, lock: null, dot, label: null });
  }

  /** 「玩法」：特殊挑战、计时无尽二选一；没开放的那项灰着、写「Lv.N」，点了去锁页 */
  private playPopup(): void {
    const s = App.save.data;
    const eco = App.config.eco;
    const p = openPopup({ w: 600, h: 500, title: tr('H_FEAT_PLAY') });
    MODES.forEach((m, i) => {
      const open = App.featureOpen(m.feature);
      const b = button(p.body, {
        color: 'blue',
        w: 480,
        h: 140,
        onTap: () => {
          if (!open) {
            p.close();
            ui.go('lock', { feature: m.feature });
            return;
          }
          p.close();
          m.start();
        },
      });
      at(b.node, 0, 80 - i * 170);
      const row = b.node.getChildByName('row') as Node;
      const ic = img(row, m.icon, 104, 104, 'icon');
      at(ic, -160, 0);
      const name = text(row, tr(m.name), 40, { align: 'left' });
      at(name.node, -90, open ? 0 : 18);
      fit(name, 300, 40, 28);
      if (!open) {
        const lv = text(row, tr('H_ENTRY_LOCKED', Features.unlockLevel(eco, m.feature)), 28, { align: 'left', color: hex('#E3EEFF') });
        at(lv.node, -90, -26);
        b.setEnabled(false);
        (ic.getComponent(Sprite) as Sprite).grayscale = true;
      }
      if (open && m.feature === 'challenge' && Special.available(s, eco) > 0) redDot(b.node, 240 - 10, 70 - 10, 30);
    });
  }

  /** 设置键（「开始」左边，和右边的选关键对称）：青绿方键，齿轮 + 小字 */
  private settingsKey(root: Node): void {
    const S = this.S;
    const k = S.sprite('btn_square_settings');
    const n = S.group(root, 'settings', k.x, k.y, k.w, k.h);
    S.put(n, 'btn_square_shadow_settings');
    S.put(n, 'btn_square_settings');
    S.put(n, 'icon_settings_shadow');
    S.put(n, 'icon_settings');
    const l = S.label(n, 'settings', tr('UI_SETTINGS'));
    fit(l, k.w - 2 * KEY_TEXT_PAD, l.fontSize, 16);
    onTap(n, () => settingsPopup('home'), { press: 0.96 });
  }

  /** 选关键：青绿方键，路牌 + 小字；红点、锁、解锁引导和别的入口一样 */
  private levelsKey(root: Node): void {
    const S = this.S;
    const def: EntryDef = { id: 'levelSelect', features: ['levelSelect'], name: 'H_FEAT_LEVELS', open: () => ui.go('map') };
    const k = S.sprite('btn_square_levels');
    const n = S.group(root, 'levelSelect', k.x, k.y, k.w, k.h);
    S.put(n, 'btn_square_shadow_levels');
    S.put(n, 'btn_square_levels');
    S.put(n, 'icon_levels_shadow');
    const ic = S.put(n, 'icon_levels', { name: 'icon' });
    const label = S.label(n, 'levels', tr(def.name));
    const lock = img(n, 'kit/ic_lock', LOCK, LOCK, 'lock');
    at(lock, k.w / 2 - 26, k.h / 2 - 30);
    // 红点借每日挑战那颗相对泡泡的位置，换算到方键右上角
    const dot = this.dot(n, 'red_dot_daily', 'red_dot_daily');
    at(dot, k.w / 2 - 10, k.h / 2 - 10);
    onTap(n, () => this.tapEntry(def), { press: 0.96, sound: 'tab' });
    this.entries.set(def.id, { def, labelW: k.w - 2 * KEY_TEXT_PAD, font: S.L.texts.levels.size, node: n, icon: ic, lock, dot, label });
  }

  private tapEntry(def: EntryDef): void {
    // 未开放：点进去是锁页（docs/01）；现在只有选关键会在没开放时显示
    if (!isOpen(def)) ui.go('lock', { feature: def.features[0] });
    else def.open();
  }

  override show(): void {
    this.refresh();
    const nodes = Array.from(this.entries.values())
      .map((e) => e.node)
      .filter((n) => n.active);
    enterStagger([...nodes.filter((n) => n !== this.entries.get('levelSelect')?.node), this.start, (this.entries.get('levelSelect') as Entry).node], 0.06);
    Tween.stopAllByTarget(this.start);
    fx.delay(this.node, 0.6, () => {
      this.start.setScale(1, 1, 1);
      fx.breathe(this.start, 0.03, 1.4);
    });
    // 标题轻轻呼吸
    Tween.stopAllByTarget(this.logo);
    this.logo.setScale(1, 1, 1);
    fx.breathe(this.logo, 0.025, 2.4);
    Tween.stopAllByTarget(this.hero);
    this.hero.setPosition(this.hero.position.x, this.heroY, 0);
    fx.bob(this.hero, 6, 2.2);
    // 有红点的入口隔一会晃一下图标，提醒「这里有东西可领」
    for (const e of this.entries.values()) {
      Tween.stopAllByTarget(e.icon);
      e.icon.angle = 0;
      if (e.dot.active) fx.wiggle(e.icon, 7, 2.6);
    }
    // 老存档（已经过了第 1 关）还没答过年龄题：先问（docs/06 第 4 节）
    if (App.save.data.level >= 2 && App.platform.needsAge() && popupCount() === 0) {
      agePopup(() => this.show());
      return;
    }
    // 上次 App 被关掉时有一局没打完：先问接着打吗（docs/01 4.2）
    if (Flow.offerResume()) return;
    // 过关新开放的功能（点「下一关」时攒着的也在里面）；技能这类主页上没有入口的不播
    const visible = Flow.takeUnlocks().filter((f) => this.entryOf(f));
    if (visible.length) {
      fx.delay(this.node, App.config.ui.unlockGuide.delay, () => this.unlockGuide(visible));
      return;
    }
    // 签到：每天第一次回主页、能领时自动弹一次（排在年龄题、接着打、新功能引导后面；docs/ux/home.md 第 3 版）
    const day = today();
    if (autoSignInDay !== day && App.featureOpen('signin') && SignIn.canClaim(App.save.data, day) && popupCount() === 0) {
      autoSignInDay = day;
      fx.delay(this.node, 0.5, () => {
        if (this.node.active && popupCount() === 0) signInPopup(() => ui.refresh());
      });
    }
  }

  /** 开放某个功能后该引导点哪个入口（特殊挑战、计时无尽都在「玩法」里） */
  private entryOf(feature: string): Entry | undefined {
    for (const e of this.entries.values()) if (e.def.features.includes(feature)) return e;
    return undefined;
  }

  override hide(): void {
    this.animGen++;
    Tween.stopAllByTarget(this.logo);
  }

  override refresh(): void {
    const eco = App.config.eco;
    const lvl = App.save.data.level;
    const cleared = Meta.allCleared(lvl, App.config.levelCount);
    this.levelLabel.string = cleared ? tr('UI_ALL_CLEAR') : tr('UI_LEVEL', lvl);
    // 难关、超难关：开始键右上角压一块同色小牌子（火苗「困难」/ 闪电「超难」，docs/09）；全部通关不挂
    const kind = cleared ? 'normal' : levelKind(lvl);
    this.tag?.destroy();
    this.tag = null;
    if (kind !== 'normal') {
      const t = kindTag(this.start, kind, 44, 'tag');
      const tw = (t.getComponent(UITransform) as UITransform).width;
      at(t, this.startW / 2 - 22 - tw / 2, this.startH / 2 - 6);
      this.tag = t;
    }
    const rows = { [-1]: 0, [1]: 0 } as Record<number, number>;
    for (const e of this.entries.values()) {
      const open = isOpen(e.def);
      if (e.lock) {
        // 选关键：没开放时灰着、带锁、标签写「Lv.N」
        e.lock.active = !open;
        (e.icon.getComponent(Sprite) as Sprite).grayscale = !open;
        opacity(e.icon).opacity = open ? 255 : 120;
      } else {
        // 两侧入口和签到键：没开放就不显示，其余在各自那一列往上排紧
        e.node.active = open;
        if (open && e.col) {
          const b = this.rows[e.col][rows[e.col]++];
          at(e.node, this.S.x(b.x), this.S.y(b.y));
        }
      }
      if (e.label) {
        // 字号各入口一样、不缩（文字多了别缩字，放不下就精简文字），fit 只防新文案越界
        const f = e.def.features[0];
        e.label.string = open || !f ? tr(e.def.name) : tr('H_ENTRY_LOCKED', Features.unlockLevel(eco, f));
        if (e.plates) {
          // 两侧入口：牌子按字宽撑（最窄是效果图的 132），撑到最宽还放不下才缩字
          const P = e.plates;
          e.label.fontSize = e.font;
          const w = Math.max(LABEL_MIN, Math.min(LABEL_MAX, Math.ceil(textWidth(e.label)) + 2 * LABEL_PAD));
          resizePlate(P.plate, w, P.h);
          resizePlate(P.shadow, w + P.extra, P.sh);
          fit(e.label, w - 2 * LABEL_PAD, e.font, 16);
        } else fit(e.label, e.labelW, e.font, 16);
      }
      e.dot.active = open && this.hasNews(e.def.id);
    }
  }

  /** 入口用的图标（解锁引导窗里放大显示） */
  private iconKey(id: string): string {
    if (id === 'signin') return this.S.sprite('calendar_icon_calendar').k;
    if (id === 'levelSelect') return this.S.sprite('icon_levels').k;
    const s = SHEET_ID[id];
    return this.S.sprite(`entry_${s}_${s}`).k;
  }

  /** 这个入口里有没有东西可领、可做（红点） */
  private hasNews(id: string): boolean {
    const s = App.save.data;
    const eco = App.config.eco;
    const day = today();
    switch (id) {
      case 'signin':
        return SignIn.canClaim(s, day);
      case 'wheel':
        return Wheel.spinsLeft(s, eco, day) > 0;
      case 'daily':
        return DailyChallenge.canStartFree(s, day);
      case 'album':
        return Album.claimable(s, eco) > 0;
      case 'tasks':
        return Tasks.claimable(s, eco, day) > 0;
      case 'play':
        return App.featureOpen('challenge') && Special.available(s, eco) > 0;
      default:
        return false;
    }
  }

  /** 功能开放的当关过关后，主页播一次解锁动画并引导点进去（docs/01）；特殊挑战、计时无尽讲自己的名字和图标，点「去看看」直接开打 */
  private unlockGuide(features: string[]): void {
    const [f, ...rest] = features;
    const entry = this.entryOf(f) as Entry;
    const mode = MODES.find((m) => m.feature === f);
    const e = { node: entry.node, icon: mode ? mode.icon : this.iconKey(entry.def.id), def: mode ? { ...entry.def, name: mode.name, open: mode.start } : entry.def };
    const p = openPopup({ w: 600, h: 560, title: tr('H_UNLOCK_TITLE'), onClose: () => rest.length && this.unlockGuide(rest) });
    const icon = img(p.body, e.icon, 200, 200, 'icon');
    at(icon, 0, 90);
    fx.rays(p.body, 320).setSiblingIndex(1);
    fx.sparkle(p.body, 0, 90, App.config.ui.unlockGuide.sparks, 200);
    const l = text(p.body, tr('H_UNLOCK_LINE', tr(e.def.name)), 40);
    at(l.node, 0, -60);
    const go = button(p.body, {
      color: 'green',
      w: 360,
      h: 100,
      label: tr('H_GO_LOOK'),
      onTap: () => {
        p.close();
        e.def.open();
      },
    });
    at(go.node, 0, -180);
    fx.ring(e.node.parent as Node, e.node.position.x, e.node.position.y, 100, 320);
    fx.breathe(e.node, 0.08, 0.8);
  }
}

function isOpen(def: EntryDef): boolean {
  return def.features.length === 0 || def.features.some((f) => App.featureOpen(f));
}
