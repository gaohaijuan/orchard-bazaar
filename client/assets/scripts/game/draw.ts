// 花串串的程序画（出图前的占位，docs/03；设计稿 docs/ux/design-v1.jpg）：花、圆肚花盆、竹竿、绳、收成花廊和小藤篮、花束、
// 玻璃罩和纸签、落点圈、提示框、背景、结算页的大花篮。全部用 Graphics 画，局内（board.ts、gameView.ts）和结算页（result.ts）共用。
// 画的时候用「设计稿坐标」（y 向下），由 Pen 换成节点坐标（y 向上），所以路径可以直接照设计稿抄。
import { Color, Graphics, Node } from 'cc';
import type { FlowerKind, GameUiConfig } from '../core/config';
import { at, box, hex, text } from '../ui/kit';

type FlowerCfg = GameUiConfig['flowers'];

function mixTo(a: Color, b: Color, t: number): Color {
  return new Color(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, 255);
}

/** 颜色混白：k = 0 原色，1 纯白 */
export function lighten(c: Color, k: number): Color {
  return new Color(c.r + (255 - c.r) * k, c.g + (255 - c.g) * k, c.b + (255 - c.b) * k, c.a);
}

export function darken(c: Color, k: number): Color {
  return new Color(c.r * (1 - k), c.g * (1 - k), c.b * (1 - k), c.a);
}

export function alpha(c: Color, a: number): Color {
  return new Color(c.r, c.g, c.b, a);
}

const WHITE = new Color(255, 255, 255, 255);
const KAPPA = 0.5523;

/** 带平移、缩放、旋转的画笔：坐标按设计稿写（y 向下，角度顺时针），落到 Graphics 上时翻成 y 向上 */
class Pen {
  private c: number;
  private s: number;

  constructor(
    readonly g: Graphics,
    private ox = 0,
    private oy = 0,
    private k = 1,
    private deg = 0,
  ) {
    const a = (deg * Math.PI) / 180;
    this.c = Math.cos(a);
    this.s = Math.sin(a);
  }

  private px(x: number, y: number): number {
    return (x * this.c - y * this.s) * this.k + this.ox;
  }

  private py(x: number, y: number): number {
    return (x * this.s + y * this.c) * this.k + this.oy;
  }

  /** 在当前画笔里再挪、再缩放、再转 */
  sub(dx: number, dy: number, k = 1, deg = 0): Pen {
    return new Pen(this.g, this.px(dx, dy), this.py(dx, dy), this.k * k, this.deg + deg);
  }

  M(x: number, y: number): this {
    this.g.moveTo(this.px(x, y), -this.py(x, y));
    return this;
  }

  L(x: number, y: number): this {
    this.g.lineTo(this.px(x, y), -this.py(x, y));
    return this;
  }

  C(x1: number, y1: number, x2: number, y2: number, x: number, y: number): this {
    this.g.bezierCurveTo(this.px(x1, y1), -this.py(x1, y1), this.px(x2, y2), -this.py(x2, y2), this.px(x, y), -this.py(x, y));
    return this;
  }

  Q(x1: number, y1: number, x: number, y: number): this {
    this.g.quadraticCurveTo(this.px(x1, y1), -this.py(x1, y1), this.px(x, y), -this.py(x, y));
    return this;
  }

  Z(): this {
    this.g.close();
    return this;
  }

  ellipse(cx: number, cy: number, rx: number, ry: number): this {
    const kx = rx * KAPPA;
    const ky = ry * KAPPA;
    return this.M(cx + rx, cy)
      .C(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry)
      .C(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy)
      .C(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry)
      .C(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy)
      .Z();
  }

  circle(cx: number, cy: number, r: number): this {
    return this.ellipse(cx, cy, r, r);
  }

  /** 圆角矩形（x、y 是左上角） */
  rr(x: number, y: number, w: number, h: number, r: number): this {
    r = Math.min(r, w / 2, h / 2);
    return this.M(x + r, y)
      .L(x + w - r, y)
      .Q(x + w, y, x + w, y + r)
      .L(x + w, y + h - r)
      .Q(x + w, y + h, x + w - r, y + h)
      .L(x + r, y + h)
      .Q(x, y + h, x, y + h - r)
      .L(x, y + r)
      .Q(x, y, x + r, y)
      .Z();
  }

