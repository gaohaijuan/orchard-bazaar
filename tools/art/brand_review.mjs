// 宣传图（图标 / 商店封面 / 标题 Logo）拼对比总览、导出 App Store 尺寸（只排版、缩放，不改画）
// 用法: node tools/art/brand_review.mjs <出图目录(含 out/)> <输出目录>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(new URL('../../client/package.json', import.meta.url));
const sharp = require('sharp');

const [src, dst] = [path.join(process.argv[2], 'out'), process.argv[3]];
fs.mkdirSync(dst, { recursive: true });
const pick = (pre) => fs.readdirSync(src).filter((f) => f.startsWith(pre) && f.endsWith('.png')).sort();
const icons = pick('icon_'), covers = pick('cover_'), logos = pick('logo_');
const NAMES = {
  icon_A: '图标A 收成那一刻', icon_B: '图标B 水豚抱篮', icon_C: '图标C 集市遮阳棚', icon_D: '图标D 满篮爆开', icon_E: '图标E 水豚探头',
  cover_A: '封面A 阳光果园·教玩法', cover_B: '封面B 黄昏集市·收成', cover_C: '封面C 鲜果爆汁·连击', cover_D: '封面D 吉祥物', cover_E: '封面E 障碍合集',
  logo_A: '标题Logo A 阳光果园', logo_B: '标题Logo B 集市招牌', logo_C: '标题Logo C 鲜果爆汁',
};
const nm = (f) => NAMES[f.replace('.png', '')] || f;
const FONT = 'Noto Sans CJK SC, Noto Serif CJK SC, sans-serif';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (w, h, t, size, color = '#4A2E14', weight = 700, anchor = 'start') =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="${anchor === 'middle' ? w / 2 : 0}" y="${Math.round(size * 1.05)}" text-anchor="${anchor}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${color}">${esc(t)}</text></svg>`);
const rr = (w, h, r) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" ry="${r}"/></svg>`);
const tile = (w, h, c) => sharp({ create: { width: w, height: h, channels: 4, background: c } }).png().toBuffer();
async function rounded(file, s, gray = false) {
  let img = sharp(file).resize(s, s, { kernel: 'lanczos3' });
  if (gray) img = img.grayscale();
  return sharp(await img.png().toBuffer()).composite([{ input: rr(s, s, Math.round(s * 0.2237)), blend: 'dest-in' }]).png().toBuffer();
}
async function roundedRect(file, w, h, r) {
  const img = await sharp(file).resize(w, h, { fit: 'cover' }).png().toBuffer();
  return sharp(img).composite([{ input: rr(w, h, r), blend: 'dest-in' }]).png().toBuffer();
}
const save = async (comps, w, h, bg, name) => {
  fs.writeFileSync(path.join(dst, name), await sharp({ create: { width: w, height: h, channels: 4, background: bg } }).composite(comps).jpeg({ quality: 92 }).toBuffer());
  console.log('wrote', name);
};

// 1. 原图和 App Store 规格导出
const exp = path.join(dst, '原图');
fs.mkdirSync(exp, { recursive: true });
for (const f of icons) await sharp(path.join(src, f)).resize(1024, 1024).flatten({ background: '#ffffff' }).png().toFile(path.join(exp, `${nm(f)}_1024.png`));
for (const f of covers) {
  // App Store 6.9 英寸 1320×2868；比例差一点用 cover 居中裁，差得多会在文件名里标出
  const m = await sharp(path.join(src, f)).metadata();
  const r = m.width / m.height, want = 1320 / 2868;
  const tag = Math.abs(r - want) / want > 0.06 ? `_原比例${m.width}x${m.height}` : '';
  const fp = path.join(src, f);
  if (tag) {
    // 比例差太多：整张放进去、两边垫同一张图的模糊放大，不裁内容
    const bg = await sharp(fp).resize(1320, 2868, { fit: 'cover' }).blur(40).modulate({ brightness: 0.9 }).toBuffer();
    const fg = await sharp(fp).resize(1320, 2868, { fit: 'inside' }).toBuffer();
    const fm = await sharp(fg).metadata();
    await sharp(bg).composite([{ input: fg, left: Math.round((1320 - fm.width) / 2), top: Math.round((2868 - fm.height) / 2) }]).png().toFile(path.join(exp, `${nm(f)}_1320x2868${tag}_比例不对需重画.png`));
  } else {
    await sharp(fp).resize(1320, 2868, { fit: 'cover', position: 'top', kernel: 'lanczos3' }).flatten({ background: '#ffffff' }).png().toFile(path.join(exp, `${nm(f)}_1320x2868.png`));
  }
}
for (const f of logos) fs.copyFileSync(path.join(src, f), path.join(exp, `${nm(f)}.png`));

