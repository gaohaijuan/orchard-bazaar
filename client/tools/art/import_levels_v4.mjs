// 选关第 3 稿切图包（art/raw/ui-v4-levels/切图-第3稿/，Codex 交的 layout.json + 部件 + 长图）→ 游戏：
//   - 部件按 2 倍图写进 assets/resources/ui/levels/l_<名>.png（投影 _sh）；页头 7 张原件是 3 倍图，缩成 2 倍
//   - 长图 4 片缩成 1.5 倍（1125 宽）jpg，省显存（和 0.8.3 一样）
//   - 能横向拉伸的（章名木牌、困难 / 超难小牌）边距写进 tools/art/slices_skin.json
//   - 坐标写进 game_ui.json 的 levels（页头底部 sprites / texts、关卡牌 node、长图 chapters）
// 用法：node tools/art/import_levels_v4.mjs（在 client/ 下）；之后 ./run.sh meta、./run.sh art-compress
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const CLIENT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = join(CLIENT, '../art/raw/ui-v4-levels/切图-第3稿');
const DST = join(CLIENT, 'assets/resources/ui/levels');
const UI = join(CLIENT, 'assets/resources/config/game_ui.json');
const SLICES = join(CLIENT, 'tools/art/slices_skin.json');
const L = JSON.parse(readFileSync(join(SRC, 'layout.json'), 'utf8'));

const r1 = (v) => Math.round(v * 10) / 10;
/** 源文件名 → 游戏里的贴图键（levels/l_xxx，投影 _sh） */
const key = (asset) => 'levels/l_' + asset.replace(/\.png$/, '').replace(/_shadow$/, '_sh');

// 1. 清掉 0.8.3 那套（第 2 稿切图，整个作废）
for (const f of readdirSync(DST)) if (f.startsWith('l_') || f.startsWith('ch1_bg_')) rmSync(join(DST, f));

// 2. 部件：2 倍图（页头原件 3 倍 → 缩 2/3）；金币条用主页的，不拷
const HOME = /^(topbar_|icon_coin)/;
for (const f of readdirSync(SRC)) {
  if (!f.endsWith('.png') || HOME.test(f) || f === '预览.png') continue;
  let img = sharp(join(SRC, f));
  const m = await img.metadata();
  const k = f.startsWith('title_') ? 2 / 3 : 1;
  // 空星槽原图是深石板色，压在金苹果上像个窟窿：染成暖深棕，看着是金面上刻出来的槽（12-03 接入时审）
  if (f === 'star_empty.png') img = img.tint({ r: 150, g: 96, b: 48 }).modulate({ brightness: 1.25 });
  const out = join(DST, key(f).slice('levels/'.length) + '.png');
  await img.resize(Math.round(m.width * k), Math.round(m.height * k), { kernel: 'lanczos3' }).png().toFile(out);
}
// 3. 长图：1500 宽 → 1125 宽
for (const st of L.chapter.strips) {
  const img = sharp(join(SRC, st.file));
  const m = await img.metadata();
  await img.resize(1125, Math.round((m.height * 1125) / 1500), { kernel: 'lanczos3' }).jpeg({ quality: 86, mozjpeg: true }).toFile(join(DST, st.file));
}

// 4. 九宫格边距（[上, 下, 左, 右]，2 倍图像素）
const slices = JSON.parse(readFileSync(SLICES, 'utf8'));
for (const k of Object.keys(slices)) if (k.startsWith('l_')) delete slices[k];
for (const [f, s] of Object.entries(L.horizontalStretch)) {
  slices[key(f).slice('levels/'.length)] = [0, 0, Math.round(s.left * 2), Math.round(s.right * 2)];
}
writeFileSync(SLICES, JSON.stringify(slices, null, 1) + '\n');