  fill(c: Color): this {
    this.g.fillColor = c;
    this.g.fill();
    return this;
  }

  stroke(c: Color, w: number, round = true): this {
    this.g.strokeColor = c;
    this.g.lineWidth = w * this.k;
    this.g.lineCap = round ? Graphics.LineCap.ROUND : Graphics.LineCap.BUTT;
    this.g.lineJoin = Graphics.LineJoin.ROUND;
    this.g.stroke();
    return this;
  }
}

function pen(parent: Node | null, name: string, w = 0, h = 0): Graphics {
  return box(name, parent, w, h).addComponent(Graphics);
}

// ---------------------------------------------------------------- 花

/** 一片花瓣（根在原点，尖朝上，长 r）。每种花一种瓣形：round 圆瓣、point 尖瓣、thin 细长瓣、heart 瓣尖带缺口 */
function petal(p: Pen, shape: string, r: number, n: number): void {
  if (shape === 'point') {
    const w = r * (n <= 6 ? 0.46 : 0.36);
    p.M(0, 0).C(w, -r * 0.25, w, -r * 0.75, 0, -r).C(-w, -r * 0.75, -w, -r * 0.25, 0, 0).Z();
  } else if (shape === 'thin') {
    p.ellipse(0, -r * 0.62, r * (n >= 12 ? 0.2 : 0.25), r * 0.4);
  } else if (shape === 'heart') {
    const w = r * (n <= 4 ? 0.62 : 0.52);
    p.M(0, 0)
      .C(w * 1.25, -r * 0.18, w * 1.15, -r * 1.12, 0, -r * 0.78)
      .C(-w * 1.15, -r * 1.12, -w * 1.25, -r * 0.18, 0, 0)
      .Z();
  } else {
    p.ellipse(0, -r * 0.56, r * (n <= 5 ? 0.5 : n <= 6 ? 0.4 : 0.33), r * 0.46);
  }
}

/** 在画笔的原点画一朵直径 d 的花：深色衬边 → 花瓣 → 瓣尖一层浅色 → 高光 → 花心 */
function paintFlower(p: Pen, kind: FlowerKind, d: number): void {
  const r = d / 2;
  const n = kind.petals;
  const base = hex(kind.petal);
  const center = hex(kind.center);
  for (let i = 0; i < n; i++) petal(p.sub(0, 0, 1.07, (360 * i) / n), kind.shape, r, n);
  p.fill(darken(base, 0.3));
  for (let i = 0; i < n; i++) petal(p.sub(0, 0, 1, (360 * i) / n), kind.shape, r, n);
  p.fill(base);
  for (let i = 0; i < n; i++) petal(p.sub(0, 0, 1, (360 * i) / n).sub(0, -r * 0.36, 0.6), kind.shape, r, n);
  p.fill(alpha(lighten(base, 0.5), 150));
  if (kind.shape !== 'thin') {
    for (let i = 0; i < n; i++) p.sub(0, 0, 1, (360 * i) / n).sub(-r * 0.1, -r * 0.74, 1, -25).ellipse(0, 0, r * 0.1, r * 0.055);
    p.fill(alpha(WHITE, 140));
  }
  const cr = r * (kind.shape === 'thin' ? 0.4 : kind.shape === 'point' ? 0.3 : 0.24);
  p.circle(0, 0, cr * 1.13).fill(darken(center, 0.32));
  p.circle(0, 0, cr).fill(center);
  p.ellipse(-cr * 0.3, -cr * 0.35, cr * 0.32, cr * 0.2).fill(alpha(WHITE, 165));
}

