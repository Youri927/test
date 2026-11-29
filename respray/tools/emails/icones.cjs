// Les icônes des e-mails (PNG, les boîtes mail ne lisent pas toutes le SVG) : un rond teinté selon le ton, l'icône au trait.
//   node tools/emails/icones.cjs  →  public/email/icones/<icône>-<ton>.png (112 px, affichées en 56 px)
const {chromium} = require('playwright');
const path = require('path');
const ICONES = {
  cadenas: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  colis: '<path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9"/>',
  camion: '<path d="M3 6.5h11v9H3zM14 9.5h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  relais: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  euro: '<path d="M17.5 6.5A7 7 0 1 0 17.5 17.5M4 10.5h9M4 13.5h9"/>',
  alerte: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.3v.2"/>',
  etoile: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>',
  bulle: '<path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z"/>',
  etiquette: '<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.5"/>',
  croix: '<path d="M7 7l10 10M17 7L7 17"/>',
  photo: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  coeur: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  cle: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2.5 2.5M14 9l2 2"/>',
  retour: '<path d="M9 7L4.5 11.5 9 16"/><path d="M4.5 11.5H15a4.5 4.5 0 0 1 0 9h-2"/>',
  banque: '<path d="M3.5 9.5L12 4l8.5 5.5zM5.5 10v7M10 10v7M14 10v7M18.5 10v7M3.5 19.5h17"/>',
  bouclier: '<path d="M12 3.5l7 3v5c0 4.5-3 7.9-7 9-4-1.1-7-4.5-7-9v-5z"/><path d="M8.8 12.2l2.2 2.2 4.3-4.4"/>',
  spray: '<path d="M6 20v-6.5c0-3.3 2.4-5.2 5.6-5.2" stroke-width="3"/><circle cx="14.6" cy="8.2" r="1.3" fill="currentColor" stroke="none"/><circle cx="17.6" cy="6" r=".95" fill="currentColor" stroke="none"/><circle cx="17.8" cy="9.3" r=".95" fill="currentColor" stroke="none"/><circle cx="20.4" cy="4.2" r=".65" fill="currentColor" stroke="none"/><circle cx="20.6" cy="7.2" r=".65" fill="currentColor" stroke="none"/><circle cx="20.4" cy="10.2" r=".65" fill="currentColor" stroke="none"/>',
};
const TONS = {ok: ['#1a7f4b', '#e6f4ec'], action: ['#8a4b0b', '#fbefe2'], alerte: ['#b3261e', '#fbe9e7'], info: ['#1d5c63', '#e8f2f3']};
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({viewport: {width: 112, height: 112}});
  for (const [nom, d] of Object.entries(ICONES)) {
    for (const [ton, [trait, fond]] of Object.entries(TONS)) {
      await p.setContent(`<html><body style="margin:0;background:transparent"><div style="width:112px;height:112px;border-radius:56px;background:${fond};display:grid;place-items:center;color:${trait}"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg></div></body></html>`);
      await p.screenshot({path: path.join(__dirname, `../../public/email/icones/${nom}-${ton}.png`), omitBackground: true});
    }
  }
  await b.close();
  console.log(Object.keys(ICONES).length * 4, 'icônes');
})();
