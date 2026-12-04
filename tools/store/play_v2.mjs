// Google Play 第二版商店图：竖图（画面 + 各语言标题）、置顶大图。只排版和缩放，画面不动。
// 用法: node tools/store/play_v2.mjs [语言…]   不给语言就出全部 12 种
// 画面原图 art/raw/brand-1204/play/out/（不进仓库），标题表 store/play-v2/headlines.json，输出 store/play-v2/<语言>/1.jpg…5.jpg、store/play-v2/feature.png
// 字体要先装进系统（fc-list 能看到）：LilitaOne、Rounded Mplus 1c Bold、LXGW 975 Yuan SC、Resource Han Rounded KR、Jua（art/raw/fonts、art/raw/store-v4/src）
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(new URL('../../client/package.json', import.meta.url));
const sharp = require('sharp');

const ROOT = new URL('../../', import.meta.url).pathname;
const SRC = path.join(ROOT, 'art/approved/store/play-v2');
const OUT = path.join(ROOT, 'store/play-v2');
const H = JSON.parse(fs.readFileSync(path.join(OUT, 'headlines.json'), 'utf8'));
const W = 1080, HT = 1920;
const BOX = { w: 960, h: 340, cy: 225 }; // 标题区：顶部留空的那块
// 每种字体自带的字重（请求比文件更粗会被人工加粗，字母挤成一团）
const WEIGHT = { 'Lilita One': 400, 'Rounded Mplus 1c': 700, 'LXGW 975 Yuan SC': 400, 'Resource Han Rounded KR': 700, Jua: 400 };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function lineSvg(line, hl) {
  // [高亮] → tspan
  return line.split(/(\[[^\]]+\])/).filter(Boolean).map((part) => (part.startsWith('[') ? `<tspan fill="${hl}">${esc(part.slice(1, -1))}</tspan>` : esc(part))).join('');
}

async function headline(box, text, font, style) {
  const size = 140, lh = size * 1.12, lines = text.split('|');
  const cw = 2600, ch = Math.ceil(lh * lines.length + size);
  const y0 = size * 1.05;
  const tx = (cls, extra = '') => lines.map((l, i) => `<text x="${cw / 2}" y="${y0 + i * lh}" text-anchor="middle" class="${cls}" ${extra}>${lineSvg(l, style.hl)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}">
  <defs><filter id="sh" x="-10%" y="-10%" width="120%" height="140%"><feGaussianBlur stdDeviation="6"/></filter></defs>
  <style>text{font-family:'${font}';font-size:${size}px;font-weight:${WEIGHT[font] ?? 400};}
  .sh{fill:${style.outline};stroke:${style.outline};stroke-width:24px;stroke-linejoin:round;opacity:.55;}
  .ol{fill:#fff;stroke:${style.outline};stroke-width:24px;stroke-linejoin:round;paint-order:stroke;}
  .ol tspan{stroke:${style.outline};}</style>
  <g filter="url(#sh)" transform="translate(0,12)">${tx('sh').replace(/<tspan fill="[^"]+">/g, '<tspan>')}</g>
  <g>${tx('ol')}</g></svg>`;
  const t = await sharp(Buffer.from(svg)).png().trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  const k = Math.min(box.w / t.info.width, box.h / t.info.height, 1);
  const w = Math.round(t.info.width * k), h = Math.round(t.info.height * k);
  return { buf: await sharp(t.data).resize(w, h, { kernel: 'lanczos3' }).toBuffer(), w, h };
}

const langs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(H.text);
for (const lang of langs) {
  fs.mkdirSync(path.join(OUT, lang), { recursive: true });
  for (const [i, k] of H.order.entries()) {
    const src = path.join(SRC, `shot_${k}.png`);
    if (!fs.existsSync(src)) { console.log(`跳过 ${lang} ${k}：没有画面`); continue; }
    const base = await sharp(src).resize(W, HT, { fit: 'cover', position: 'top', kernel: 'lanczos3' }).toBuffer();
    const box = { ...BOX, ...(H.box?.[k] ?? {}) }; // 个别画面篮子靠上，标题区收小
    const t = await headline(box, H.text[lang][k], H.fonts[lang], H.style[k]);
    await sharp(base).composite([{ input: t.buf, left: Math.round((W - t.w) / 2), top: Math.round(box.cy - t.h / 2) }])
      .flatten({ background: '#ffffff' }).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT, lang, `${i + 1}.jpg`));
  }
  console.log('done', lang);
}
// 置顶大图 1024×500（24 位 PNG，无透明），各语言共用
const f = path.join(SRC, 'feature.png');
if (fs.existsSync(f)) {
  await sharp(f).resize(1024, 500, { fit: 'cover', position: 'centre', kernel: 'lanczos3' }).removeAlpha().png().toFile(path.join(OUT, 'feature.png'));
  console.log('done feature');
}