/** 问号花：一个没开的花苞（「?」由调用方叠字） */
function paintBud(p: Pen, d: number): void {
  const r = d / 2;
  const body = (k: number, w: number): void => {
    p.M(0, -r * k)
      .C(r * w, -r * 0.35 * k, r * w * 0.95, r * 0.75 * k, 0, r * 0.92 * k)
      .C(-r * w * 0.95, r * 0.75 * k, -r * w, -r * 0.35 * k, 0, -r * k)
      .Z();
  };
  body(1, 0.95);
  p.fill(hex('#7E9A8A'));
  body(0.9, 0.84);
  p.fill(hex('#B7CDBD'));
  body(0.9, 0.32);
  p.fill(hex('#CFE0D4'));
  p.M(-r * 0.62, r * 0.5).C(-r * 0.2, r * 0.2, r * 0.2, r * 0.2, r * 0.62, r * 0.5).C(r * 0.4, r, -r * 0.4, r, -r * 0.62, r * 0.5).Z();
  p.fill(hex('#5FA05A'));
}

function kindOf(fc: FlowerCfg, color: number): FlowerKind {
  return fc.kinds[color % fc.kinds.length];
}

/**
 * 一朵花：每种颜色一种花形（瓣形、瓣数、花心都不同），不只靠颜色区分（docs/01 第 3 节）。
 * color < 0 = 问号花（花苞上一个「?」）
 */
export function drawFlower(parent: Node | null, color: number, s: number, fc: FlowerCfg, name = 'flower'): Node {
  const g = pen(parent, name, s, s);
  const p = new Pen(g);
  if (color >= 0) paintFlower(p, kindOf(fc, color), s);
  else {
    paintBud(p, s * 0.92);
    const q = text(g.node, '?', Math.round(s * 0.46), { color: hex('#FFFFFF'), outline: hex('#51685A'), outlineWidth: 4 });
    at(q.node, 0, -s * 0.02);
  }
  return g.node;
}

// ---------------------------------------------------------------- 盆、竹竿、绳

/**
 * 圆肚花盆（中心在节点原点，宽 w，高 0.94 w）：卷边盆沿、圆肚、右侧暗面、左侧高光；彩盆肚子上一块小白牌画着要收的花。
 * color < 0 = 暂存绳的白盆：肚子上一排小点
 */
export function drawPot(parent: Node | null, w: number, color: number, fc: FlowerCfg, name = 'pot'): Node {
  const g = pen(parent, name, w, w * 0.94);
  const p = new Pen(g, 0, w * 0.47, w / 100);
  const park = color < 0;
  const c = park ? hex(fc.park) : hex(kindOf(fc, color).petal);
  const dark = darken(c, park ? 0.18 : 0.3);
  p.M(-38, -74).C(-64, -54, -58, -8, -30, 0).L(30, 0).C(58, -8, 64, -54, 38, -74).Z().fill(c);
  p.M(16, -74).L(38, -74).C(64, -54, 58, -8, 30, 0).L(10, 0).C(40, -12, 44, -50, 16, -74).Z().fill(alpha(dark, 95));
  p.sub(-36, -38, 1, 14).ellipse(0, 0, 6, 17).fill(alpha(WHITE, park ? 200 : 150));
  p.rr(-50, -94, 100, 26, 13).fill(lighten(c, park ? 0 : 0.12));
  p.M(-50, -81).Q(-50, -68, -37, -68).L(37, -68).Q(50, -68, 50, -81).Q(50, -74, 37, -74).L(-37, -74).Q(-50, -74, -50, -81).Z().fill(alpha(dark, 130));
  p.rr(-40, -90, 50, 7, 3.5).fill(alpha(WHITE, 150));
  if (park) {
    for (let i = -2; i <= 2; i++) p.circle(i * 14, -34, 3.6);
    p.fill(hex(fc.parkLine));
  } else {
    p.circle(0, -35, 22).fill(hex('#FFFDF5'));
    p.circle(0, -35, 22).stroke(alpha(dark, 130), 2.5);
    paintFlower(p.sub(0, -35), kindOf(fc, color), 33);
  }
  return g.node;
}

/**
 * 竹竿横梁（中心在节点原点，长 w 粗 h）：竹节在 nodes 处，两头是切口；每根绳挂的地方（xs）缠一圈麻绳
 */
