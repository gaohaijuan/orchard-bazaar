// 花串串的程序画（出图前的占位，docs/03）：花、盆、花架、叶子、收花篮、花束、落点圈。
// 花用白圆片染色拼（同一张图，能合批）；盆、花架、篮子用 Graphics 画形状。局内（board.ts、gameView.ts）和结算页（result.ts）共用。
import { Color, Graphics, Node, Sprite } from 'cc';
import type { GameUiConfig } from '../core/config';
import { at, box, hex, img, text } from '../ui/kit';

type FlowerCfg = GameUiConfig['flowers'];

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

function dot(parent: Node, s: number, c: Color, name: string): Node {
  const n = img(parent, 'kit/circle_white', s, s, name);
  (n.getComponent(Sprite) as Sprite).color = c;
  return n;
}

function pen(parent: Node | null, name: string, w = 0, h = 0): Graphics {
  return box(name, parent, w, h).addComponent(Graphics);
}

/**
 * 一朵花：每种颜色一种花形（花瓣数、花瓣长短、花心颜色不同），不只靠颜色区分（docs/01 第 3 节）。
 * color < 0 = 问号花（灰色、中间一个「?」）
 */
export function drawFlower(parent: Node | null, color: number, s: number, fc: FlowerCfg, name = 'flower'): Node {
  const n = box(name, parent, s, s);
  const kind = color >= 0 ? fc.kinds[color % fc.kinds.length] : fc.hidden;
  const petal = hex(kind.petal);
  const edge = darken(petal, 0.2);
  const count = kind.petals;
  const ps = s * kind.size;
  const r = s * kind.reach;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.PI / 2;
      const p = dot(n, pass === 0 ? ps * 1.1 : ps, pass === 0 ? edge : petal, `p${pass}_${i}`);
      at(p, Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  // 花瓣上的高光：每瓣靠外一小片浅色，花才不像贴纸
  if (color >= 0) {
    const hi = lighten(petal, 0.38);
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.PI / 2;
      const p = dot(n, ps * 0.42, hi, `h${i}`);
      at(p, Math.cos(a) * r * 1.18 - ps * 0.06, Math.sin(a) * r * 1.18 + ps * 0.08);
    }
  }
  dot(n, s * kind.core * 1.14, darken(hex(kind.center), 0.28), 'coreEdge');
  dot(n, s * kind.core, hex(kind.center), 'core');
  at(dot(n, s * kind.core * 0.36, lighten(hex(kind.center), 0.45), 'coreHi'), -s * kind.core * 0.16, s * kind.core * 0.18);
  if (color < 0) {
    const q = text(n, '?', Math.round(s * 0.42), { color: hex('#FFFFFF'), outline: hex('#6B7280'), outlineWidth: 3 });
    at(q.node, 0, 2);
  }
  return n;
}

/** 一片叶子：从 (x, y) 朝 deg 方向长 len */
function leaf(g: Graphics, x: number, y: number, len: number, deg: number, c: Color): void {
  const a = (deg * Math.PI) / 180;
  const tx = x + Math.cos(a) * len;
  const ty = y + Math.sin(a) * len;
  const nx = -Math.sin(a) * len * 0.34;
  const ny = Math.cos(a) * len * 0.34;
  const mx = (x + tx) / 2;
  const my = (y + ty) / 2;
  g.fillColor = c;
  g.moveTo(x, y);
  g.quadraticCurveTo(mx + nx, my + ny, tx, ty);
  g.quadraticCurveTo(mx - nx, my - ny, x, y);
  g.close();
  g.fill();
  g.strokeColor = darken(c, 0.22);
  g.lineWidth = Math.max(1.5, len * 0.05);
  g.moveTo(x, y);
  g.lineTo(x + Math.cos(a) * len * 0.82, y + Math.sin(a) * len * 0.82);
  g.stroke();
}

