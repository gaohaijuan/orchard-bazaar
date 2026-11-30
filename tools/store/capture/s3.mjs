import { H, hint } from './lib.mjs';
export default async ({ ev, shot, nav, sleep, mouse }) => {
  const lv = Number(process.env.LV || 15), pre = Number(process.env.PRE || 3), out = process.env.OUT || `p1_${lv}.png`;
  await nav(`http://127.0.0.1:8767/?lang=en&level=${lv}&play=1`, 11000);
  console.log(await ev(H), await ev('[innerWidth,innerHeight,cc.view.getVisibleSize().height]'));
  if (process.env.NODRAG) for (let i = 0; i < pre; i++) { const m = await hint(ev); await ev(`__ph.page().doMove(${m.join(',')})`); await sleep(1500); }
  if (process.env.NODRAG) { await sleep(Number(process.env.IDLE || 0)); await shot(out); return; }
  let m;
  for (let k = 0; k < 40; k++) {
    m = await hint(ev);
    const ok = await ev(`(()=>{const s=__ph.page().s; const [a,b,c]=${JSON.stringify(m)}; const r=s.ropes[a], d=s.ropes[c]; const seg=r.f.slice(b); return seg.every(x=>x===seg[0]) && d.pot===seg[0] && d.f.length>=1 && d.f.every(x=>x===d.pot) && !d.hid.some(Boolean) && ${process.env.COMPLETE ? 'd.f.length + seg.length === d.cap' : 'd.f.length + seg.length < d.cap'} && s.done>=Number(${process.env.MINDONE||0});})()`);
    if (ok && k >= pre) break;
    await ev(`__ph.page().doMove(${m.join(',')})`); await sleep(1500);
  }
  const n = await ev(`__ph.page().s.ropes[${m[2]}].f.length`);
  const cnt = await ev(`__ph.page().s.ropes[${m[0]}].f.length - ${m[1]}`);
  console.log('drag', m, 'count', cnt);
  const a = await ev(`__ph.cell(${m[0]},${m[1]})`);
  const b = n > 0 ? await ev(`__ph.cell(${m[2]},${n - 1})`) : await ev(`__ph.ropeTop(${m[2]})`);
  const f = Number(process.env.FRAC || 0.7);
  await mouse('mousePressed', a[0], a[1]); await sleep(120);
  const tx = b[0], ty = b[1] + Number(process.env.DY || 60);
  for (let t = 1; t <= 12; t++) { await mouse('mouseMoved', a[0] + (tx - a[0]) * f * t / 12, a[1] + (ty - a[1]) * f * t / 12); await sleep(30); }
  await sleep(450);
  await shot(out);
  if (process.env.SLOW) await ev(`(()=>{ if(!cc.director.__t){ cc.director.__t=cc.director.tick.bind(cc.director); } const t=cc.director.__t; cc.director.tick=(dt)=>t(dt*${process.env.SLOW}); return 1})()`);
  await mouse('mouseReleased', a[0] + (tx - a[0]) * f, a[1] + (ty - a[1]) * f);
  if (process.env.BURST) { await sleep(Number(process.env.BDELAY || 0)); const t0 = Date.now(); for (let i = 0; i < Number(process.env.BURST); i++) { await shot(`burst_${String(i).padStart(2,'0')}.jpg`); console.log(i, Date.now() - t0); } }
};