export function drawBeam(parent: Node | null, w: number, h: number, fc: FlowerCfg, xs: number[], nodes: number[], name = 'beam'): Node {
  const g = pen(parent, name, w, h);
  const p = new Pen(g);
  const c = hex(fc.beam);
  p.rr(-w / 2, -h / 2 + 4, w, h, h / 2).fill(alpha(hex('#1B3B5A'), 50));
  p.rr(-w / 2, -h / 2, w, h, h / 2).fill(c);
  p.rr(-w / 2, 0, w, h / 2, h / 4).fill(alpha(darken(c, 0.3), 110));
  p.rr(-w / 2 + 10, -h * 0.34, w - 20, h * 0.18, h * 0.09).fill(alpha(WHITE, 120));
  for (const x of nodes) {
    p.rr(x - 3, -h / 2 - 1, 6, h + 2, 3).fill(darken(c, 0.35));
    p.rr(x + 3, -h * 0.4, 2.5, h * 0.8, 1).fill(alpha(lighten(c, 0.6), 170));
  }
  for (const sx of [-1, 1]) {
    p.ellipse((sx * w) / 2, 0, h * 0.24, h / 2).fill(lighten(c, 0.3));
    p.ellipse((sx * w) / 2, 0, h * 0.12, h * 0.3).fill(darken(c, 0.3));
  }
  const tan = hex(fc.basket);
  for (const x of xs) {
    p.rr(x - 10, -h / 2 - 3, 20, h + 6, 6).fill(tan);
    p.M(x - 10, -h * 0.24).L(x + 10, -h * 0.06);
    p.M(x - 10, h * 0.06).L(x + 10, h * 0.24);
    p.M(x - 10, -h * 0.44).L(x + 10, -h * 0.3);
    p.stroke(alpha(darken(tan, 0.35), 180), 2.5);
    p.rr(x - 7, -h / 2, 4, h, 2).fill(alpha(WHITE, 90));
  }
  return g.node;
}

/** 一根绳（顶在节点原点，往下垂 len）：深色边、盆色的芯、一段段高光，绳尾一个小流苏结。color < 0 = 白绳 */
export function drawRope(parent: Node | null, len: number, color: number, fc: FlowerCfg, name = 'line'): Node {
  const g = pen(parent, name, 12, len);
  const p = new Pen(g);
  const c = color < 0 ? hex(fc.parkLine) : hex(kindOf(fc, color).petal);
  const dark = darken(c, 0.3);
  p.M(0, 0).L(0, len).stroke(dark, 9);
  p.M(0, 0).L(0, len).stroke(c, 6);
  for (let y = 6; y < len - 8; y += 16) p.M(0, y).L(0, y + 7);
  p.stroke(alpha(WHITE, 125), 2, false);
  p.circle(0, len, 8).fill(dark);
  p.circle(0, len, 6).fill(c);
  p.M(-5, len + 5).L(-7, len + 20);
  p.M(0, len + 6).L(0, len + 22);
  p.M(5, len + 5).L(7, len + 20);
  p.stroke(c, 3.5);
  return g.node;
}

/** 玻璃罩（锁住的绳，中心在节点原点）：半透明的罩子、左侧一道高光、底下一个圆钮 */
export function drawCloche(parent: Node | null, w: number, h: number, name = 'cloche'): Node {
  const g = pen(parent, name, w, h);
  const p = new Pen(g);
  const r = Math.min(48, w * 0.46);
  p.rr(-w / 2, -h / 2 + 5, w, h, r).fill(alpha(hex('#1B3B5A'), 36));
  p.rr(-w / 2, -h / 2, w, h, r).fill(alpha(hex('#D4F0FA'), 150));
  p.rr(-w / 2, -h / 2, w, h, r).stroke(alpha(WHITE, 235), 5);
  p.rr(-w / 2 + 12, -h / 2 + 26, 12, Math.max(30, h - 120), 6).fill(alpha(WHITE, 190));
  p.circle(0, h / 2 + 2, 13).fill(hex('#E6F4FA'));
  p.circle(0, h / 2 + 2, 13).stroke(WHITE, 4);
  return g.node;
}

