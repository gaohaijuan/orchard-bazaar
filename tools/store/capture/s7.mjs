import { H } from './lib.mjs';
export default async ({ ev, shot, nav, sleep }) => {
  for (const [lv, idle] of (process.env.LVS || '134:1000,24:1000').split(',').map((x) => x.split(':').map(Number))) {
    await nav(`http://127.0.0.1:8767/?lang=en&level=${lv}&play=1`, 10000);
    await ev(H); await ev('gsDebug.closeAllPopups()'); await sleep(idle);
    await shot(`m_${lv}.png`);
  }
};