/** 上宽下窄、底角圆的盆身 */
function tub(g: Graphics, topW: number, botW: number, top: number, bot: number, r: number): void {
  g.moveTo(-topW / 2, top);
  g.lineTo(topW / 2, top);
  g.lineTo(botW / 2, bot + r);
  g.quadraticCurveTo(botW / 2, bot, botW / 2 - r, bot);
  g.lineTo(-botW / 2 + r, bot);
  g.quadraticCurveTo(-botW / 2, bot, -botW / 2, bot + r);
  g.close();
}

/**
 * 花盆（中心在节点原点，宽 w 高 h）：盆沿、盆身、右侧暗面、左侧高光。
 * park = 暂存绳的白盆：盆身多一圈虚线，表示「什么都能放、不收」
 */
export function drawPot(parent: Node | null, w: number, h: number, c: Color, park: boolean, name = 'pot'): Node {
  const g = pen(parent, name, w, h);
  const top = h / 2;
  const bot = -h / 2;
  const rimH = h * 0.3;
  const bodyTop = top - rimH * 0.7;
  const topW = w * 0.84;
  const botW = w * 0.58;
  // 盆身
  g.fillColor = c;
  tub(g, topW, botW, bodyTop, bot, h * 0.14);
  g.fill();
  // 右侧暗面
  g.fillColor = alpha(darken(c, 0.35), 70);
  g.moveTo(topW * 0.22, bodyTop);
  g.lineTo(topW / 2, bodyTop);
  g.lineTo(botW / 2, bot + h * 0.14);
  g.quadraticCurveTo(botW / 2, bot, botW / 2 - h * 0.14, bot);
  g.lineTo(botW * 0.2, bot);
  g.close();
  g.fill();
  // 盆沿下面的影子
  g.fillColor = alpha(darken(c, 0.45), 90);
  g.rect(-topW / 2, bodyTop - h * 0.1, topW, h * 0.1);
  g.fill();
  // 盆沿
  g.fillColor = lighten(c, park ? 0 : 0.1);
  g.roundRect(-w / 2, top - rimH, w, rimH, rimH * 0.45);
  g.fill();
  g.fillColor = alpha(Color.WHITE, park ? 150 : 90);
  g.roundRect(-w / 2 + w * 0.08, top - rimH * 0.42, w * 0.5, rimH * 0.2, rimH * 0.1);
  g.fill();
  // 左侧高光
  g.fillColor = alpha(Color.WHITE, park ? 120 : 70);
  g.roundRect(-topW * 0.36, bot + h * 0.2, w * 0.07, h * 0.3, w * 0.035);
  g.fill();
  if (park) {
    g.fillColor = darken(c, 0.2);
    const y = bot + h * 0.32;
    for (let i = -2; i <= 2; i++) {
      g.roundRect(i * w * 0.12 - w * 0.035, y, w * 0.07, h * 0.06, h * 0.03);
    }
    g.fill();
  }
  return g.node;
}

/**
 * 花架的横梁（中心在节点原点）：一根藤条，下沿在每个 xs 处挂一对叶子，两头各一个结。
 * xs 是叶子挂在哪（绳和绳之间）
 */
export function drawTrellis(parent: Node | null, w: number, h: number, c: Color, xs: number[], name = 'beam'): Node {
  const g = pen(parent, name, w, h);
  const leafC = lighten(c, 0.12);
  const leafD = darken(c, 0.1);
  xs.forEach((x, i) => {
    const s = h * (1.15 + (i % 3) * 0.18);
    leaf(g, x - 2, -h * 0.3, s, 232 - (i % 2) * 14, i % 2 ? leafC : leafD);
    leaf(g, x + 2, -h * 0.3, s * 0.86, 304 + (i % 2) * 12, i % 2 ? leafD : leafC);
  });
  g.fillColor = darken(c, 0.3);
  g.roundRect(-w / 2, -h / 2 - 3, w, h, h / 2);
  g.fill();
  g.fillColor = c;
  g.roundRect(-w / 2, -h / 2, w, h, h / 2);
  g.fill();
  g.fillColor = alpha(Color.WHITE, 85);
  g.roundRect(-w / 2 + h * 0.6, h * 0.12, w - h * 1.2, h * 0.2, h * 0.1);
  g.fill();
  // 两头的结
  for (const sx of [-1, 1]) {
    g.fillColor = darken(c, 0.3);
    g.circle((sx * w) / 2, -3, h * 0.72);
    g.fill();
    g.fillColor = lighten(c, 0.06);
    g.circle((sx * w) / 2, 0, h * 0.72);
    g.fill();
    g.fillColor = alpha(Color.WHITE, 90);
    g.circle((sx * w) / 2 - h * 0.2, h * 0.24, h * 0.2);
    g.fill();
  }
  return g.node;
}

