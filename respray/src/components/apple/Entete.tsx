import Link from 'next/link';
import {Logo} from '@/components/Logo';
import {MenuCompte} from '@/components/MenuCompte';
import {BoutonTheme} from '@/components/Ambiance';

/* L'en-tête de la nouvelle direction artistique, à la manière d'apple.com : une barre fine et translucide, le logo,
   les rubriques au centre, la recherche, le compte et « Vendre » à droite. Sur téléphone, un menu plein écran
   (sans JavaScript : <details>). Mêmes liens que l'en-tête actuel. */
const LIENS: [string, string][] = [['/parfums', 'Parfums'], ['/recherches', 'Recherchés'], ['/comment-ca-marche', 'Comment ça marche'], ['/placard', 'Placard'], ['/guides', 'Guides']];
const Loupe = () => <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>;

export function EnteteApple({m, n}: {m: {prenom: string; pseudo: string; equipe: boolean} | null; n: number}) {
  return (
    <header className="a-entete">
      <div className="a-entete-in">
        <Link className="a-logo" href="/" aria-label="Respray, accueil"><Logo /></Link>
        <nav className="a-nav" aria-label="Principale">
          {LIENS.map(([h, t]) => <Link key={h} href={h}>{t}</Link>)}
          {m ? <Link href="/activite" className="a-activite">Activité{n ? <b>{n}</b> : null}</Link> : null}
          {m?.equipe ? <Link href="/equipe">Équipe</Link> : null}
        </nav>
        <div className="a-actions">
          <Link className="a-icone" href="/parfums" aria-label="Rechercher un parfum"><Loupe /></Link>
          <BoutonTheme />
          {m ? <MenuCompte prenom={m.prenom} pseudo={m.pseudo} equipe={m.equipe} /> : <Link className="a-lien-compte" href="/connexion">Se connecter</Link>}
          <Link className="a-vendre" href="/vendre">Vendre</Link>
          <details className="a-menu">
            <summary aria-label="Menu"><span /><span /></summary>
            <div className="a-menu-panneau">
              <form className="a-menu-cherche" action="/parfums" role="search"><Loupe /><input name="q" type="search" placeholder="Rechercher un parfum" aria-label="Rechercher un parfum" /></form>
              <nav aria-label="Menu">
                {LIENS.map(([h, t]) => <Link key={h} href={h}>{t}</Link>)}
                <Link href="/vendre">Vendre un parfum</Link>
                {m ? <Link href="/activite">Activité{n ? ` (${n})` : ''}</Link> : <Link href="/connexion">Se connecter</Link>}
                {m ? <Link href="/compte">Mon compte</Link> : null}
              </nav>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