/** 玻璃罩腰上的纸签（中心在节点原点，宽约 s）：画着「收一盆这种花就打开」，左上角一把小锁 */
export function drawTag(parent: Node | null, s: number, color: number, fc: FlowerCfg, name = 'tag'): Node {
  const g = pen(parent, name, s, s * 0.68);
  const p = new Pen(g, 0, 0, s / 100);
  const tan = hex(fc.basket);
  p.M(-44, -30).L(26, -30).L(48, 4).L(26, 38).L(-44, 38).Q(-52, 38, -52, 30).L(-52, -22).Q(-52, -30, -44, -30).Z().fill(alpha(hex('#1B3B5A'), 50));
  p.M(-44, -34).L(26, -34).L(48, 0).L(26, 34).L(-44, 34).Q(-52, 34, -52, 26).L(-52, -26).Q(-52, -34, -44, -34).Z().fill(hex('#FFF8E4'));
  p.M(-44, -34).L(26, -34).L(48, 0).L(26, 34).L(-44, 34).Q(-52, 34, -52, 26).L(-52, -26).Q(-52, -34, -44, -34).Z().stroke(tan, 5);
  p.circle(30, 0, 6).fill(tan);
  paintFlower(p.sub(-14, 0), kindOf(fc, color), 50);
  const q = p.sub(-40, -34);
  q.M(-7, -4).L(-7, -10).C(-7, -19, 7, -19, 7, -10).L(7, -4).stroke(WHITE, 7);
  q.M(-7, -4).L(-7, -10).C(-7, -19, 7, -19, 7, -10).L(7, -4).stroke(hex('#C9820C'), 3.5);
  q.rr(-13, -4, 26, 22, 6).fill(hex('#FFB21E'));
  q.rr(-13, -4, 26, 22, 6).stroke(WHITE, 3);
  return g.node;
}

// ---------------------------------------------------------------- 收成花廊、藤篮、花束

/** 一束花（三朵同色的花，下面两片叶子），底在画笔原点、往上长，按 60 个单位宽画 */
function paintBouquet(p: Pen, kind: FlowerKind, fc: FlowerCfg): void {
  const green = hex(fc.vine);
  p.M(0, -26).C(-18, -34, -30, -46, -30, -56).C(-16, -52, -6, -42, 0, -26).Z().fill(darken(green, 0.08));
  p.M(0, -26).C(18, -34, 30, -46, 30, -56).C(16, -52, 6, -42, 0, -26).Z().fill(lighten(green, 0.12));
  paintFlower(p.sub(-14, -40, 1, -14), kind, 26);
  paintFlower(p.sub(14, -40, 1, 14), kind, 26);
  paintFlower(p.sub(0, -50), kind, 30);
}

function paintBasket(p: Pen, fc: FlowerCfg, filled: FlowerKind | null, ghost = false): void {
  // ghost = 还没收到的空篮：颜色往底板的奶白色靠，淡淡的一个影子
  const pale = hex('#F4FBE8');
  const c = ghost ? mixTo(hex(fc.basket), pale, 0.55) : hex(fc.basket);
  const dark = ghost ? mixTo(darken(hex(fc.basket), 0.32), pale, 0.55) : darken(c, 0.32);
  p.M(-20, -30).C(-20, -60, 20, -60, 20, -30).stroke(dark, 6);
  p.M(-20, -30).C(-20, -60, 20, -60, 20, -30).stroke(lighten(c, 0.25), 2.5);
  if (filled) paintBouquet(p, filled, fc);
  p.M(-25, -30).L(-19, -3).Q(-18, 0, -14, 0).L(14, 0).Q(18, 0, 19, -3).L(25, -30).Z().fill(c);
  p.M(8, -30).L(25, -30).L(19, -3).Q(18, 0, 14, 0).L(5, 0).Z().fill(alpha(dark, 70));
  p.M(-23, -20).L(23, -20);
  p.M(-21, -10).L(21, -10);
  p.stroke(alpha(dark, 180), 2.5, false);
  p.M(-12, -30).L(-9, 0);
  p.M(0, -30).L(0, 0);
  p.M(12, -30).L(9, 0);
  p.stroke(alpha(dark, 110), 2, false);
  p.rr(-28, -35, 56, 9, 4.5).fill(lighten(c, 0.25));
  p.rr(-28, -30, 56, 4, 2).fill(alpha(dark, 150));
}

/**
 * 小藤篮（篮底在节点原点，宽约 s）。filled = 颜色号：篮里插着一束那种花；-1 = 还没收到的空篮（画得很淡）。
 * 传 into 就在已有的节点上重画（篮子收到花时原地换画）
 */