function basketHandle(g: Graphics, s: number, c: Color): void {
  const top = s * 0.1;
  g.strokeColor = darken(c, 0.3);
  g.lineWidth = s * 0.1;
  g.arc(0, top, s * 0.34, 0, Math.PI, true);
  g.stroke();
  g.strokeColor = lighten(c, 0.1);
  g.lineWidth = s * 0.05;
  g.arc(0, top, s * 0.34, 0, Math.PI, true);
  g.stroke();
}

function basketBody(g: Graphics, s: number, c: Color): void {
  const top = s * 0.1;
  const bot = -s * 0.42;
  const dark = darken(c, 0.3);
  g.fillColor = c;
  tub(g, s * 0.84, s * 0.62, top, bot, s * 0.12);
  g.fill();
  // 右侧暗面
  g.fillColor = alpha(dark, 60);
  g.moveTo(s * 0.2, top);
  g.lineTo(s * 0.42, top);
  g.lineTo(s * 0.31, bot + s * 0.12);
  g.quadraticCurveTo(s * 0.31, bot, s * 0.19, bot);
  g.lineTo(s * 0.12, bot);
  g.close();
  g.fill();
  // 两道编纹
  g.strokeColor = alpha(dark, 150);
  g.lineWidth = Math.max(1.5, s * 0.04);
  for (const k of [0.36, 0.68]) {
    const y = top + (bot - top) * k;
    const half = (s * 0.84 + (s * 0.62 - s * 0.84) * k) / 2 - s * 0.03;
    g.moveTo(-half, y);
    g.lineTo(half, y);
  }
  g.stroke();
  // 篮沿
  g.fillColor = lighten(c, 0.16);
  g.roundRect(-s * 0.46, top - s * 0.07, s * 0.92, s * 0.15, s * 0.07);
  g.fill();
  g.fillColor = alpha(Color.WHITE, 80);
  g.roundRect(-s * 0.38, top + s * 0.01, s * 0.4, s * 0.035, s * 0.017);
  g.fill();
}

/** 收花篮（中心在节点原点，边长 s）：提手、篮身、两道编纹 */
export function drawBasket(parent: Node | null, s: number, c: Color, name = 'basket'): Node {
  const g = pen(parent, name, s, s);
  basketHandle(g, s, c);
  basketBody(g, s, c);
  return g.node;
}

/** 一束花（收一盆冒出来、飞进篮子的那一束）：两片叶子托着三朵同色的花。底在节点原点，往上长，整束约 s 宽 */
export function drawBouquet(parent: Node | null, color: number, s: number, fc: FlowerCfg, name = 'bouquet'): Node {
  const n = box(name, parent, s, s);
  const g = pen(n, 'leaves');
  const green = hex(fc.vine);
  leaf(g, 0, 0, s * 0.62, 150, darken(green, 0.06));
  leaf(g, 0, 0, s * 0.62, 30, lighten(green, 0.1));
  g.strokeColor = darken(green, 0.15);
  g.lineWidth = Math.max(2, s * 0.06);
  g.moveTo(0, 0);
  g.lineTo(0, s * 0.3);
  g.stroke();
  const fs = s * 0.56;
  const l = drawFlower(n, color, fs * 0.86, fc, 'l');
  at(l, -s * 0.27, s * 0.36);
  l.angle = 14;
  const r = drawFlower(n, color, fs * 0.86, fc, 'r');
  at(r, s * 0.27, s * 0.36);
  r.angle = -14;
  at(drawFlower(n, color, fs, fc, 'm'), 0, s * 0.56);
  return n;
}

