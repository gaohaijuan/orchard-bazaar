// 商店图截真实画面用的小 CDP 驱动（win-orca 无界面 Edge 的 9345 口经 ssh -R 转到本机）：node cdp.mjs ./s3.mjs；环境变量 VW/VH 改手机尺寸（默认 540x960 @2x）
const PORT = 9345;
const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const page = pages.find((p) => p.type === 'page' && /127\.0\.0\.1:8767/.test(p.url));
if (!page) { console.error('no page', pages.map((p) => p.url)); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const wait = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
export const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return 'ERR ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400); return r.result?.result?.value; }
import { writeFileSync } from 'node:fs';
export async function shot(file, scale = 1) {
  const [w, h] = await ev('[innerWidth, innerHeight]');
  const jpg = file.endsWith('.jpg');
  const r = await send('Page.captureScreenshot', { format: jpg ? 'jpeg' : 'png', ...(jpg ? { quality: 95 } : {}), clip: { x: 0, y: 0, width: w, height: h, scale }, captureBeyondViewport: false });
  writeFileSync(file, Buffer.from(r.result.data, 'base64')); return file;
}
export async function nav(url, ms = 9000) { await send('Page.navigate', { url }); await sleep(ms); }
export async function mouse(type, x, y) { await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }); }
export async function tap(x, y) { await mouse('mousePressed', x, y); await sleep(60); await mouse('mouseReleased', x, y); }
await send('Emulation.setDeviceMetricsOverride', { width: Number(process.env.VW || 540), height: Number(process.env.VH || 960), deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: false });
const mod = await import(process.argv[2]);
try { await mod.default({ ev, shot, nav, sleep, tap, mouse, send }); } catch (e) { console.error(e); }
ws.close(); process.exit(0);
