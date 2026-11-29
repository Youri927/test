'use client';
/* L'en-tête de la refonte « Vitrine » : le logo, un menu en pilule dont l'indicateur glisse vers la page en cours,
   la recherche plein écran (bouton, ou ⌘K / Ctrl K / « / »), « Vendre », le compte. Mêmes liens et mêmes fonctions
   que l'en-tête actuel ; seule la présentation change. */
import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Logo} from '@/components/Logo';
import {MenuCompte} from '@/components/MenuCompte';
import {BoutonTheme} from '@/components/Ambiance';

type Moi = {prenom: string; pseudo: string; equipe: boolean} | null;

const LIENS: [string, string][] = [['/parfums', 'Parfums'], ['/comment-ca-marche', 'Comment ça marche'], ['/placard', 'Mon placard']];

function NavPilule({m, n}: {m: Moi; n: number}) {
  const chemin = usePathname();
  const ref = useRef<HTMLElement>(null);
  const [barre, setBarre] = useState<{x: number; w: number} | null>(null);
  const liens: [string, string][] = [...LIENS, ...(m ? [['/activite', 'Activité'] as [string, string]] : []), ...(m?.equipe ? [['/equipe', 'Équipe'] as [string, string]] : [])];
  const actif = liens.find(([h]) => chemin === h || chemin.startsWith(h + '/'))?.[0];
  // l'indicateur se place sous le lien de la page en cours (et suit le survol)
  const placer = (el: HTMLElement | null | undefined) => {
    const nav = ref.current;
    if (!nav || !el) return setBarre(null);
    const a = nav.getBoundingClientRect(), b = el.getBoundingClientRect();
    setBarre({x: b.left - a.left, w: b.width});
  };
  useLayoutEffect(() => placer(actif ? ref.current?.querySelector<HTMLElement>(`a[href="${actif}"]`) : null), [actif]);
  return (
    <nav ref={ref} className="vt-pilule" aria-label="Principale" onMouseLeave={() => placer(actif ? ref.current?.querySelector<HTMLElement>(`a[href="${actif}"]`) : null)}>
      <span className="vt-pilule-barre" style={barre ? {transform: `translateX(${barre.x}px)`, width: barre.w, opacity: 1} : {opacity: 0}} aria-hidden="true" />
      {liens.map(([h, t]) => (
        <Link key={h} href={h} aria-current={actif === h ? 'page' : undefined} onMouseEnter={(e) => placer(e.currentTarget)}>
          {t}{h === '/activite' && n ? <b className="vt-n">{n}</b> : null}
        </Link>
      ))}
    </nav>
  );
}

/* la recherche plein écran : un champ, quelques maisons, Entrée lance la recherche */
function Spotlight({ouvert, fermer, maisons}: {ouvert: boolean; fermer: () => void; maisons: string[]}) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (!ouvert) return;
    setQ('');
    const t = setTimeout(() => champ.current?.focus(), 30);
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && fermer();
    addEventListener('keydown', echap);
    document.documentElement.classList.add('vt-bloque');
    return () => { clearTimeout(t); removeEventListener('keydown', echap); document.documentElement.classList.remove('vt-bloque'); };
  }, [ouvert, fermer]);
  if (!ouvert) return null;
  const aller = (terme: string) => { fermer(); router.push(`/parfums?q=${encodeURIComponent(terme)}`); };
  const proposees = maisons.filter((x) => !q || x.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  return (
    <div className="vt-spot" role="dialog" aria-modal="true" aria-label="Rechercher un parfum" onClick={(e) => e.target === e.currentTarget && fermer()}>
      <form className="vt-spot-boite" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) aller(q.trim()); }}>
        <div className="vt-spot-champ">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></svg>
          <label className="vh" htmlFor="vt-q">Rechercher un parfum ou une maison</label>
          <input id="vt-q" ref={champ} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Un parfum, une maison, une note…" autoComplete="off" />
          <kbd>Échap</kbd>
        </div>
        {proposees.length ? (
          <div className="vt-spot-liste">
            <p>Maisons</p>
            {proposees.map((x) => <button key={x} type="button" onClick={() => aller(x)}><span>{x}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>)}
          </div>
        ) : null}
        <p className="vt-spot-aide">Entrée pour chercher · toutes les annonces sont vérifiées avant d&apos;être en ligne</p>
      </form>
    </div>
  );
}

export function EnteteVitrine({m, n, maisons}: {m: Moi; n: number; maisons: string[]}) {
  const [spot, setSpot] = useState(false);
  const fermer = useCallback(() => setSpot(false), []);
  const [bas, setBas] = useState(false);
  const accueil = usePathname() === '/';
  useEffect(() => {
    const clavier = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement;
      const saisie = cible.closest('input, textarea, select, [contenteditable]');
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !saisie)) { e.preventDefault(); setSpot(true); }
    };
    const defile = () => setBas(scrollY > 24);
    defile();
    addEventListener('keydown', clavier);
    addEventListener('scroll', defile, {passive: true});
    return () => { removeEventListener('keydown', clavier); removeEventListener('scroll', defile); };
  }, []);
  return (
    <>
      <header className={`vt-entete${bas ? ' vt-bas' : ''}${accueil && !bas ? ' vt-sur-scene' : ''}`}>
        <div className="vt-entete-in">
          <Link className="vt-logo" href="/" aria-label="Respray, accueil"><Logo /></Link>
          <NavPilule m={m} n={n} />
          <div className="vt-actions">
            <button type="button" className="vt-rond" onClick={() => setSpot(true)} aria-label="Rechercher (⌘K)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></svg>
            </button>
            <BoutonTheme />
            {m ? null : <Link className="vt-lien" href="/connexion">Se connecter</Link>}
            <Link className="vt-vendre" href="/vendre"><span>Vendre</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></Link>
            {m ? <MenuCompte prenom={m.prenom} pseudo={m.pseudo} equipe={m.equipe} /> : null}
          </div>
        </div>
      </header>
      <Spotlight ouvert={spot} fermer={fermer} maisons={maisons} />
    </>
  );
}
