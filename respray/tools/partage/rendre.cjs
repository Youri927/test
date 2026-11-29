// node tools/partage/rendre.cjs : produit src/app/opengraph-image.png (et l'image Twitter) à partir de carte.html
const {chromium} = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const ici = __dirname;
  const html = fs.readFileSync(path.join(ici, 'carte.html'), 'utf8').replace('LOGO', fs.readFileSync(path.join(ici, '../../marketing/flyer/logo.svg'), 'utf8'));
  const tmp = path.join(ici, '.carte-rendue.html');
  fs.writeFileSync(tmp, html);
  const b = await chromium.launch();
  const p = await b.newPage({viewport: {width: 1200, height: 630}});
  await p.goto('file://' + tmp);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.screenshot({path: path.join(ici, '../../src/app/opengraph-image.png')});
  await b.close();
  fs.unlinkSync(tmp);
  console.log('ok');
})();
