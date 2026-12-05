const {chromium} = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 2400, height: 2000}});
  await p.goto('file://' + path.join(__dirname, 'stories.html'), {waitUntil: 'networkidle'});
  for (const id of await p.$$eval('section', (l) => l.map((x) => x.id))) await p.locator('#' + id).screenshot({path: path.join(__dirname, `${id}.png`)});
  await b.close();
})();