// 2. 图标对比：大图 + 实际大小（白底 / 深底）+ 灰度
{
  const cw = 440, W = 60 + cw * icons.length, H = 1080, comps = [];
  comps.push({ input: text(W, 80, '应用图标对比（圆角是 iOS 自动加的效果）', 46), left: 60, top: 30 });
  let x = 60;
  for (const f of icons) {
    const file = path.join(src, f);
    comps.push({ input: text(cw, 50, nm(f), 30), left: x, top: 120 });
    comps.push({ input: await rounded(file, 380), left: x, top: 175 });
    for (const [i, bg] of ['#FFFFFF', '#1C1C1E'].entries()) {
      const y = 590 + i * 150;
      comps.push({ input: await tile(cw - 40, 130, bg), left: x, top: y });
      let xx = x + 16;
      for (const s of [120, 76, 48]) { comps.push({ input: await rounded(file, s), left: xx, top: y + Math.round((130 - s) / 2) }); xx += s + 26; }
      comps.push({ input: await rounded(file, 48, true), left: xx, top: y + 41 });
    }
    x += cw;
  }
  comps.push({ input: text(W, 50, '每格下方两行：实际大小 120 / 76（桌面）/ 48（设置、通知）+ 最右灰度 48，看缩小后还认不认得出', 26, '#7A5A3A', 400), left: 60, top: 900 });
  await save(comps, W, H, '#F4EFE7', '01-应用图标对比.jpg');
}

