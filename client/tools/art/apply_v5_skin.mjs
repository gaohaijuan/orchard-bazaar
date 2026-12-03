// 界面第 5 版部件总表（art/raw/ui-v5-parts/件/，docs/11）→ 游戏全局皮肤 ui/skin：按钮、方键、弹窗、卡片、标题木牌、开关、进度条。
// 换的是 kit 用的那几张图，所有页面一起换；九宫格边距写进 tools/art/slices_skin.json。
// 用法（client/ 下）：node tools/art/apply_v5_skin.mjs；之后 ./run.sh art-compress、./run.sh meta
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const CLIENT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = join(CLIENT, '../art/raw/ui-v5-parts/件');
const DST = join(CLIENT, 'assets/resources/ui/skin');
const SLICES = join(CLIENT, 'tools/art/slices_skin.json');
const M = Object.fromEntries(JSON.parse(readFileSync(join(SRC, '../manifest.json'), 'utf8')).parts.map((p) => [p.name, p]));
const slices = JSON.parse(readFileSync(SLICES, 'utf8'));

/** plate 类（整张按高缩放、中段横拉）：缩成 2/3（3 倍 → 2 倍图），左右边距跟着缩 */
async function plate(src, dst) {
  const p = M[src];
  const [w, h] = p.pixel_size;
  const k = 2 / 3;
  await sharp(join(SRC, src + '.png')).resize(Math.round(w * k), Math.round(h * k), { kernel: 'lanczos3' }).png().toFile(join(DST, dst + '.png'));
  const [l, , r] = p.cap_insets_ltrb_px;
  slices[dst] = [0, 0, Math.round(l * k), Math.round(r * k)];
}
/** slice 类（kit RES = 3，3 倍图原样用）：只留四角 + 中间 24 像素，图小、拉起来一样 */
async function nine(src, dst) {
  const p = M[src];
  const [w, h] = p.pixel_size;
  const c = p.cap_insets_ltrb_px[0];
  const img = sharp(join(SRC, src + '.png'));
  const mid = 24;
  const part = (left, top, ww, hh) => img.clone().extract({ left, top, width: ww, height: hh }).toBuffer();
  const xs = [[0, c], [Math.round(w / 2 - mid / 2), mid], [w - c, c]];
  const ys = [[0, c], [Math.round(h / 2 - mid / 2), mid], [h - c, c]];
  const comps = [];
  let oy = 0;
  for (const [y, hh] of ys) {
    let ox = 0;
    for (const [x, ww] of xs) {
      comps.push({ input: await part(x, y, ww, hh), left: ox, top: oy });
      ox += ww;
    }
    oy += hh;
  }
  const S = c * 2 + mid;
  await sharp({ create: { width: S, height: S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comps).png().toFile(join(DST, dst + '.png'));
  slices[dst] = [c, c, c, c];
}
/** 原样拷（img 按代码给的大小画） */
async function copy(src, dst, size) {
  let img = sharp(join(SRC, src + '.png'));
  if (size) img = img.resize(size[0], size[1], { kernel: 'lanczos3' });
  await img.png().toFile(join(DST, dst + '.png'));
}

// A 果冻键（kit 的五色按钮；blue 换成次青绿）
for (const [c, s] of [['green', 'green'], ['blue', 'teal'], ['amber', 'amber'], ['red', 'red'], ['gray', 'gray']]) await plate(`btn_wide_${s}`, `j_btn_${c}`);
// 方键
for (const [c, s] of [['blue', 'teal'], ['green', 'green'], ['red', 'red']]) await copy(`btn_square_${s}`, `f_key_${c}`, [330, 330]);
// B 弹窗标题、页名木牌
await plate('sign_popup', 'f_plate_blue');
// C 奶油纸：弹窗、卡片、行
await nine('panel_popup_l', 'f_popup');
for (const d of ['f_card', 'f_card_s', 'f_block', 'f_block_s']) await nine('card', d);
await nine('row_list', 'f_inset');
// 开关
await copy('toggle_on', 'f_toggle_on');
await copy('toggle_off', 'f_toggle_off');
// 进度条：槽；满条垫到和槽一样大（kit 把满条画成和槽同尺寸，垫边后看着嵌在槽里）
for (const d of ['f_bar_track', 'f_bar_track_light']) await plate('bar_empty', d);
{
  const e = M.bar_empty.pixel_size;
  const f = M.bar_fill.pixel_size;
  const k = 2 / 3;
  const W = Math.round(e[0] * k);
  const H = Math.round(e[1] * k);
  const fill = await sharp(join(SRC, 'bar_fill.png')).resize(Math.round(f[0] * k), Math.round(f[1] * k)).toBuffer();
  for (const d of ['f_bar_green', 'f_bar_yellow', 'f_bar_blue', 'f_bar_purple']) {
    await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: fill, left: Math.round((W - f[0] * k) / 2), top: Math.round((H - f[1] * k) / 2) }])
      .png()
      .toFile(join(DST, d + '.png'));
    slices[d] = slices.f_bar_track;
  }
}
writeFileSync(SLICES, JSON.stringify(slices, null, 1) + '\n');
console.log('✓ 第 5 版部件换进 ui/skin');
