export default async ({ ev, shot, nav, sleep }) => {
  await nav(`http://127.0.0.1:8767/?lang=en&page=home`, 10000);
  console.log(await ev(`(()=>{const d=gsDebug.App.save.data; d.level=Number(${process.env.CUR||37}); d.stars={}; for(let i=1;i<d.level;i++) d.stars[i]= (i%7===3)?2:3; gsDebug.ui.go('levels'); return d.level})()`));
  await sleep(2500); await shot('lvgrid.png');
  await ev(`gsDebug.ui.go('map')`); await sleep(2500); await shot('map2.png');
};