// 3. 手机桌面模拟（图标放在一屏杂色图标中间，看显不显眼）
{
  const PW = 1179, PH = 2556, comps = [];
  const palette = ['#5B8DEF', '#34C759', '#FF9F0A', '#AF52DE', '#FF375F', '#64D2FF', '#8E8E93', '#30B0C7', '#FFD60A', '#A2845E', '#0A84FF', '#FF6482'];
  const phones = [];
  for (const [n, f] of icons.entries()) {
    const c = [];
    // 壁纸：柔和渐变
    c.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3B4A7A"/><stop offset="1" stop-color="#8A5A8C"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`), left: 0, top: 0 });
    c.push({ input: text(PW, 80, '9:41', 48, '#FFFFFF', 600), left: 90, top: 50 });
    const S = 192, gapX = (PW - 4 * S) / 5, top0 = 260, rowH = 300;
    let k = 0;
    for (let row = 0; row < 5; row++) for (let col = 0; col < 4; col++) {
      const x = Math.round(gapX + col * (S + gapX)), y = top0 + row * rowH;
      const ours = row === 1 && col === 1;
      if (ours) c.push({ input: await rounded(path.join(src, f), S), left: x, top: y });
      else {
        const color = palette[(k++ * 5 + n) % palette.length];
        c.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="${S}" height="${S}" rx="43" fill="${color}"/><circle cx="${S / 2}" cy="${S / 2}" r="${S * 0.26}" fill="#ffffff" opacity="0.85"/></svg>`), left: x, top: y });
      }
      c.push({ input: text(S + 60, 50, ours ? 'Orchard Bazaar' : ['Notes', 'Photos', 'Maps', 'Music', 'Mail', 'Clock', 'Weather', 'Shop'][(row * 4 + col) % 8], 30, '#FFFFFF', 500, 'middle'), left: x - 30, top: y + S + 12 });
    }
    const phone = await sharp({ create: { width: PW, height: PH, channels: 4, background: '#000' } }).composite(c).png().toBuffer();
    phones.push([nm(f), await sharp(phone).resize(Math.round(PW * 0.42), Math.round(PH * 0.42), { fit: 'fill' }).png().toBuffer()]);
  }
  const pw = Math.round(PW * 0.42), ph = Math.round(PH * 0.42), W = 60 + (pw + 40) * phones.length, H = ph + 200;
  comps.push({ input: text(W, 70, '手机桌面实际效果（我们的在第 2 排第 2 个）', 44), left: 60, top: 30 });
  let x = 60;
  for (const [name, buf] of phones) {
    comps.push({ input: text(pw, 50, name, 30), left: x, top: 110 });
    comps.push({ input: await sharp(buf).composite([{ input: rr(pw, ph, 50), blend: 'dest-in' }]).png().toBuffer(), left: x, top: 170 });
    x += pw + 40;
  }
  await save(comps, W, H, '#F4EFE7', '02-手机桌面效果.jpg');
}

// 4. 封面对比
if (covers.length) {
  const ch = 1700, cw = Math.round(ch * 1320 / 2868), W = 60 + (cw + 50) * covers.length, comps = [];
  comps.push({ input: text(W, 70, 'App Store 封面对比（第一张截图位，6.9 英寸 1320×2868）', 44), left: 60, top: 30 });
  let x = 60;
  for (const f of covers) {
    comps.push({ input: text(cw + 40, 50, nm(f), 30), left: x, top: 110 });
    comps.push({ input: await roundedRect(path.join(exp, fs.readdirSync(exp).find((e) => e.startsWith(nm(f)))), cw, ch, 36), left: x, top: 170 });
    x += cw + 50;
  }
  await save(comps, W, ch + 230, '#F4EFE7', '03-App Store 封面对比.jpg');
}

// 5. App Store 搜索结果模拟：图标 + 名字 + 前三张封面（每个图标一行）
if (covers.length && icons.length) {
  const W = 1179, comps = [];
  const sw0 = Math.floor((W - 60 - 60 - 40) / 3), rowH = 210 + Math.round(sw0 * 2868 / 1320) + 60;
  const shots = covers.slice(0, 3);
  comps.push({ input: text(W, 70, 'App Store 搜索结果里的样子', 44), left: 50, top: 30 });
  let y = 120;
  for (const f of icons) {
    comps.push({ input: await tile(W - 60, rowH - 40, '#FFFFFF'), left: 30, top: y });
    comps.push({ input: await rounded(path.join(src, f), 150), left: 60, top: y + 30 });
    comps.push({ input: text(700, 60, 'Orchard Bazaar: Fruit Sort', 40, '#111', 700), left: 240, top: y + 50 });
    comps.push({ input: text(700, 50, `Puzzle · ${nm(f)}`, 30, '#8E8E93', 400), left: 240, top: y + 110 });
    comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="150" height="66"><rect width="150" height="66" rx="33" fill="#E9E9EF"/><text x="75" y="44" text-anchor="middle" font-family="${FONT}" font-size="30" font-weight="700" fill="#0A7AFF">GET</text></svg>`), left: W - 230, top: y + 70 });
    const sw = Math.floor((W - 60 - 60 - 40) / 3), sh = Math.round(sw * 2868 / 1320);
    for (const [i, s] of shots.entries()) comps.push({ input: await roundedRect(path.join(exp, fs.readdirSync(exp).find((e) => e.startsWith(nm(s)))), sw, sh, 22), left: 60 + i * (sw + 20), top: y + 210 });
    y += rowH;
  }
  await save(comps, W, y + 40, '#F2F2F7', '04-App Store 搜索结果模拟.jpg');
}

// 6. 标题 Logo
if (logos.length) {
  const lw = 1100, W = 60 + (lw + 40) * logos.length, comps = [];
  comps.push({ input: text(W, 70, '标题 Logo（游戏内标题页、宣传用；选定后另出透明底）', 44), left: 60, top: 30 });
  let x = 60;
  for (const f of logos) {
    comps.push({ input: text(lw, 50, nm(f), 30), left: x, top: 110 });
    comps.push({ input: await roundedRect(path.join(src, f), lw, Math.round(lw * 2 / 3), 24), left: x, top: 170 });
    x += lw + 40;
  }
  await save(comps, W, Math.round(lw * 2 / 3) + 230, '#F4EFE7', '05-标题Logo.jpg');
}