export function drawBasket(parent: Node | null, s: number, fc: FlowerCfg, filled = -1, into: Node | null = null): Node {
  const g = into ? (into.getComponent(Graphics) as Graphics) : pen(parent, 'basket', s, s);
  g.clear();
  paintBasket(new Pen(g, 0, 0, s / 60), fc, filled >= 0 ? kindOf(fc, filled) : null, filled < 0);
  return g.node;
}

/** 一束花（收一盆时盆口冒出来、飞进篮子的那一束）：底在节点原点，往上长，整束约 s 宽 */
export function drawBouquet(parent: Node | null, color: number, s: number, fc: FlowerCfg, name = 'bouquet'): Node {
  const g = pen(parent, name, s, s);
  paintBouquet(new Pen(g, 0, s * 0.42, s / 60), kindOf(fc, color), fc);
  return g.node;
}

/** 收成花廊的底板（中心在节点原点）：绿边的格子花架，下沿一条搁板（篮子摆在上面） */
export function drawLattice(parent: Node | null, w: number, h: number, fc: FlowerCfg, name = 'lattice'): Node {
  const g = pen(parent, name, w, h);
  const p = new Pen(g);
  const green = hex(fc.vine);
  p.rr(-w / 2, -h / 2 + 5, w, h, 26).fill(alpha(hex('#1B3B5A'), 50));
  p.rr(-w / 2, -h / 2, w, h, 26).fill(lighten(green, 0.12));
  const iw = w - 14;
  const ih = h - 14;
  p.rr(-iw / 2, -ih / 2, iw, ih, 20).fill(hex('#F4FBE8'));
  // 斜格子：两个方向的斜线，各自裁在内框里
  const step = 44;
  const m = 10;
  const x0 = -iw / 2 + m;
  const x1 = iw / 2 - m;
  const y0 = -ih / 2 + m;
  const y1 = ih / 2 - m;
  const span = y1 - y0;
  for (let x = x0 - span; x < x1; x += step) {
    const a = Math.max(x, x0);
    const b = Math.min(x + span, x1);
    if (b <= a) continue;
    p.M(a, y0 + (a - x)).L(b, y0 + (b - x));
    p.M(a, y1 - (a - x)).L(b, y1 - (b - x));
  }
  p.stroke(alpha(lighten(green, 0.55), 200), 5, false);
  p.rr(-iw / 2 + 9, ih / 2 - 25, iw - 18, 14, 7).fill(lighten(green, 0.3));
  p.rr(-iw / 2 + 9, ih / 2 - 25, iw - 18, 5, 2.5).fill(lighten(green, 0.55));
  return g.node;
}

/** 收成花廊左头的圆牌（中心在节点原点，半径 r；「3/10」由调用方叠字） */
export function drawBadge(parent: Node | null, r: number, fc: FlowerCfg, name = 'badge'): Node {
  const g = pen(parent, name, r * 2, r * 2);
  const p = new Pen(g);
  const green = hex(fc.vine);
  p.circle(0, 5, r).fill(alpha(hex('#1B3B5A'), 50));
  p.circle(0, 0, r).fill(darken(green, 0.12));
  p.circle(0, 0, r * 0.88).fill(lighten(green, 0.16));
  p.circle(0, 0, r * 0.88).stroke(alpha(lighten(green, 0.6), 200), 4);
  p.M(-r * 0.52, -r * 0.52).C(-r * 0.38, -r * 0.7, -r * 0.1, -r * 0.76, r * 0.1, -r * 0.7).stroke(alpha(WHITE, 140), 6);
  return g.node;
}

// ---------------------------------------------------------------- 落点圈、提示框

/** 落点圈：一圈虚线（8 段弧）加一层很淡的底，直径 d */
export function drawSpot(parent: Node | null, d: number, c: Color, name = 'spot'): Node {
  const g = pen(parent, name, d, d);
  g.fillColor = alpha(WHITE, 120);
  g.circle(0, 0, d / 2);
  g.fill();
  const lw = Math.max(3, d * 0.055);
  const seg = 8;
  g.lineCap = Graphics.LineCap.ROUND;
  for (const [col, width] of [[alpha(darken(c, 0.55), 130), lw + 4], [c, lw]] as const) {
    g.strokeColor = col;
    g.lineWidth = width;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      g.arc(0, 0, d / 2 - lw / 2 - 2, a0, a0 + (Math.PI * 2 * 0.6) / seg, true);
      g.stroke();
    }
  }
  return g.node;
}

