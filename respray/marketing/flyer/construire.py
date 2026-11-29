"""Construit flyer.html (python3 construire.py), puis : node rendre.cjs
Recto « Vendre » en graphite : le vrai flacon (tools/emails/flacon.png) et son jet de spray, sous une lumière de studio.
Verso « Acheter » en clair : les trois flacons de l'accueil en éventail. Format A6 (105 × 148 mm), fond perdu en option."""
import base64
import json
import pathlib

ICI = pathlib.Path(__file__).parent
RACINE = ICI.parents[1]
logo = (ICI / 'logo.svg').read_text()
qv = (ICI / 'qr-vendre.svg').read_text()
qa = (ICI / 'qr-acheter.svg').read_text()
STYLE = (ICI / 'flyer.css').read_text()


def image(chemin, type_='image/webp'):
    return f'data:{type_};base64,' + base64.b64encode((RACINE / chemin).read_bytes()).decode()


def classe(svg, cls):
    return svg.replace('<svg ', f'<svg class="{cls}" ', 1)


# le flacon et la position de sa buse (pour faire partir le jet au bon endroit)
fl = json.loads((RACINE / 'tools/emails/flacon.json').read_text())
# le flacon fait 30 mm de large dans la scène ; le jet (46 × 18 mm) finit exactement sur la buse
SW = 30
SH = SW * fl['hauteur'] / fl['largeur']
NX = SW * fl['buse'][0] / fl['largeur']
NY = SH * fl['buse'][1] / fl['hauteur']
JET = f'left:{NX - 46:.2f}mm;top:{NY - 9:.2f}mm'
flacon = image('tools/emails/flacon.png', 'image/png')
piles = [image(f'public/demo/pile-{n}.webp') for n in ('amouage', 'kurkdjian', 'vuitton')]

ICONES = {
    'bouclier': '<path d="M12 3.5l7 3v5c0 4.5-3 7.9-7 9-4-1.1-7-4.5-7-9v-5z"/><path d="M8.8 12.2l2.2 2.2 4.3-4.4"/>',
    'cadenas': '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    'retour': '<path d="M9 7L4.5 11.5 9 16"/><path d="M4.5 11.5H15a4.5 4.5 0 0 1 0 9h-2"/>',
    'pourcent': '<path d="M18 6L6 18"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
    'colis': '<path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9"/>',
}


def icone(n):
    return f'<svg viewBox="0 0 24 24" class="ico">{ICONES[n]}</svg>'


def preuves(liste):
    return ''.join(f'<li>{icone(i)}<span><strong>{a}</strong>{b}</span></li>' for i, a, b in liste)


recto = f'''<section class="face recto">
  <div class="lumiere"></div>
  <header>{classe(logo, 'logo')}<span class="onglet">Vendre</span></header>
  <h1>Il dort dans<br>un placard&nbsp;?<em>Vendez-le.</em></h1>
  <p class="chapo">Entamé, offert, porté deux fois&nbsp;: un parfum vaut encore de l'argent.</p>
  <div class="scene" style="width:{SW}mm;height:{SH:.2f}mm">
    <svg class="jet" style="{JET}" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="g-jet" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fbf8f2" stop-opacity=".95"/><stop offset=".4" stop-color="#f1ebe0" stop-opacity=".5"/><stop offset="1" stop-color="#efe9de" stop-opacity="0"/></linearGradient>
        <radialGradient id="g-brume" cx="60%" cy="50%" r="55%"><stop offset="0" stop-color="#fbf8f2" stop-opacity=".55"/><stop offset="1" stop-color="#efe9de" stop-opacity="0"/></radialGradient>
        <filter id="f-brume" x="-40%" y="-80%" width="180%" height="260%"><feGaussianBlur stdDeviation="1.6"/></filter>
      </defs>
      <g filter="url(#f-brume)">
        <path d="M100 19 L18 6 Q4 20 18 34 L100 21 Z" fill="url(#g-jet)"/>
        <ellipse cx="36" cy="20" rx="30" ry="11" fill="url(#g-brume)"/>
        <ellipse cx="16" cy="22" rx="18" ry="9" fill="url(#g-brume)" opacity=".7"/>
      </g>
    </svg>
    <img class="flacon" src="{flacon}" alt="">
  </div>
  <ul class="preuves">{preuves([('pourcent', '5 % de commission', '0 % pour les premiers vendeurs'), ('bouclier', 'Vérifié par l’équipe', 'avant d’être en ligne'), ('colis', 'Étiquette fournie', 'envoi en point relais')])}</ul>
  <div class="carte-qr">
    <div class="qr">{qv}</div>
    <p><strong>Combien vaut votre placard&nbsp;?</strong><span>Scannez, ajoutez vos flacons&nbsp;: l’estimation est immédiate.</span><b>respray.fr</b></p>
  </div>
</section>'''

verso = f'''<section class="face verso">
  <header>{classe(logo, 'logo')}<span class="onglet">Acheter</span></header>
  <h1>Le parfum de seconde main, <em>sans le doute.</em></h1>
  <p class="chapo">Des parfums de niche et de créateurs, entamés ou neufs, entre particuliers.</p>
  <div class="eventail" aria-hidden="true">{''.join(f'<img src="{p}" alt="" style="--i:{i}">' for i, p in enumerate(piles))}</div>
  <ul class="preuves">{preuves([('bouclier', 'Chaque annonce vérifiée', 'code lot, spray, niveau'), ('cadenas', 'Paiement bloqué', 'jusqu’à votre vérification'), ('retour', '7 jours pour vérifier', 'pas conforme&nbsp;: remboursé')])}</ul>
  <div class="carte-qr">
    <div class="qr">{qa}</div>
    <p><strong>Voir les parfums en ligne</strong><span>Annonces vérifiées, prix comparé au neuf.</span><b>respray.fr</b></p>
  </div>
</section>'''

(ICI / 'flyer.html').write_text(f'<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Flyer Respray</title><style>{STYLE}</style></head><body>{recto}{verso}</body></html>')
print('flyer.html')
