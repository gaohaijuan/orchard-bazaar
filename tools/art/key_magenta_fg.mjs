// 品红底前景图抠成透明：从四边连通地抠底（不会把紫色、粉色水果当底抠掉），按混合比例还原半透明边，再按主体外接圆缩放居中
// 用法: node tools/art/key_magenta_fg.mjs <品红底原图> <输出 1024 png> [外接圆占画布比例，默认 0.61]
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../client/package.json', import.meta.url));
const sharp = require('sharp');
const [src, out, frac] = [process.argv[2], process.argv[3], Number(process.argv[4] || 0.61)];
const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, d = (i) => Math.hypot(255 - data[i], data[i + 1], 255 - data[i + 2]);
const D0 = 45, D1 = 120, seen = new Uint8Array(W * H), q = [];
for (let x = 0; x < W; x++) { q.push(x, (H - 1) * W + x); }
for (let y = 0; y < H; y++) { q.push(y * W, y * W + W - 1); }
while (q.length) {
  const p = q.pop(); if (seen[p]) continue; const i = p * 4; if (d(i) >= D1) continue; seen[p] = 1;
  const x = p % W, y = (p / W) | 0;
  if (x > 0) q.push(p - 1); if (x < W - 1) q.push(p + 1); if (y > 0) q.push(p - W); if (y < H - 1) q.push(p + W);
}
for (let p = 0; p < W * H; p++) {
  if (!seen[p]) continue; const i = p * 4;
  const a = Math.min(1, Math.max(0, (d(i) - D0) / (D1 - D0)));
  if (a <= 0) { data[i + 3] = 0; continue; }
  data[i] = Math.min(255, Math.max(0, (data[i] - (1 - a) * 255) / a));
  data[i + 1] = Math.min(255, Math.max(0, data[i + 1] / a));
  data[i + 2] = Math.min(255, Math.max(0, (data[i + 2] - (1 - a) * 255) / a));
  data[i + 3] = Math.round(a * 255);
}
// 按主体外接圆缩放：外接圆直径 = 画布 frac
const trimmed = await sharp(data, { raw: info }).png().trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
const { width: tw, height: th } = trimmed.info;
const diam = Math.hypot(tw, th), scale = (1024 * frac) / diam;
const nw = Math.round(tw * scale), nh = Math.round(th * scale);
const body = await sharp(trimmed.data).resize(nw, nh, { kernel: 'lanczos3' }).toBuffer();
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: body, left: Math.round((1024 - nw) / 2), top: Math.round((1024 - nh) / 2) }]).png().toFile(out);
console.log('fg', tw, th, '->', nw, nh);
