'use client';
/* L'accueil de la refonte « Vitrine » : les pièces animées.
   - Scene : le grand ouvert de l'accueil. Une scène graphite dont la lumière suit la souris, le flacon au centre avec
     son jet de spray, des photos d'annonces qui flottent autour (elles s'écartent doucement quand la souris bouge).
   - Defile : le bandeau des maisons, qui défile sans fin.
   - Recit : « comment ça marche », raconté au défilement : une carte reste fixe et change d'état à chaque étape. */
import Link from 'next/link';
import {useEffect, useRef, useState} from 'react';
import {DEMO, DEMO_PARFUM, demoSrc} from '@/lib/demo';
import {eur2, protection, netVendeur, commission, ENVOI} from '@/lib/regles';

const reduit = () => typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Scene({enLigne, flottants, children}: {enLigne: number; flottants: {src: string; href: string; nom: string; prix: string}[]; children: React.ReactNode}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduit()) return;
    let raf = 0;
    const bouge = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        el.style.setProperty('--px', (x - .5).toFixed(3));
        el.style.setProperty('--py', (y - .5).toFixed(3));
      });
    };
    el.addEventListener('pointermove', bouge);
    return () => { el.removeEventListener('pointermove', bouge); cancelAnimationFrame(raf); };
  }, []);
  return (
    <section className="vt-scene" ref={ref}>
      <div className="vt-scene-lumiere" aria-hidden="true" />
      <div className="vt-scene-in">
        <div className="vt-scene-texte">
          <p className="vt-eyebrow"><span className="vt-pouls" />{enLigne ? `${enLigne} parfum${enLigne > 1 ? 's' : ''} vérifié${enLigne > 1 ? 's' : ''} en ligne` : 'Les premières annonces arrivent'}</p>
          <h1 className="vt-titre-geant">
            <span className="vt-ligne"><span>Le parfum</span></span>
            <span className="vt-ligne"><span>de seconde main,</span></span>
            <span className="vt-ligne"><span className="serif">sans le doute.</span></span>
          </h1>
          <p className="vt-scene-sous">Chaque annonce est vérifiée par l&apos;équipe avant d&apos;être en ligne. Votre argent reste bloqué, et vous avez 7 jours, flacon en main, pour vérifier.</p>
          {children}
        </div>
        <div className="vt-scene-visuel" aria-hidden="true">
          <div className="vt-halo" />
          {flottants.slice(0, 3).map((f, i) => (
            <Link key={i} className={`vt-flottant vt-f${i}`} href={f.href} tabIndex={-1}>
              <img src={f.src} alt="" />
              <span><b>{f.prix}</b>{f.nom}</span>
            </Link>
          ))}
          <div className="vt-flacon">
            <img src="/atelier/flacon.webp" alt="" width={342} height={523} />
            <span className="vt-jet" /><span className="vt-brume" /><span className="vt-brume vt-brume-2" />
          </div>
          <div className="vt-sol" />
        </div>
      </div>
      <a className="vt-descendre" href="#vt-vitrine" aria-label="Voir les annonces"><span /></a>
    </section>
  );
}

export function Defile({maisons}: {maisons: string[]}) {
  const liste = maisons.length >= 4 ? maisons : [...maisons, 'Maison Francis Kurkdjian', 'Amouage', 'Parfums de Marly', 'Le Labo', 'Tom Ford', 'Initio', 'Byredo', 'Diptyque', 'Creed', 'Xerjoff'].slice(0, 12);
  const suite = [...liste, ...liste];
  return (
    <div className="vt-defile" aria-label="Quelques maisons sur Respray">
      <div className="vt-defile-piste">{suite.map((m, i) => <span key={i} aria-hidden={i >= liste.length}>{m}<i /></span>)}</div>
    </div>
  );
}

