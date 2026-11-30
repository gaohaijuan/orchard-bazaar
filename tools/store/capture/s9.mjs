export default async ({ ev, shot, nav, sleep, tap }) => {
  await nav(`http://127.0.0.1:8767/?lang=en&page=home`, 10000);
  console.log(await ev(`(()=>{const A=gsDebug.App; const cs=A.config.cards; cs.forEach((c,i)=>{ A.save.data.cards[c.id] = (i%8===7)?0:1+(i%3); if(!A.save.data.cards[c.id]) delete A.save.data.cards[c.id]; }); gsDebug.ui.go('collect'); return [cs.length, Object.keys(cs[0])]})()`));
  await sleep(2500); await shot('al_top.png');
  await tap(110, 300); await sleep(1800); await shot('al_set.png');
};