/** 落点圈：一圈虚线（8 段弧）加一层很淡的底，直径 d */
export function drawSpot(parent: Node | null, d: number, c: Color, name = 'spot'): Node {
  const g = pen(parent, name, d, d);
  g.fillColor = alpha(c, 46);
  g.circle(0, 0, d / 2);
  g.fill();
  const lw = Math.max(3, d * 0.06);
  const seg = 8;
  for (const [col, width] of [[alpha(darken(c, 0.5), 110), lw + 4], [c, lw]] as const) {
    g.strokeColor = col;
    g.lineWidth = width;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      g.arc(0, 0, d / 2 - lw / 2 - 2, a0, a0 + (Math.PI * 2 * 0.62) / seg, true);
      g.stroke();
    }
  }
  return g.node;
}

/** 提示框：圆角的描边框加一层很淡的底，圈住要拿的那一段花（宽 w 高 h，中心在节点原点） */
export function drawOutline(parent: Node | null, w: number, h: number, c: Color, name = 'outline'): Node {
  const g = pen(parent, name, w, h);
  const r = Math.min(w, h) * 0.46;
  g.fillColor = alpha(c, 40);
  g.roundRect(-w / 2, -h / 2, w, h, r);
  g.fill();
  g.strokeColor = alpha(darken(c, 0.45), 120);
  g.lineWidth = 9;
  g.roundRect(-w / 2, -h / 2, w, h, r);
  g.stroke();
  g.strokeColor = c;
  g.lineWidth = 5;
  g.roundRect(-w / 2, -h / 2, w, h, r);
  g.stroke();
  return g.node;
}

/**
 * 一篮收成（结算页）：篮子里插着这一关收到的花。colors 是收盆的颜色（按先后）；照这个顺序轮着插，最少 3 朵、最多 max 朵。
 * 返回 { node, flowers }：flowers 是插着的花（演出时一朵朵冒出来）。篮底在节点原点，整体约 s 宽、1.35 s 高
 */
export function drawHarvest(parent: Node | null, colors: number[], s: number, fc: FlowerCfg, basket: Color, max = 7): { node: Node; flowers: Node[] } {
  const n = box('harvest', parent, s, s * 1.35);
  const got = colors.filter((c) => c >= 0);
  const count = got.length === 0 ? 0 : Math.max(3, Math.min(max, got.length));
  // 从后往前：提手、叶子、后排花、前排花、篮身
  const back = pen(n, 'back');
  at(back.node, 0, s * 0.42);
  basketHandle(back, s, basket);
  const green = hex(fc.vine);
  const rim = s * 0.52;
  for (let i = 0; i < 5; i++) leaf(back, (i - 2) * s * 0.13, rim - s * 0.42, s * 0.62, 156 - i * 33, i % 2 ? lighten(green, 0.1) : darken(green, 0.05));
  const fs = s * (count <= 3 ? 0.5 : count <= 5 ? 0.44 : 0.38);
  const nBack = Math.ceil(count / 2);
  const nFront = count - nBack;
  const spots: [number, number][] = [];
  for (let i = 0; i < nBack; i++) {
    const k = i - (nBack - 1) / 2;
    spots.push([k * fs * 0.84, rim + fs * 0.78 - Math.abs(k) * fs * 0.2]);
  }
  for (let i = 0; i < nFront; i++) spots.push([(i - (nFront - 1) / 2) * fs * 0.88, rim + fs * 0.3]);
  const flowers: Node[] = [];
  for (let i = 0; i < count; i++) {
    const f = drawFlower(n, got[i % got.length], fs, fc, `f${i}`);
    at(f, spots[i][0], spots[i][1]);
    f.angle = (spots[i][0] / s) * -36;
    flowers.push(f);
  }
  const front = pen(n, 'front');
  at(front.node, 0, s * 0.42);
  basketBody(front, s, basket);
  return { node: n, flowers };
}
