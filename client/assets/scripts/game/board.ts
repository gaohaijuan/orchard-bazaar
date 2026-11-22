// 花串串的场地（docs/01 第 3 节）：横梁、盆、绳、花，拖动 / 点选，按规则事件播动画。
// 只管画和手势，不管规则：手势决定「从哪根绳第几朵拿到哪根绳」，交给 onMove；能不能拿、能不能放问 core/flower/rules.ts，
// 走完由 GamePage 拿事件回来调 animate()。花、盆、花架都是程序画的占位（game/draw.ts；docs/01：出图前用程序画）。版式和演出见 docs/ux/game.md。
import { Color, EventTouch, Node, Sprite, Tween, UITransform, Vec3, tween } from 'cc';
import type { GameUiConfig } from '../core/config';
import * as Rules from '../core/flower/rules';
import type { GameEvent, GameState } from '../core/flower/rules';
import { Move, PARK, Rope } from '../core/flower/types';
import * as fx from '../ui/fx';
import { at, box, hex, img, opacity, slice, TAP_SLOP, tint } from '../ui/kit';
import { darken, drawBouquet, drawFlower, drawOutline, drawPot, drawSpot, drawTrellis, lighten } from './draw';

type BoardCfg = GameUiConfig['board'];
type FlowerCfg = GameUiConfig['flowers'];

interface RopeView {
  root: Node;
  /** 整列的底光（拿起时：能放的亮绿，出发的那根浅灰） */
  glow: Node;
  pot: Node;
  line: Node;
  flowers: Node[];
  lock: Node | null;
}

interface Grab {
  from: number;
  first: number;
  nodes: Node[];
  /** 拿起时每朵花在 lift 层里的位置 */
  base: Vec3[];
  /** 按下的点（board 坐标） */
  start: Vec3;
  dragging: boolean;
  /** 点一下拿起、等着点目标（点选模式） */
  picked: boolean;
  /** 拖动：手指离按下的点多远（花串一朵跟着一朵，后面的慢半拍） */
  dx: number;
  dy: number;
}

export interface BoardHooks {
  /** 玩家要走这一步（能不能走由调用方问规则）；走不了返回 false，花弹回去 */
  onMove: (from: number, first: number, to: number) => boolean;
  /** 收了一盆：盆口冒出的那束花在 board 里的位置和大小、颜色、这是第几盆（GamePage 让花束飞进收花篮、夸一句、算连击） */
  onCollect: (x: number, y: number, color: number, count: number, size: number) => void;
  /** 玩家拿起了一段花（收掉正在演示的提示） */
  onGrab: () => void;
  /** 能不能操作（暂停、结束、演示时不能） */
  canTouch: () => boolean;
  sound: (name: string) => void;
}

function setColor(n: Node, c: Color): void {
  const sp = n.getComponent(Sprite) ?? n.getChildByName('skin')?.getComponent(Sprite);
  if (sp) sp.color = c;
}

function dot(parent: Node, s: number, c: Color, name: string): Node {
  const n = img(parent, 'kit/circle_white', s, s, name);
  (n.getComponent(Sprite) as Sprite).color = c;
  return n;
}

export class Board {
  readonly node: Node;
  views: (RopeView | null)[] = [];
  /** 布局：列宽、花的直径、格高、盆的尺寸、横梁 y、第一格 y */
  colW = 120;
  flower = 90;
  cellH = 92;
  potW = 96;
  potH = 64;
  beamY = 0;
  topCellY = 0;
  private lift: Node;
  private layer: Node;
  /** 落点圈那一层：在绳上面、手里的花下面 */
  private marks: Node;
  private spots: { rope: number; node: Node }[] = [];
  private grab: Grab | null = null;
  /** 正在播动画：先不收手势 */
  private busyUntil = 0;
  private now = 0;
  private s: GameState;

