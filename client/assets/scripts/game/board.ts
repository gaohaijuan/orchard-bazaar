// 花串串的场地（docs/01 第 3 节）：横梁、盆、绳、花，拖动 / 点选，按规则事件播动画。
// 只管画和手势，不管规则：手势决定「从哪根绳第几朵拿到哪根绳」，交给 onMove；能不能拿、能不能放问 core/flower/rules.ts，
// 走完由 GamePage 拿事件回来调 animate()。轨道、核心和充能舱由局面驱动，保留各颜色的独立标记。
import { Color, EventTouch, Graphics, Node, Sprite, Tween, UITransform, Vec3, tween } from 'cc';
import type { GameUiConfig } from '../core/config';
import * as Rules from '../core/flower/rules';
import type { GameEvent, GameState } from '../core/flower/rules';
import { Move, PARK, Rope } from '../core/flower/types';
import * as fx from '../ui/fx';
import { at, box, hex, img, opacity, slice, text, TAP_SLOP, tint } from '../ui/kit';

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
}

export interface BoardHooks {
  /** 玩家要走这一步（能不能走由调用方问规则）；走不了返回 false，花弹回去 */
  onMove: (from: number, first: number, to: number) => boolean;
  /** 收了一盆：盆在 board 里的位置、颜色、这是第几盆（GamePage 飞到顶栏、连击、音效） */
  onCollect: (x: number, y: number, color: number, count: number) => void;
  /** 能不能操作（暂停、结束、演示时不能） */
  canTouch: () => boolean;
  sound: (name: string) => void;
}

/** 颜色混白：k = 0 原色，1 纯白 */
function lighten(c: Color, k: number): Color {
  return new Color(c.r + (255 - c.r) * k, c.g + (255 - c.g) * k, c.b + (255 - c.b) * k, c.a);
}

function darken(c: Color, k: number): Color {
  return new Color(c.r * (1 - k), c.g * (1 - k), c.b * (1 - k), c.a);
}

function setColor(n: Node, c: Color): void {
  const sp = n.getComponent(Sprite) ?? n.getChildByName('skin')?.getComponent(Sprite);
  if (sp) sp.color = c;
}

/** 染了色的圆角块（盆、牌子） */
function roundBox(parent: Node, w: number, h: number, c: Color, name: string): Node {
  const n = slice(parent, 'kit/round_white', w, h, name);
  setColor(n, c);
  return n;
}

function dot(parent: Node, s: number, c: Color, name: string): Node {
  const n = img(parent, 'kit/circle_white', s, s, name);
  (n.getComponent(Sprite) as Sprite).color = c;
  return n;
}