/** 提示框：圆角的描边框加一层很淡的底，圈住要拿的那一段花（宽 w 高 h，中心在节点原点） */
export function drawOutline(parent: Node | null, w: number, h: number, c: Color, name = 'outline'): Node {
  const g = pen(parent, name, w, h);
  const p = new Pen(g);
  const r = Math.min(w, h) * 0.46;
  p.rr(-w / 2, -h / 2, w, h, r).fill(alpha(c, 40));
  p.rr(-w / 2, -h / 2, w, h, r).stroke(alpha(darken(c, 0.45), 120), 9);
  p.rr(-w / 2, -h / 2, w, h, r).stroke(c, 5);
  return g.node;
}

// ---------------------------------------------------------------- 背景

/**
 * 局内和结算的背景（中心在节点原点，铺满 w × h）：天蓝到奶油色的渐变、几朵云，底部两层小山坡和一排白篱笆。
 * 颜色淡、对比低，让花跳出来
 */
export function drawBackdrop(parent: Node | null, w: number, h: number, name = 'backdrop'): Node {
  const g = pen(parent, name, w, h);
  const stops = [hex('#BFE6F6'), hex('#E4F5EC'), hex('#FFF3D6')];
  const bands = 48;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    g.fillColor = t < 0.45 ? mixTo(stops[0], stops[1], t / 0.45) : mixTo(stops[1], stops[2], (t - 0.45) / 0.55);
    g.rect(-w / 2, h / 2 - ((i + 1) * h) / bands - 1, w, h / bands + 2);
    g.fill();
  }
  const k = w / 750;
  // 云：贴着顶
  const top = new Pen(g, -w / 2, -h / 2, k);
  for (const [x, y, s] of [[120, 210, 1], [610, 120, 0.8], [520, 330, 0.6]]) {
    const c = top.sub(x, y, s);
    c.ellipse(0, 0, 90, 26).ellipse(-30, -18, 44, 26).ellipse(26, -24, 50, 32).fill(alpha(WHITE, 140));
  }
  // 山坡和篱笆：贴着底（设计稿 1500 高，y = 1500 是屏幕下沿）
  const bot = new Pen(g, -w / 2, h / 2 - 1500 * k, k);
  bot.M(0, 1230).C(140, 1170, 260, 1180, 380, 1220).C(520, 1262, 640, 1190, 750, 1210).L(750, 1500).L(0, 1500).Z().fill(hex('#CDE9BB'));
  bot.M(0, 1290).C(160, 1240, 330, 1262, 470, 1290).C(590, 1312, 680, 1280, 750, 1268).L(750, 1500).L(0, 1500).Z().fill(hex('#B4DDA0'));
  for (let i = 0; i < 13; i++) {
    const x = 12 + i * 61;
    bot.M(x, 1500).L(x, 1296).Q(x, 1280, x + 17, 1272).Q(x + 34, 1280, x + 34, 1296).L(x + 34, 1500).Z();
  }
  bot.rr(0, 1330, 750, 16, 8).rr(0, 1440, 750, 16, 8).fill(alpha(WHITE, 128));
  return g.node;
}

// ---------------------------------------------------------------- 结算页的大花篮

/**
 * 一篮收成（结算页的主角）：一只大藤篮，插满这一关收到的花，篮身系一条缎带。colors 是收盆的颜色（按先后）；
 * 照这个顺序轮着插，最少 3 朵、最多 7 朵。返回 { node, flowers }：flowers 是插着的花（演出时一朵朵冒出来）。
 * 篮底在节点原点，整体约 s 宽、1.05 s 高
 */