const ETAPES = [
  {n: '01', t: 'Vérifiée avant d\'être en ligne', d: 'Six photos imposées, jusqu\'à la tige du spray et un papier avec le pseudo. L\'équipe contrôle le code lot, le flacon, le niveau. Ce qui ne passe pas est refusé, et on publie pourquoi.'},
  {n: '02', t: 'Votre argent reste bloqué', d: 'Vous payez sur Respray. Le vendeur ne reçoit rien tant que vous n\'avez pas le flacon en main.'},
  {n: '03', t: '7 jours pour vérifier', d: 'Code lot, spray, niveau, odeur : un guide vous accompagne. Pas conforme à l\'annonce ? Vous êtes remboursé en entier.'},
  {n: '04', t: 'Le vendeur est payé', d: 'Une fois votre vérification faite, la vente lui est versée. Simple, et juste pour les deux.'},
];

export function Recit() {
  const [i, setI] = useState(0);
  const blocs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const o = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setI(Number((e.target as HTMLElement).dataset.i)); }), {rootMargin: '-45% 0px -45% 0px'});
    blocs.current.forEach((b) => b && o.observe(b));
    return () => o.disconnect();
  }, []);
  const total = DEMO.prix + protection(DEMO.prix) + ENVOI;
  return (
    <section className="vt-recit">
      <div className="vt-recit-in">
        <div className="vt-recit-textes">
          <p className="vt-eyebrow vt-eyebrow-sombre">Comment ça marche</p>
          <h2 className="vt-titre-section">Quatre étapes, <span className="serif">zéro doute.</span></h2>
          {ETAPES.map((e, k) => (
            <div key={e.n} ref={(el) => { blocs.current[k] = el; }} data-i={k} className={`vt-etape${i === k ? ' actif' : ''}`}>
              <span className="vt-etape-n">{e.n}</span>
              <h3>{e.t}</h3>
              <p>{e.d}</p>
            </div>
          ))}
          <Link className="vt-lien-fleche" href="/comment-ca-marche">Tout le fonctionnement <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></Link>
        </div>
        <div className="vt-recit-visuel">
          <div className="vt-ecran" data-etape={i}>
            <div className="vt-ecran-tete"><span>{DEMO_PARFUM.maison}</span><b>{DEMO_PARFUM.nom}</b><em>Exemple</em></div>
            {/* 1 : les six photos, cochées une à une */}
            <div className="vt-etat vt-etat-0">
              <div className="vt-photos">{['face', 'dessous', 'niveau', 'dessus', 'tige', 'preuve'].map((v, k) => <span key={v} style={{'--k': k} as React.CSSProperties}><img src={demoSrc(v)} alt="" /><i>✓</i></span>)}</div>
              <p className="vt-tampon">Vérifiée par l&apos;équipe</p>
            </div>
            {/* 2 : le paiement, sous cadenas */}
            <div className="vt-etat vt-etat-1">
              <div className="vt-cadenas"><svg viewBox="0 0 80 96" aria-hidden="true"><path className="vt-anse" d="M22 44V30a18 18 0 0 1 36 0v14" /><rect x="12" y="44" width="56" height="44" rx="10" /><circle cx="40" cy="64" r="5" /></svg></div>
              <p className="vt-montant">{eur2(total)}</p>
              <p className="vt-legende">bloqués jusqu&apos;à votre vérification</p>
            </div>
            {/* 3 : les 7 jours */}
            <div className="vt-etat vt-etat-2">
              <div className="vt-jours">{Array.from({length: 7}, (_, k) => <span key={k} style={{'--k': k} as React.CSSProperties}><b>J{k + 1}</b></span>)}</div>
              <p className="vt-legende">Pas conforme ? Remboursé, livraison comprise.</p>
            </div>
            {/* 4 : le versement */}
            <div className="vt-etat vt-etat-3">
              <p className="vt-legende">Le vendeur reçoit</p>
              <p className="vt-montant">{eur2(netVendeur(DEMO.prix))}</p>
              <p className="vt-legende">{eur2(DEMO.prix)} moins {eur2(commission(DEMO.prix))} de commission · 0 % pour les fondateurs</p>
            </div>
            <div className="vt-ecran-points">{ETAPES.map((_, k) => <i key={k} className={k === i ? 'actif' : ''} />)}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
