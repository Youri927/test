// Les illustrations animées des e-mails : chaque scène de scenes.html, image par image, en GIF qui boucle.
//   THEME=claire|graphite|petrole node tools/emails/animer.cjs [scène…]  →  public/email/anim/<scène>.gif (1040 × 520, affichées en 520 × 260)
//   SORTIE=<dossier> pour écrire ailleurs (comparer les ambiances)
// Toutes les animations CSS sont mises en pause, puis avancées à chaque instant : l'image est exacte, sans saccade.
const {chromium} = require('playwright');
const {execFileSync} = require('child_process');
const fs = require('fs');
const path = require('path');
const SCENES = ['spray', 'cadenas', 'colis', 'relais', 'euro', 'bulle', 'etoiles', 'alerte', 'etiquette', 'coeur', 'cle', 'photo'];
const IMAGES = 30; // 2,4 s à 12,5 images par seconde
(async () => {
  const choix = process.argv.slice(2).length ? process.argv.slice(2) : SCENES;
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'anim-'));
  const b = await chromium.launch();
  const p = await b.newPage({viewport: {width: 1040, height: 520}});
  for (const s of choix) {
    await p.goto('file://' + path.join(__dirname, 'scenes.html') + '?scene=' + s + (process.env.THEME ? '&theme=' + process.env.THEME : ''));
    await p.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
    for (let i = 0; i < IMAGES; i++) {
      await p.evaluate((t) => document.getAnimations().forEach((a) => { a.currentTime = t; }), (i / IMAGES) * 2400);
      await p.screenshot({path: path.join(tmp, `${s}-${String(i).padStart(2, '0')}.png`)});
    }
    execFileSync('python3', [path.join(__dirname, 'gif.py'), tmp, s, path.join(process.env.SORTIE || path.join(__dirname, '../../public/email/anim'), s + '.gif')], {stdio: 'inherit'});
  }
  await b.close();
  fs.rmSync(tmp, {recursive: true});
})();