  constructor(
    parent: Node,
    private w: number,
    private h: number,
    s: GameState,
    private cfg: BoardCfg,
    private fc: FlowerCfg,
    private hooks: BoardHooks,
  ) {
    this.s = s;
    this.node = box('board', parent, w, h);
    this.layer = box('ropes', this.node, w, h);
    this.marks = box('marks', this.node, w, h);
    this.lift = box('lift', this.node, w, h);
    this.node.on(Node.EventType.TOUCH_START, (e: EventTouch) => this.touchStart(e));
    this.node.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => this.touchMove(e));
    this.node.on(Node.EventType.TOUCH_END, (e: EventTouch) => this.touchEnd(e));
    this.node.on(Node.EventType.TOUCH_CANCEL, () => this.cancelGrab());
  }

  /** 每帧推进（busy 计时） */
  tick(dt: number): void {
    this.now += dt;
    this.follow(Math.min(1, dt * 14));
  }

  /** 拖动时花串后面的几朵追着各自的位置走：越靠后越慢，像一串花被拎着甩过去 */
  private follow(k: number): void {
    const g = this.grab;
    if (!g || !g.dragging) return;
    for (let i = 1; i < g.nodes.length; i++) {
      const n = g.nodes[i];
      const tx = g.base[i].x + g.dx;
      const ty = g.base[i].y + g.dy + this.cfg.dragLift;
      const f = Math.min(1, k / (1 + i * 0.35));
      n.setPosition(n.position.x + (tx - n.position.x) * f, n.position.y + (ty - n.position.y) * f, 0);
    }
  }

  get busy(): boolean {
    return this.now < this.busyUntil;
  }

  // ---------------------------------------------------------------- 布局

  private measure(s: GameState): void {
    const n = Math.max(1, s.ropes.length);
    const c = this.cfg;
    const maxCap = Math.max(1, Rules.maxCap(s));
    this.colW = Math.min(c.maxColW, (this.w - 16) / n);
    this.flower = Math.min(c.maxFlower, this.colW * c.flowerOfCol);
    this.potW = Math.min(this.colW * 0.86, this.flower * 1.15);
    this.potH = this.potW * 0.7;
    const room = this.h - this.potH - c.beamH - c.ropeTop - 24;
    this.cellH = Math.min(this.flower * c.cellOfFlower, room / maxCap);
    this.flower = Math.min(this.flower, this.cellH / c.cellOfFlower);
    const total = this.potH + c.beamH + c.ropeTop + this.cellH * maxCap;
    const top = Math.min(this.h / 2 - 8, total / 2 + this.h * 0.04);
    this.beamY = top - this.potH - c.beamH / 2;
    this.topCellY = this.beamY - c.beamH / 2 - c.ropeTop - this.cellH / 2;
  }

  ropeX(i: number): number {
    const n = this.s.ropes.length;
    return (i - (n - 1) / 2) * this.colW;
  }

  cellY(k: number): number {
    return this.topCellY - k * this.cellH;
  }

  potY(): number {
    return this.beamY + this.cfg.beamH / 2 + this.potH / 2 - 4;
  }

  private colorOf(c: number): Color {
    return c === PARK ? hex(this.fc.park) : hex(this.fc.kinds[c % this.fc.kinds.length].petal);
  }

  /** 整个重画（开局、撤销、加绳、复活）。intro = 开局的进场：花架先出，盆和花从左到右落下 */
  build(s: GameState, intro = false): void {
    this.cancelGrab(false);
    this.lift.destroyAllChildren();
    const beam = this.redraw(s);
    if (intro) {
      const n = s.ropes.length;
      fx.fadeIn(beam, 0.2);
      this.views.forEach((v, i) => {
        if (!v) return;
        const d = 0.15 + i * this.cfg.introStagger;
        this.dropIn(v.root, d);
        fx.delay(this.node, d + 0.26, () => this.hooks.sound('land'));
      });
      this.busyUntil = this.now + 0.3 + n * this.cfg.introStagger;
    }
  }

  /** 照局面把花架、盆、绳、花重画一遍（lift 层里正在飞的不动）。返回花架节点 */
  private redraw(s: GameState): Node {
    this.s = s;
    this.clearSpots();
    this.layer.destroyAllChildren();
    this.measure(s);
    const n = s.ropes.length;
    const xs: number[] = [];
    for (let i = 0; i <= n; i++) xs.push((i - n / 2) * this.colW);
    const beam = drawTrellis(this.layer, this.colW * n + 20, this.cfg.beamH, hex(this.fc.beam), xs);
    at(beam, 0, this.beamY);
    this.views = s.ropes.map((r, i) => (r ? this.buildRope(i, r) : null));
    return beam;
  }

  private buildRope(i: number, r: Rope): RopeView {
    const root = box(`rope${i}`, this.layer, this.colW, this.h);
    at(root, this.ropeX(i), 0);
    const len = this.cellH * r.cap + this.cfg.ropeTop;
    const glow = slice(root, 'kit/round_white', this.colW - 8, len + 14, 'glow');
    at(glow, 0, this.beamY - this.cfg.beamH / 2 - len / 2 - 4);
    opacity(glow).opacity = 0;
    const col = this.colorOf(r.pot);
    const line = tint(root, this.cfg.lineW, len, r.pot === PARK ? hex(this.fc.parkLine) : lighten(col, 0.25), 'line');
    at(line, 0, this.beamY - this.cfg.beamH / 2 - len / 2);
    const knot = dot(line, this.cfg.lineW * 2.4, r.pot === PARK ? hex(this.fc.parkLine) : lighten(col, 0.25), 'knot');
    at(knot, 0, -len / 2);
    const pot = this.buildPot(root, r.pot);
    at(pot, 0, this.potY());
    const flowers = r.f.map((c, k) => this.buildFlower(root, r.hid[k] ? -1 : c, k));
    let lock: Node | null = null;
    if (r.lock >= 0) lock = this.buildLock(root, r, len);
    return { root, glow, pot, line, flowers, lock };
  }

  private buildPot(parent: Node, c: number): Node {
    const pot = drawPot(parent, this.potW, this.potH, this.colorOf(c), c === PARK);
    // 盆上画一朵小花：不靠颜色也认得出是哪种
    if (c !== PARK) at(drawFlower(pot, c, this.potH * 0.5, this.fc, 'mark'), 0, -this.potH * 0.16);
    return pot;
  }

  private buildFlower(parent: Node, c: number, k: number): Node {
    const n = drawFlower(parent, c, this.flower, this.fc, `f${k}`);
    at(n, 0, this.cellY(k));
    return n;
  }

  /** 藤蔓锁：整列压一层绿，中间一块圆牌画要收的那种花 */
  private buildLock(parent: Node, r: Rope, len: number): Node {
    const lock = box('lock', parent, this.colW, len);
    at(lock, 0, this.beamY - this.cfg.beamH / 2 - len / 2);
    const vine = tint(lock, this.colW * 0.7, len, hex(this.fc.vine), 'vine');
    opacity(vine).opacity = 200;
    const leaves = Math.max(3, Math.round(len / 46));
    for (let i = 0; i < leaves; i++) {
      const lf = dot(lock, this.colW * 0.34, darken(hex(this.fc.vine), i % 2 ? 0.1 : -0.1), `leaf${i}`);
      at(lf, (i % 2 ? 1 : -1) * this.colW * 0.24, len / 2 - 20 - (i * (len - 40)) / Math.max(1, leaves - 1));
    }
    const plaque = dot(lock, this.flower * 0.9, hex(this.fc.plaque), 'plaque');
    dot(plaque, this.flower * 0.76, lighten(hex(this.fc.plaque), 0.35), 'face');
    drawFlower(plaque, r.lock, this.flower * 0.56, this.fc, 'need');
    return lock;
  }

  private dropIn(n: Node, delay: number): void {
    const p = n.position.clone();
    n.setPosition(p.x, p.y + 140, 0);
    const op = opacity(n);
    op.opacity = 0;
    tween(n).delay(delay).to(0.32, { position: p }, { easing: 'backOut' }).start();
    tween(op).delay(delay).to(0.15, { opacity: 255 }).start();
  }

  // ---------------------------------------------------------------- 手势

  private local(e: EventTouch): Vec3 {
    const p = e.getUILocation();
    const out = new Vec3();
    (this.node.getComponent(UITransform) as UITransform).convertToNodeSpaceAR(new Vec3(p.x, p.y, 0), out);
    return out;
  }

  /** x 落在哪根绳的列里；没有返回 -1 */
  ropeAt(x: number): number {
    const n = this.s.ropes.length;
    const i = Math.round(x / this.colW + (n - 1) / 2);
    if (i < 0 || i >= n || !this.s.ropes[i]) return -1;
    return Math.abs(x - this.ropeX(i)) <= this.colW / 2 ? i : -1;
  }

  /** 按在第几朵：按在花上就是那朵；按在绳尾下面的空绳上算绳尾；按在盆上、横梁上返回 -1 */
  private cellAt(rope: number, y: number): number {
    const r = this.s.ropes[rope];
    if (!r || r.f.length === 0) return -1;
    const k = Math.floor((this.topCellY + this.cellH / 2 - y) / this.cellH);
    if (k < 0 || k >= r.cap + 1) return -1;
    return Math.min(k, r.f.length - 1);
  }

  private touchStart(e: EventTouch): void {
    if (!this.hooks.canTouch() || this.busy) return;
    // 拖着的时候第二根手指按下：不管
    if (this.grab && !this.grab.picked) return;
    const p = this.local(e);
    const rope = this.ropeAt(p.x);
    // 点选模式：已经拿着一段，点了另一根绳 = 放到那根绳
    if (this.grab && this.grab.picked) {
      const g = this.grab;
      if (rope >= 0 && rope !== g.from) {
        this.tryDrop(rope);
        return;
      }
      this.cancelGrab();
      if (rope === g.from) return;
    }
    if (rope < 0) return;
    const first = this.cellAt(rope, p.y);
    if (first < 0) return;
    if (!Rules.canGrab(this.s, rope, first)) {
      const v = this.views[rope];
      if (v) fx.shake(v.lock ?? v.flowers[first] ?? v.root, 6);
      this.hooks.sound('error');
      return;
    }
    this.pick(rope, first, p);
  }

  private pick(from: number, first: number, start: Vec3): void {
    const v = this.views[from] as RopeView;
    const nodes = v.flowers.slice(first);
    const base: Vec3[] = [];
    for (const n of nodes) {
      const wp = n.worldPosition.clone();
      n.parent = this.lift;
      const lp = new Vec3();
      (this.lift.getComponent(UITransform) as UITransform).convertToNodeSpaceAR(wp, lp);
      n.setPosition(lp);
      base.push(lp.clone());
      Tween.stopAllByTarget(n);
      tween(n).to(0.08, { scale: new Vec3(this.cfg.liftScale, this.cfg.liftScale, 1) }).start();
    }
    this.grab = { from, first, nodes, base, start, dragging: false, picked: false, dx: 0, dy: 0 };
    this.showTargets(from, first);
    this.hooks.onGrab();
    this.hooks.sound('bo');
  }

  private touchMove(e: EventTouch): void {
    const g = this.grab;
    if (!g || g.picked) return;
    const p = this.local(e);
    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    if (!g.dragging && Math.hypot(dx, dy) > TAP_SLOP) g.dragging = true;
    if (!g.dragging) return;
    // 按住的那朵跟着手指（往上提一点，不被手指挡住），下面的几朵慢半拍追上来
    g.dx = dx;
    g.dy = dy;
    g.nodes[0].setPosition(g.base[0].x + dx, g.base[0].y + dy + this.cfg.dragLift, 0);
    this.follow(0.5);
    this.hover(this.ropeAt(p.x));
  }

  private touchEnd(e: EventTouch): void {
    const g = this.grab;
    if (!g || g.picked) return;
    if (!g.dragging) {
      // 点了一下：拿起来悬着，等着点目标绳（每根能放的绳上出落点圈）
      g.picked = true;
      this.views.forEach((_v, i) => {
        if (i !== g.from && Rules.canDrop(this.s, g.from, g.first, i)) this.addSpots(i, g.nodes.length);
      });
      g.nodes.forEach((n, k) => {
        Tween.stopAllByTarget(n);
        tween(n)
          .to(0.1, { position: new Vec3(g.base[k].x, g.base[k].y + this.cfg.pickLift, 0), scale: new Vec3(this.cfg.liftScale, this.cfg.liftScale, 1) })
          .start();
      });
      return;
    }
    const to = this.ropeAt(this.local(e).x);
    if (to < 0 || to === g.from) {
      this.cancelGrab();
      return;
    }
    this.tryDrop(to);
  }

  private tryDrop(to: number): void {
    const g = this.grab as Grab;
    if (!Rules.canDrop(this.s, g.from, g.first, to) || !this.hooks.onMove(g.from, g.first, to)) {
      const v = this.views[to];
      if (v) fx.shake(v.root, 6);
      this.hooks.sound('error');
      this.cancelGrab();
    }
  }

  /** 放下手里的一段：花弹回原位 */
  cancelGrab(animate = true): void {
    const g = this.grab;
    this.grab = null;
    this.clearTargets();
    if (!g) return;
    const v = this.views[g.from];
    g.nodes.forEach((n, k) => {
      if (!n.isValid) return;
      const wp = n.worldPosition.clone();
      if (v) {
        n.parent = v.root;
        const lp = new Vec3();
        (v.root.getComponent(UITransform) as UITransform).convertToNodeSpaceAR(wp, lp);
        n.setPosition(lp);
      }
      Tween.stopAllByTarget(n);
      const home = new Vec3(0, this.cellY(g.first + k), 0);
      if (animate) tween(n).to(0.14, { position: home, scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();
      else {
        n.setPosition(home);
        n.setScale(1, 1, 1);
      }
    });
  }

  private showTargets(from: number, first: number): void {
    this.views.forEach((v, i) => {
      if (!v) return;
      const op = opacity(v.glow);
      Tween.stopAllByTarget(op);
      if (i === from) {
        setColor(v.glow, hex(this.fc.glowFrom));
        op.opacity = 70;
      } else if (Rules.canDrop(this.s, from, first, i)) {
        setColor(v.glow, hex(this.fc.glowOk));
        op.opacity = 80;
      } else op.opacity = 0;
    });
  }

  /** 拖到哪根绳上面：能放的那根更亮，下一个空位上出落点圈（docs/ux/game.md） */
  private hover(rope: number): void {
    const g = this.grab;
    if (!g) return;
    let target = -1;
    this.views.forEach((v, i) => {
      if (!v || i === g.from) return;
      const ok = Rules.canDrop(this.s, g.from, g.first, i);
      opacity(v.glow).opacity = ok ? (i === rope ? 150 : 80) : 0;
      if (ok && i === rope) target = i;
    });
    if (this.spots.length > 0 && this.spots[0].rope === target) return;
    this.clearSpots();
    if (target >= 0) this.addSpots(target, g.nodes.length);
  }

  /** 在第 rope 根绳接下来的 count 个空位上各画一个落点圈 */
  private addSpots(rope: number, count: number): void {
    const r = this.s.ropes[rope];
    if (!r) return;
    for (let k = 0; k < count; k++) {
      const n = drawSpot(this.marks, this.flower * 0.94, hex(this.fc.glowOk));
      at(n, this.ropeX(rope), this.cellY(r.f.length + k));
      fx.popIn(n, k * 0.03, 0.16);
      tween(n).repeatForever(tween(n).by(6, { angle: -360 })).start();
      this.spots.push({ rope, node: n });
    }
  }

  private clearSpots(): void {
    for (const sp of this.spots) {
      Tween.stopAllByTarget(sp.node);
      sp.node.destroy();
    }
    this.spots = [];
  }

  private clearTargets(): void {
    this.clearSpots();
    for (const v of this.views) {
      if (!v) continue;
      Tween.stopAllByTarget(opacity(v.glow));
      opacity(v.glow).opacity = 0;
    }
  }

  // ---------------------------------------------------------------- 动画

  /**
   * 走完一步以后按事件播：一段花落到目标绳；收盆的绳花一朵朵缩进盆里、盆弹一下（hooks.onCollect），
   * 换上的新绳从上面落下来；问号花翻开；藤蔓散开。s 是走完以后的局面（场地最后照它画）
   */
  animate(events: GameEvent[], s: GameState): number {
    const c = this.cfg;
    const mv = events.find((e): e is Extract<GameEvent, { type: 'move' }> => e.type === 'move');
    const collects = events.filter((e): e is Extract<GameEvent, { type: 'collect' }> => e.type === 'collect');
    const collected = new Set(collects.map((e) => e.rope));
    // 1. 正在动的花：手里拿着的（拖动、点选），没有（代打、提示、演示）就从源绳上取
    let movers: Node[] = [];
    if (mv) {
      if (this.grab && this.grab.from === mv.from && this.grab.first === mv.first) movers = this.grab.nodes;
      else {
        const v = this.views[mv.from];
        movers = v ? v.flowers.slice(mv.first) : [];
        for (const n of movers) this.toLift(n);
      }
      this.grab = null;
      this.clearTargets();
    }
    // 2. 收盆的绳整根摘下来当「残影」：花和盆留在 lift 层里播完再删
    const ghosts = new Map<number, { pot: Node; flowers: Node[] }>();
    for (const i of collected) {
      const v = this.views[i];
      if (!v) continue;
      const fl = v.flowers.filter((n) => n.parent === v.root);
      for (const n of fl) this.toLift(n);
      this.toLift(v.pot);
      ghosts.set(i, { pot: v.pot, flowers: fl });
    }
    // 3. 走之前的目标绳有几朵（动画的落点）
    const destLen = mv ? (collected.has(mv.to) ? (this.s.ropes[mv.to]?.f.length ?? 0) : (s.ropes[mv.to]?.f.length ?? 0) - mv.count) : 0;
    const destX = mv ? this.ropeX(mv.to) : 0;
    // 4. 照新局面重画（收盆的绳、刚落下的花先藏着）
    this.redraw(s);
    let t = 0;
    // 5. 落花：一朵接一朵落到空位上，落地压一下、响一声
    if (mv) {
      const dv = this.views[mv.to];
      const landing = !collected.has(mv.to) && dv ? dv.flowers.slice(destLen) : [];
      for (const ln of landing) ln.active = false;
      movers.forEach((m, k) => {
        Tween.stopAllByTarget(m);
        const to = new Vec3(destX, this.cellY(destLen + k), 0);
        tween(m)
          .delay(k * 0.03)
          .to(c.flySec, { position: to, scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
          .call(() => {
            if (k === 0) this.hooks.sound('bowl');
            const real = landing[k];
            if (real && real.isValid) {
              real.active = true;
              fx.squash(real, 0.82);
              m.destroy();
            } else if (!collected.has(mv.to)) m.destroy();
            else fx.squash(m, 0.82);
          })
          .start();
      });
      t = c.flySec + movers.length * 0.03 + (collects.length > 0 ? 0.2 : 0);
    }
    // 6. 收盆（docs/ux/game.md）：花从下往上依次缩进盆里 → 盆弹一下、盆口冒出一束花 → 交给 onCollect（花束飞进收花篮）→ 盆收走，新绳落下
    let free = t;
    collects.forEach((e, ci) => {
      const g = ghosts.get(e.rope);
      if (!g) return;
      const t0 = t + ci * 0.18;
      const x = this.ropeX(e.rope);
      const py = this.potY();
      const mouth = py + this.potH * 0.36;
      // 从绳尾往上：刚落下的那一段在最下面，然后是绳上原有的
      const own = g.flowers.slice().sort((a, b) => a.position.y - b.position.y);
      const fl = mv && mv.to === e.rope ? movers.slice().reverse().concat(own) : own;
      fl.forEach((f, k) => {
        tween(f)
          .delay(t0 + k * c.collectStep)
          .to(0.14, { position: new Vec3(x, py, 0), scale: new Vec3(0.25, 0.25, 1) }, { easing: 'quadIn' })
          .call(() => {
            this.hooks.sound('pop');
            if (g.pot?.isValid) fx.squash(g.pot, 0.9);
            f.destroy();
          })
          .start();
      });
      const tp = t0 + fl.length * c.collectStep + 0.14;
      const size = this.potW * 1.05;
      fx.delay(this.node, tp, () => {
        this.hooks.sound('bowlDone');
        const col = this.colorOf(e.color);
        fx.sparkle(this.lift, x, mouth, 10, this.potW, col, 30);
        fx.ring(this.lift, x, mouth, this.potW * 0.6, this.potW * 2, lighten(col, 0.3), 0.4);
        const bq = drawBouquet(this.lift, e.color, size, this.fc);
        at(bq, x, mouth - 6);
        bq.setScale(0.2, 0.2, 1);
        tween(bq)
          .to(0.2, { scale: new Vec3(1.12, 1.12, 1) }, { easing: 'backOut' })
          .to(0.1, { scale: new Vec3(1, 1, 1) })
          .delay(0.08)
          .call(() => {
            bq.destroy();
            this.hooks.onCollect(x, mouth - 6, e.color, e.count, size);
          })
          .start();
      });
      if (g.pot) {
        tween(g.pot)
          .delay(tp)
          .to(0.1, { scale: new Vec3(1.22, 0.86, 1) })
          .to(0.14, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
          .delay(0.16)
          .to(0.18, { scale: new Vec3(0, 0, 1) }, { easing: 'backIn' })
          .call(() => g.pot.destroy())
          .start();
      }
      const nv = this.views[e.rope];
      if (nv) {
        this.dropIn(nv.root, tp + 0.42);
        fx.delay(this.node, tp + 0.42 + 0.26, () => this.hooks.sound('land'));
      }
      // 花束冒出来以后就能接着走（新绳还在往下落，不挡操作）
      free = Math.max(free, tp + (nv ? 0.5 : 0.3));
      t = Math.max(t, tp + (nv ? 0.74 : 0.4));
    });
    // 7. 翻花、解锁
    for (const e of events) {
      if (e.type === 'reveal') {
        const f = this.views[e.rope]?.flowers[e.cell];
        if (f) {
          f.setScale(0, 1, 1);
          tween(f).delay(free).to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
          fx.delay(this.node, free, () => {
            this.hooks.sound('card');
            fx.sparkle(this.lift, this.ropeX(e.rope), this.cellY(e.cell), 6, this.flower * 0.8, lighten(this.colorOf(e.color), 0.3), 24);
          });
        }
      } else if (e.type === 'unlock') {
        const x = this.ropeX(e.rope);
        fx.delay(this.node, free, () => {
          this.hooks.sound('unlock');
          for (let k = 0; k < 3; k++) fx.sparkle(this.lift, x, this.cellY(k * 2), 10, 130, lighten(hex(this.fc.vine), 0.2), 30);
        });
      }
    }
    this.busyUntil = this.now + free;
    return t;
  }

  private toLift(n: Node): void {
    const wp = n.worldPosition.clone();
    n.parent = this.lift;
    const lp = new Vec3();
    (this.lift.getComponent(UITransform) as UITransform).convertToNodeSpaceAR(wp, lp);
    n.setPosition(lp);
  }

  /** 加了一根绳（技能、复活）：整个重画，新绳从上面落下 */
  added(s: GameState, rope: number): void {
    this.build(s);
    const v = this.views[rope];
    if (v) this.dropIn(v.root, 0.05);
    fx.delay(this.node, 0.3, () => this.hooks.sound('land'));
    this.busyUntil = this.now + 0.4;
  }

  // ---------------------------------------------------------------- 提示

  /**
   * 提示一步（闲着不点、提示技能、第一关的引导）：描边框圈出要拿的那一段，目标绳的空位上出落点圈，
   * 一只手按住这一段拖到目标绳、松开，反复演示。返回提示节点（调用方负责销毁）
   */
  hint(m: Move): Node | null {
    const [from, first, to] = m;
    const r = this.s.ropes[from];
    const dest = this.s.ropes[to];
    if (!r || !dest || !this.views[to]) return null;
    const n = box('hint', this.marks, this.w, this.h);
    const count = r.f.length - first;
    const x = this.ropeX(from);
    const tx = this.ropeX(to);
    const y0 = this.cellY(first);
    const y1 = this.cellY(r.f.length - 1);
    const pad = this.flower * 1.08;
    const frame = drawOutline(n, pad, y0 - y1 + pad, hex(this.fc.hint));
    at(frame, x, (y0 + y1) / 2);
    fx.breathe(frame, 0.04, 0.9);
    for (let k = 0; k < count; k++) {
      const sp = drawSpot(n, this.flower * 0.94, hex(this.fc.hint));
      at(sp, tx, this.cellY(dest.f.length + k));
      tween(sp).repeatForever(tween(sp).by(6, { angle: -360 })).start();
    }
    // 手：指尖在图的左上（按在这一段最上面那朵上），按下 → 拖过去 → 松开淡出 → 回到起点
    const hand = img(n, 'skin/j_finger', 84, 120, 'finger');
    const op = opacity(hand);
    const p0 = new Vec3(x + 17, y0 - 60, 0);
    const p1 = new Vec3(tx + 17, this.cellY(dest.f.length) - 60, 0);
    const loop = (): void => {
      if (!hand.isValid) return;
      hand.setPosition(p0);
      hand.setScale(1.12, 1.12, 1);
      op.opacity = 0;
      tween(op).to(0.15, { opacity: 255 }).delay(1.05).to(0.2, { opacity: 0 }).start();
      tween(hand)
        .to(0.2, { scale: new Vec3(0.94, 0.94, 1) }, { easing: 'quadOut' })
        .delay(0.12)
        .to(0.7, { position: p1 }, { easing: 'quadInOut' })
        .delay(0.12)
        .to(0.2, { scale: new Vec3(1.12, 1.12, 1) })
        .delay(0.3)
        .call(loop)
        .start();
    };
    loop();
    return n;
  }
}