/** 规则颜色映射到亮色和符号，充能舱和能量锁用同一标记。 */
export function drawCore(parent: Node, color: number, size: number, fc: FlowerCfg, name = 'core'): Node {
  const node = box(name, parent, size, size);
  const index = color >= 0 ? color % fc.kinds.length : 0;
  const kind = color >= 0 ? fc.kinds[index] : fc.hidden;
  const shell = hex(kind.petal);
  const g = node.addComponent(Graphics);
  const polygon = (sides: number, radius: number, y = 0): void => {
    for (let i = 0; i < sides; i++) {
      const angle = Math.PI / 2 + i * Math.PI * 2 / sides;
      const x = Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (i === 0) g.moveTo(x, py);
      else g.lineTo(x, py);
    }
    g.close();
  };
  g.fillColor = hex('#101C36');
  polygon(6, size * 0.51);
  g.fill();
  g.fillColor = darken(shell, 0.16);
  g.strokeColor = lighten(shell, 0.66);
  g.lineWidth = Math.max(1, size * 0.042);
  polygon(6, size * 0.45);
  g.fill();
  polygon(6, size * 0.45);
  g.stroke();

  g.fillColor = hex('#172645');
  g.circle(0, size * 0.02, size * 0.275);
  g.fill();
  if (color < 0) {
    text(node, '?', Math.round(size * 0.42), { color: hex('#F2F5FF') });
    return node;
  }
  g.fillColor = lighten(shell, 0.7);
  polygon(3 + index % 3, size * 0.17, size * 0.04);
  g.fill();
  const marks = 1 + Math.floor(index / 3);
  for (let i = 0; i < marks; i++) {
    g.circle((i - (marks - 1) / 2) * size * 0.12, -size * 0.32, size * 0.036);
  }
  g.fill();
  return node;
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
    this.lift = box('lift', this.node, w, h);
    this.node.on(Node.EventType.TOUCH_START, (e: EventTouch) => this.touchStart(e));
    this.node.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => this.touchMove(e));
    this.node.on(Node.EventType.TOUCH_END, (e: EventTouch) => this.touchEnd(e));
    this.node.on(Node.EventType.TOUCH_CANCEL, () => this.cancelGrab());
  }

  /** 每帧推进（busy 计时） */
  tick(dt: number): void {
    this.now += dt;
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
    this.potH = this.potW * 0.62;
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

  /** 整个重画（开局、撤销、加绳、复活）。intro = 开局的进场：横梁先出，盆和花从左到右落下 */
  build(s: GameState, intro = false): void {
    this.s = s;
    this.cancelGrab(false);
    this.layer.destroyAllChildren();
    this.lift.destroyAllChildren();
    this.measure(s);
    const n = s.ropes.length;
    const beam = roundBox(this.layer, this.colW * n + 24, this.cfg.beamH, hex(this.fc.beam), 'beam');
    at(beam, 0, this.beamY);
    const beamTop = tint(beam, this.colW * n + 24, 4, lighten(hex(this.fc.beam), 0.3), 'hi');
    at(beamTop, 0, this.cfg.beamH / 2 - 2);
    this.views = s.ropes.map((r, i) => (r ? this.buildRope(i, r) : null));
    if (intro) {
      fx.fadeIn(beam, 0.2);
      this.views.forEach((v, i) => v && this.dropIn(v.root, 0.15 + i * this.cfg.introStagger));
      this.busyUntil = this.now + 0.3 + n * this.cfg.introStagger;
    }
  }

  private buildRope(i: number, r: Rope): RopeView {
    const root = box(`rope${i}`, this.layer, this.colW, this.h);
    at(root, this.ropeX(i), 0);
    const len = this.cellH * r.cap + this.cfg.ropeTop;
    const glow = tint(root, this.colW - 6, len + this.potH + this.cfg.beamH + 10, hex('#FFFFFF'), 'glow');
    at(glow, 0, this.beamY - len / 2 + (this.potH + this.cfg.beamH) / 2);
    opacity(glow).opacity = 0;
    const col = this.colorOf(r.pot);
    const railColor = r.pot === PARK ? hex(this.fc.parkLine) : lighten(col, 0.25);
    const line = roundBox(root, this.cfg.lineW * 1.65, len, darken(railColor, 0.39), 'rail');
    const spine = tint(line, Math.max(2, this.cfg.lineW * 0.32), len - 8, railColor, 'rail-inset');
    opacity(spine).opacity = 175;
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
    const col = this.colorOf(c);
    const pot = box('pot', parent, this.potW, this.potH);
    const body = roundBox(pot, this.potW * 0.94, this.potH * 0.85, hex('#182840'), 'chamber');
    at(body, 0, -this.potH * 0.03);
    const panel = roundBox(body, this.potW * 0.80, this.potH * 0.61, darken(col, 0.51), 'chamber-panel');
    at(panel, 0, -this.potH * 0.03);
    const rim = roundBox(pot, this.potW * 0.84, this.potH * 0.14, lighten(col, 0.23), 'chamber-rim');
    at(rim, 0, this.potH * 0.31);
    if (c !== PARK) {
      const mark = drawCore(body, c, this.potH * 0.51, this.fc, 'mark');
      at(mark, 0, -this.potH * 0.03);
    } else {
      tint(body, this.potW * 0.4, 4, hex(this.fc.parkLine), 'buffer-mark');
    }
    return pot;
  }

  private buildFlower(parent: Node, c: number, k: number): Node {
    const n = drawCore(parent, c, this.flower, this.fc, `f${k}`);
    at(n, 0, this.cellY(k));
    return n;
  }

  /** 能量锁：轨道隔离条和可解锁的核心标识。 */
  private buildLock(parent: Node, r: Rope, len: number): Node {
    const lock = box('lock', parent, this.colW, len);
    at(lock, 0, this.beamY - this.cfg.beamH / 2 - len / 2);
    const barrier = roundBox(lock, this.colW * 0.76, len, hex(this.fc.vine), 'energy-barrier');
    opacity(barrier).opacity = 156;
    const segments = Math.max(3, Math.round(len / 54));
    for (let i = 0; i < segments; i++) {
      const stripe = tint(lock, this.colW * 0.63, 4, hex('#B9CBFF'), `barrier-${i}`);
      at(stripe, 0, len / 2 - 16 - i * (len - 32) / (segments - 1));
      stripe.angle = -24;
      opacity(stripe).opacity = 165;
    }
    const plaque = dot(lock, this.flower * 0.9, hex(this.fc.plaque), 'plaque');
    dot(plaque, this.flower * 0.76, lighten(hex(this.fc.plaque), 0.35), 'face');
    drawCore(plaque, r.lock, this.flower * 0.56, this.fc, 'need');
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
    this.grab = { from, first, nodes, base, start, dragging: false, picked: false };
    this.showTargets(from, first);
    this.hooks.sound('tap');
  }

  private touchMove(e: EventTouch): void {
    const g = this.grab;
    if (!g || g.picked) return;
    const p = this.local(e);
    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    if (!g.dragging && Math.hypot(dx, dy) > TAP_SLOP) g.dragging = true;
    if (!g.dragging) return;
    // 花串的头跟着手指（往上提一点，不被手指挡住）
    g.nodes.forEach((n, k) => n.setPosition(g.base[k].x + dx, g.base[k].y + dy + this.cfg.dragLift, 0));
    this.hover(this.ropeAt(p.x));
  }

  private touchEnd(e: EventTouch): void {
    const g = this.grab;
    if (!g || g.picked) return;
    if (!g.dragging) {
      // 点了一下：拿起来悬着，等着点目标绳
      g.picked = true;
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
        op.opacity = 90;
      } else if (Rules.canDrop(this.s, from, first, i)) {
        setColor(v.glow, hex(this.fc.glowOk));
        op.opacity = 110;
      } else op.opacity = 0;
    });
  }

  private hover(rope: number): void {
    const g = this.grab;
    if (!g) return;
    this.views.forEach((v, i) => {
      if (!v || i === g.from) return;
      const ok = Rules.canDrop(this.s, g.from, g.first, i);
      opacity(v.glow).opacity = ok ? (i === rope ? 190 : 110) : 0;
    });
  }

  private clearTargets(): void {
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
    this.s = s;
    this.layer.destroyAllChildren();
    this.measure(s);
    const n = s.ropes.length;
    const beam = tint(this.layer, this.colW * n + 24, c.beamH, hex(this.fc.beam), 'beam');
    at(beam, 0, this.beamY);
    at(tint(beam, this.colW * n + 24, 4, lighten(hex(this.fc.beam), 0.3), 'hi'), 0, c.beamH / 2 - 2);
    this.views = s.ropes.map((r, i) => (r ? this.buildRope(i, r) : null));
    let t = 0;
    // 5. 落花
    if (mv) {
      const dv = this.views[mv.to];
      const landing = !collected.has(mv.to) && dv ? dv.flowers.slice(destLen) : [];
      for (const ln of landing) ln.active = false;
      movers.forEach((m, k) => {
        Tween.stopAllByTarget(m);
        const to = new Vec3(destX, this.cellY(destLen + k), 0);
        tween(m)
          .delay(k * 0.02)
          .to(c.flySec, { position: to, scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
          .call(() => {
            const real = landing[k];
            if (real && real.isValid) {
              real.active = true;
              fx.squash(real, 0.86);
              m.destroy();
            } else if (!collected.has(mv.to)) m.destroy();
          })
          .start();
      });
      if (collected.has(mv.to)) {
        const g = ghosts.get(mv.to) ?? { pot: null as unknown as Node, flowers: [] };
        g.flowers = g.flowers.concat(movers);
        ghosts.set(mv.to, g);
      }
      t = c.flySec + movers.length * 0.02;
      this.hooks.sound('tap');
    }
    // 6. 收盆：花从下往上缩进盆里，盆弹一下飞走；新绳落下
    collects.forEach((e, ci) => {
      const g = ghosts.get(e.rope);
      const t0 = t + ci * 0.15;
      const x = this.ropeX(e.rope);
      const py = this.potY();
      if (g) {
        const fl = g.flowers.slice().sort((a, b) => a.position.y - b.position.y);
        fl.forEach((f, k) => {
          tween(f)
            .delay(t0 + k * c.collectStep)
            .to(0.16, { position: new Vec3(x, py, 0), scale: new Vec3(0.2, 0.2, 1) }, { easing: 'quadIn' })
            .call(() => f.destroy())
            .start();
        });
        const tp = t0 + fl.length * c.collectStep + 0.16;
        if (g.pot) {
          tween(g.pot)
            .delay(tp)
            .to(0.1, { scale: new Vec3(1.25, 1.25, 1) })
            .to(0.1, { scale: new Vec3(1, 1, 1) })
            .call(() => {
              this.hooks.onCollect(x, py, e.color, e.count);
              fx.sparkle(this.lift, x, py, 10, 100, this.colorOf(e.color), 28);
            })
            .to(0.2, { scale: new Vec3(0, 0, 1) }, { easing: 'quadIn' })
            .call(() => g.pot.destroy())
            .start();
        }
        const nv = this.views[e.rope];
        if (nv) this.dropIn(nv.root, tp + 0.25);
        t = Math.max(t, tp + 0.55);
      }
    });
    // 7. 翻花、解锁
    for (const e of events) {
      if (e.type === 'reveal') {
        const f = this.views[e.rope]?.flowers[e.cell];
        if (f) {
          f.setScale(0, 1, 1);
          tween(f).delay(t).to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        }
      } else if (e.type === 'unlock') {
        const x = this.ropeX(e.rope);
        fx.delay(this.node, t, () => fx.sparkle(this.lift, x, this.cellY(2), 14, 140, hex(this.fc.vine), 30));
      }
    }
    this.busyUntil = this.now + t;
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
    this.busyUntil = this.now + 0.4;
  }

  // ---------------------------------------------------------------- 提示

  /** 提示一步：圈出要拿的那一段，目标绳亮起，一只手从这一段划到目标绳。返回提示节点（调用方负责销毁） */
  hint(m: Move): Node | null {
    const [from, first, to] = m;
    const r = this.s.ropes[from];
    if (!r || !this.views[to]) return null;
    const n = box('hint', this.lift, this.w, this.h);
    const count = r.f.length - first;
    const x = this.ropeX(from);
    const y0 = this.cellY(first);
    const y1 = this.cellY(r.f.length - 1);
    const ring = slice(n, 'kit/round_white', this.colW * 0.96, Math.abs(y0 - y1) + this.cellH, 'ring');
    setColor(ring, hex(this.fc.glowOk, 120));
    at(ring, x, (y0 + y1) / 2);
    fx.breathe(ring, 0.05, 0.8);
    const tv = this.views[to] as RopeView;
    const tr = this.s.ropes[to] as Rope;
    const glow = tint(n, this.colW - 6, this.cellH * Math.max(1, count), hex(this.fc.glowOk), 'target');
    opacity(glow).opacity = 120;
    at(glow, tv.root.position.x, this.cellY(tr.f.length + (count - 1) / 2));
    fx.breathe(glow, 0.06, 0.8);
    const hand = img(n, 'skin/j_finger', 84, 120, 'finger');
    const ay = (y0 + y1) / 2;
    at(hand, x + 20, ay - 50);
    const loop = (): void => {
      if (!hand.isValid) return;
      hand.setPosition(x + 20, ay - 50, 0);
      tween(hand)
        .to(0.7, { position: new Vec3(tv.root.position.x + 20, this.cellY(tr.f.length) - 50, 0) }, { easing: 'quadInOut' })
        .delay(0.35)
        .call(loop)
        .start();
    };
    loop();
    return n;
  }
}