// 5. 坐标
const ui = JSON.parse(readFileSync(UI, 'utf8'));
const old = ui.levels;
const sprites = {};
const HUD = { topbar_pill_shadow: 'hud_topbar_pill_shadow', topbar_pill: 'hud_topbar_pill', icon_coin: 'hud_icon_coin', topbar_plus: 'hud_topbar_plus' };
for (const s of L.sprites) {
  const hud = HUD[s.id];
  const id = hud ?? s.id.replace(/_shadow$/, '_shadow');
  const e = { k: hud ? old.sprites[hud].k : key(s.asset), x: r1(s.x), y: r1(s.y), w: r1(s.w), h: r1(s.h) };
  if (hud || L.horizontalStretch[s.asset]) e.s = 1;
  sprites[id] = e;
}
/** layout 的字样 → SheetText（描边按字形外扩的宽度，sheetText 里再乘 OUTLINE_K） */
const txt = (t, x = 0, y = 0) => ({
  x: r1(x),
  y: r1(y),
  size: Math.round(t.fontSize),
  color: t.color,
  outline: t.strokeColor ?? t.color,
  ow: r1(t.strokeWidth ?? 0),
  sc: t.shadow?.color ?? t.color,
  sy: r1(t.shadow?.color ? t.shadow.dy : 0),
});
const T = Object.fromEntries(L.texts.map((t) => [t.id, t]));
const texts = {
  chapter_title: txt(T.chapter_name, T.chapter_name.x, T.chapter_name.y),
  replay_left: txt(T.replay, T.replay.x, T.replay.y),
  page_range: txt(T.range, T.range.x, T.range.y),
  coin_balance: { ...old.texts.coin_balance, x: r1(T.coins.x), y: r1(T.coins.y) },
};
const N = L.node;
const part = (name) => {
  const a = N.assets[name];
  const p = { k: key(a.asset), w: r1(a.w), h: r1(a.h) };
  if (a.shadow) p.sh = { k: key(a.shadow.asset), x: r1(a.shadow.dx), y: r1(a.shadow.dy), w: r1(a.shadow.w), h: r1(a.shadow.h) };
  return p;
};
const at = (o) => ({ x: r1(o.dx), y: r1(o.dy), w: r1(o.w), h: r1(o.h) });
const types = {};
for (const [name, t] of Object.entries(N.types)) {
  types[name] = {
    w: t.w,
    h: t.h,
    states: t.states,
    number: Object.fromEntries(Object.entries(t.number).map(([s, o]) => [s, { x: r1(o.dx), y: r1(o.dy) }])),
    stars: t.stars.map((s) => ({ ...at(s), r: s.rotationDeg ?? 0 })),
    lock: at(t.lock),
    tag: at(t.currentTag),
    glow: at(t.glow),
  };
  if (t.difficultyTag) {
    types[name].sign = { ...at(t.difficultyTag), k: t.difficultyTag.asset };
    types[name].signCur = { ...at(t.whenCurrent.difficultyTag), k: t.whenCurrent.difficultyTag.asset };
    types[name].tagCur = at(t.whenCurrent.currentTag);
  }
}
const parts = {};
for (const name of Object.keys(N.assets)) if (!/^(btn_|pill_|title_)/.test(name)) parts[name] = part(name);
const lab = (o) => ({ ...txt(o, o.textOffset?.dx ?? 0, o.textOffset?.dy ?? 0) });
const H = L.header;
ui.levels = {
  _comment:
    '选关第 4 版第 3 稿（art/raw/ui-v4-levels/选关效果图-第3稿.png；tools/art/import_levels_v4.mjs 从切图包 layout.json 转来）：sprites / texts 是页头和底部，坐标同 home（s=1 的能横向拉伸）；title 是章名木牌能加宽时两端各固定多宽、角饰离两端多远；node 是三种牌子（苹果 / 盾牌 / 叶翼盾）各状态和小件，相对牌子中心、y 向下；chapters 是画了整章长图的章节：长图高、分片、每关中心和牌身大小',
  sprites,
  texts,
  title: { cap: H.leftCap, decoL: H.attachments.title_deco_l.dx, decoR: H.attachments.title_deco_r.dx },
  node: {
    byKind: N.byKind,
    types,
    parts,
    labels: { number: lab(N.labels.number), current: lab(N.labels.current), hard: lab(N.labels.hard), boss: lab(N.labels.boss) },
    band: [N.visibility.centerYFadeIn[1], N.visibility.centerYFadeOut[0]],
  },
  chapters: {
    [String(L.chapter.id)]: {
      h: L.chapter.h,
      strips: L.chapter.strips.map((s) => ({ k: 'levels/' + s.file.replace(/\.jpg$/, ''), y: s.y, h: s.h })),
      levels: L.chapter.levels.map(([x, y]) => [r1(x), r1(y)]),
      sizes: L.chapter.bodySizes,
    },
  },
};
writeFileSync(UI, JSON.stringify(ui, null, 1) + '\n');
console.log(`✓ ${readdirSync(DST).filter((f) => !f.endsWith('.meta')).length} 张图 → ui/levels，坐标 → game_ui.json levels`);
if (!existsSync(join(DST, 'l_title_board.png'))) throw new Error('页头木牌没写出来');
