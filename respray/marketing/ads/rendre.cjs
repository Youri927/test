// rend chaque publicité en PNG, à sa taille réelle (1080 × 1350 pour le fil, 1080 × 1920 pour les stories)
const {chromium} = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 2400, height: 2000}});
  await p.goto('file://' + path.join(__dirname, 'ads.html'), {waitUntil: 'networkidle'});
  for (const id of await p.$$eval('section.ad', (l) => l.map((x) => x.id))) await p.locator('#' + id).screenshot({path: path.join(__dirname, `respray-${id}.png`)});
  await b.close();
})();