export function drawHarvest(parent: Node | null, colors: number[], s: number, fc: FlowerCfg): { node: Node; flowers: Node[] } {
  const n = box('harvest', parent, s, s * 1.05);
  const k = s / 412;
  const c = hex(fc.basket);
  const dark = darken(c, 0.32);
  const green = hex(fc.vine);
  // 后面：提手、叶子
  const back = new Pen(pen(n, 'back'), 0, 0, k);
  for (const [col, width] of [[dark, 30], [lighten(c, 0.25), 16]] as const) {
    back.M(-160, -170).C(-160, -530, 160, -530, 160, -170).stroke(col, width);
  }
  for (const [a, l] of [[-70, 190], [-46, 210], [-22, 200], [22, 200], [46, 210], [70, 190]]) {
    const q = back.sub(0, -160, 1, a);
    q.M(0, 0).C(-44, -l * 0.4, -34, -l * 0.85, 0, -l).C(34, -l * 0.85, 44, -l * 0.4, 0, 0).Z().fill(Math.abs(a) === 46 ? lighten(green, 0.12) : darken(green, 0.05));
    q.M(0, -10).L(0, -l + 20).stroke(darken(green, 0.3), 4);
  }
  // 花：后排在上、前排在下
  const got = colors.filter((x) => x >= 0);
  const count = got.length === 0 ? 0 : Math.max(3, Math.min(7, got.length));
  const spots: [number, number, number, number][] =
    count <= 3
      ? [[-112, -252, 172, -12], [0, -326, 180, 0], [112, -252, 172, 12]]
      : [[-150, -280, 136, -18], [-52, -338, 136, -6], [56, -338, 136, 6], [152, -280, 136, 18], [-104, -208, 146, -10], [0, -236, 146, 0], [104, -208, 146, 10]];
  const order = count <= 3 ? [0, 1, 2] : count === 4 ? [1, 2, 4, 6] : count === 5 ? [0, 1, 2, 3, 5] : count === 6 ? [0, 1, 2, 3, 4, 6] : [0, 1, 2, 3, 4, 5, 6];
  const flowers: Node[] = [];
  order.slice(0, count).forEach((si, i) => {
    const [x, y, d, rot] = spots[si];
    const f = drawFlower(n, got[i % got.length], d * k, fc, `f${i}`);
    at(f, x * k, -y * k);
    f.angle = -rot;
    flowers.push(f);
  });
  // 前面：篮身、编纹、篮沿、缎带蝴蝶结
  const p = new Pen(pen(n, 'front'), 0, 0, k);
  p.M(-190, -170).L(-150, -22).Q(-144, 0, -120, 0).L(120, 0).Q(144, 0, 150, -22).L(190, -170).Z().fill(c);
  p.M(70, -170).L(190, -170).L(150, -22).Q(144, 0, 120, 0).L(40, 0).Q(84, -40, 70, -170).Z().fill(alpha(dark, 80));
  for (const [y, half] of [[-128, 176], [-88, 165], [-48, 153]]) p.M(-half, y).L(half, y);
  p.stroke(alpha(dark, 150), 9);
  for (let x = -140; x <= 140; x += 40) p.M(x, -168).L(x * 0.8, -4);
  p.stroke(alpha(dark, 100), 6, false);
  p.rr(-206, -190, 412, 44, 22).fill(lighten(c, 0.25));
  p.rr(-206, -166, 412, 20, 10).fill(alpha(dark, 140));
  p.rr(-186, -182, 230, 10, 5).fill(alpha(WHITE, 130));
  const bow = p.sub(0, -96);
  const red = hex('#FF6B57');
  const red2 = hex('#E23B34');
  bow.M(0, 0).C(-50, -46, -96, -40, -92, 0).C(-96, 40, -50, 46, 0, 0).Z().fill(red);
  bow.M(0, 0).C(50, -46, 96, -40, 92, 0).C(96, 40, 50, 46, 0, 0).Z().fill(red2);
  bow.M(-10, 8).L(-40, 84).L(-16, 70).L(-2, 96).Z().fill(red2);
  bow.M(10, 8).L(40, 84).L(16, 70).L(2, 96).Z().fill(red);
  bow.circle(0, 0, 20).fill(lighten(red, 0.2));
  bow.ellipse(-6, -7, 7, 4).fill(alpha(WHITE, 150));
  return { node: n, flowers };
}
