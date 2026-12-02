// 按效果图复原页面（界面第 4 版，docs/ux/home.md）：Codex 交定稿效果图的切图 + 坐标表（750×1334 设计稿、原点左上、图的中心），
// 坐标表转进 config（如 game_ui.json 的 home），这里按表把图和字摆到屏幕上。
// 竖向分三段：效果图 y < TOP_BAND 的贴屏幕顶（安全区下面），y > BOTTOM_BAND 的贴屏幕底，中间的按高度比例摊开——
// 1334 高的屏和效果图一模一样，更长的屏多出来的高均匀分到中间；横向贴左右两边的东西在宽屏上跟着屏幕边走。
import { Color, Label, Node } from 'cc';
import type { SheetSprite, SheetText } from '../core/config';
import { at, box, hex, img, plate, text } from './kit';
import { Screen } from './screen';

const DESIGN_W = 750;
const DESIGN_H = 1334;
/** 效果图里这条线以上的贴屏幕顶、以下（BOTTOM_BAND）的贴屏幕底 */
const TOP_BAND = 300;
const BOTTOM_BAND = 1100;
/** 横向：离中线超过这么多的算贴边的东西，宽屏上跟着屏幕边走 */
const SIDE = 150;
/** 引擎的描边看着比效果图（按字形外扩）细，按这个倍数补（2026-12-03 和第 6 稿逐段比过） */
const OUTLINE_K = 1.5;
/** 能横向拉伸的图（中段拉、两端不动；九宫格边距在 tools/art/slices_skin.json） */
const STRETCH = /h_(topbar_pill|entry_label)(_sh)?$/;

export interface SheetLayout {
  sprites: Record<string, SheetSprite>;
  texts: Record<string, SheetText>;
}

export class Sheet {
  constructor(readonly L: SheetLayout) {}

  /** 效果图的 y → 屏幕 y（原点屏幕中心、向上为正） */
  y(ey: number): number {
    const top = Screen.cap ? Screen.headY + 82 : Screen.top;
    if (ey <= TOP_BAND) return top - ey;
    const bottom = Screen.bottom;
    if (ey >= BOTTOM_BAND) return bottom + (DESIGN_H - ey);
    // 中间：在顶段下沿和底段上沿之间按比例摊开
    const a = top - TOP_BAND;
    const b = bottom + (DESIGN_H - BOTTOM_BAND);
    return a + ((ey - TOP_BAND) / (BOTTOM_BAND - TOP_BAND)) * (b - a);
  }

  /** 效果图的 x → 屏幕 x */
  x(ex: number): number {
    const d = ex - DESIGN_W / 2;
    if (Math.abs(d) <= SIDE) return d;
    return d + Math.sign(d) * (Screen.W - DESIGN_W) / 2;
  }

  /** 一组东西的容器，放在效果图坐标 (ex, ey) 对应的屏幕位置；组里的图和字用 put / label 相对它摆 */
  group(parent: Node, name: string, ex: number, ey: number, w = 0, h = 0): Node {
    const n = box(name, parent, w, h);
    at(n, this.x(ex), this.y(ey));
    (n as SheetNode).__sheet = { ex, ey };
    return n;
  }

  /** 组里再分一个小组（比如一个入口里的红点），放在效果图坐标 (ex, ey)，相对父组摆 */
  sub(parent: Node, name: string, ex: number, ey: number, w = 0, h = 0): Node {
    const g = origin(parent);
    const n = box(name, parent, w, h);
    at(n, ex - g.ex, -(ey - g.ey));
    (n as SheetNode).__sheet = { ex, ey };
    return n;
  }

  /** 节点在效果图里的坐标（group() / sub() 建的，或它们的子节点） */
  originOf(n: Node): { ex: number; ey: number } {
    return origin(n);
  }

  sprite(id: string): SheetSprite {
    const s = this.L.sprites[id];
    if (!s) throw new Error(`效果图坐标表里没有 ${id}`);
    return s;
  }

  /** 摆一张图，相对 parent（group() / sub() 建的容器）；o.w 给了就横向拉到这么宽（只有能拉伸的图）；o.rel 见下 */
  put(parent: Node, id: string, o: { w?: number; name?: string; rel?: string } = {}): Node {
    const s = this.sprite(id);
    const w = o.w ?? s.w;
    const n = STRETCH.test(s.k) || s.s ? plate(parent, s.k, w, s.h, o.name ?? id) : img(parent, s.k, w, s.h, o.name ?? id);
    // rel：按另一张图的位置算相对坐标（同一套东西摆到别处时用，比如没有画红点的入口借每日挑战的红点）
    const r = o.rel ? this.sprite(o.rel) : null;
    const g = r ? { ex: r.x, ey: r.y } : origin(parent);
    at(n, s.x - g.ex, -(s.y - g.ey));
    return n;
  }

  /** 写一段字：字号、颜色、描边、投影照效果图 */
  label(parent: Node, id: string, s: string, o: { color?: Color } = {}): Label {
    const t = this.L.texts[id];
    if (!t) throw new Error(`效果图坐标表里没有文字 ${id}`);
    const l = sheetText(parent, t, s, o.color);
    const g = origin(parent);
    at(l.node, t.x - g.ex, -(t.y - g.ey));
    return l;
  }
}

/** 按效果图的字样写一段字（字号、颜色、描边、投影），不摆位置 */
export function sheetText(parent: Node, t: SheetText, s: string, color?: Color): Label {
  const l = text(parent, s, t.size, { color: color ?? hex(t.color), outline: hex(t.outline), outlineWidth: Math.max(1, Math.round(t.ow * OUTLINE_K)), shadow: false });
  if (t.sy > 0) {
    l.enableShadow = true;
    l.shadowColor = hex(t.sc);
    l.shadowOffset.set(0, -Math.max(1, Math.round(t.sy)));
    l.shadowBlur = 0;
  }
  return l;
}

/** 按效果图摆一组图（坐标相对 parent 的原点、y 向下，比如关卡牌上的小件） */
export function putParts(parent: Node, parts: SheetSprite[]): Node[] {
  return parts.map((p) => at(img(parent, p.k, p.w, p.h, p.k), p.x, -p.y));
}

type SheetNode = Node & { __sheet?: { ex: number; ey: number } };

/** 节点在效果图里的坐标：group() 建的直接有；别的往上找 */
function origin(n: Node): { ex: number; ey: number } {
  let p: Node | null = n;
  while (p) {
    const g = (p as SheetNode).__sheet;
    if (g) return g;
    p = p.parent;
  }
  return { ex: DESIGN_W / 2, ey: DESIGN_H / 2 };
}
