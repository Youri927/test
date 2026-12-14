import Link from 'next/link';
import type {AnnonceAvecPhotos} from '@/lib/annonces';
import type {Recherche} from '@/lib/recherches';
import {Carte} from '@/components/Carte';
import {BlocTrustpilot} from '@/components/Trustpilot';
import {DitesLe} from '@/components/Recherches';
import {demo} from '@/lib/demo';
import {Anatomie, Reception} from '@/components/Accueil';

/* L'accueil de la nouvelle direction artistique, à la manière d'apple.com : de grandes sections pleine largeur,
   centrées, un titre fort, une phrase, deux actions, et le produit en grand. Les mêmes contenus que l'accueil actuel :
   acheter, les annonces vérifiées, pourquoi c'est sûr, une annonce point par point, le guide de réception, vendre,
   ce que les gens cherchent, puis le placard, la cote, nos chiffres et les guides. */
const Fleche = () => <span aria-hidden="true" className="a-chevron">›</span>;

export function AccueilApple({annonces, favs, connecte, photos, recherches, total, moyenne, chiffres}: {annonces: AnnonceAvecPhotos[]; favs: Set<number>; connecte: boolean; photos: string[]; recherches: Recherche[]; total: number; moyenne: number | null; chiffres: {pub: number; ref: number} | null}) {
  return (
    <div className="a-accueil">
      {/* 1. le titre, et les flacons */}
      <section className="a-hero">
        <p className="a-sur" data-revele>Parfum de seconde main</p>
        <h1 data-revele>Le parfum de seconde main, <span>sans le doute.</span></h1>
        <p className="a-sous" data-revele>Chaque annonce est vérifiée par l&apos;équipe avant d&apos;être en ligne. Votre argent reste bloqué, et vous avez 7 jours, flacon en main, pour vérifier.</p>
        <div className="a-actions-hero" data-revele>
          <Link className="a-bouton" href="/parfums">Voir les parfums</Link>
          <Link className="a-lien" href="/vendre">Vendre un parfum <Fleche /></Link>
        </div>
        <div className="a-flacons" aria-hidden="true">
          {photos.slice(0, 3).map((s, i) => <span key={i} className={`a-flacon a-flacon-${i}`}><img src={s} alt="" width={600} height={750} fetchPriority={i === 1 ? 'high' : undefined} /></span>)}
        </div>
      </section>

      {/* 2. chercher */}
      <section className="a-section a-cherche-section" data-revele>
        <h2>Trouvez le vôtre.</h2>
        <form className="a-cherche" action="/parfums" role="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>
          <label className="vh" htmlFor="a-q">Un parfum, une maison</label>
          <input id="a-q" name="q" type="search" placeholder="Baccarat Rouge 540, Sauvage, Delina…" autoComplete="off" />
          <button type="submit">Chercher</button>
        </form>
        <p className="a-note">Pas encore en vente ? Cherchez-le quand même : on vous prévient dès qu&apos;il arrive.</p>
      </section>

      {/* 3. les annonces */}
      <section className="a-section a-gris">
        <div className="a-tete" data-revele>
          <h2>En ce moment. <span>Vérifiées, prêtes à partir.</span></h2>
          <Link className="a-lien" href="/parfums">Tout voir <Fleche /></Link>
        </div>
        {annonces.length ? (
          <div className="a-defile" data-revele>{annonces.slice(0, 12).map((a) => <Carte key={a.id} a={a} favori={favs.has(a.id)} connecte={connecte} />)}</div>
        ) : (
          <p className="a-note">Les premières annonces arrivent. Cherchez votre parfum : on vous prévient dès qu&apos;il est en ligne.</p>
        )}
        {moyenne ? <p className="a-note">En moyenne {moyenne} % moins cher que neuf, au millilitre.</p> : null}
      </section>

      {/* 4. pourquoi c'est sûr */}
      <section className="a-section">
        <h2 className="a-centre" data-revele>Pourquoi acheter ici. <span>Trois promesses, tenues.</span></h2>
        <div className="a-promesses">
          <article data-revele style={{'--r': 0} as React.CSSProperties}><p className="a-gros">6 photos</p><h3>Vérifiée avant d&apos;être en ligne.</h3><p>Code lot, flacon, bague et tige, niveau, et une photo avec le pseudo du vendeur. L&apos;équipe contrôle chaque annonce.</p><Link className="a-lien" href="/verification">Nos chiffres <Fleche /></Link></article>
          <article data-revele style={{'--r': 1} as React.CSSProperties}><p className="a-gros">7 jours</p><h3>Votre argent reste bloqué.</h3><p>Le vendeur n&apos;est payé qu&apos;une fois que vous avez vérifié le flacon. Pas conforme à l&apos;annonce&nbsp;? Remboursé.</p><Link className="a-lien" href="/comment-ca-marche">Comment ça marche <Fleche /></Link></article>
          <article data-revele style={{'--r': 2} as React.CSSProperties}><p className="a-gros">6 mois</p><h3>Un faux&nbsp;? Remboursé.</h3><p>Si un parfum s&apos;avère être une contrefaçon, Respray vous rembourse tout, jusqu&apos;à six mois après la commande.</p><Link className="a-lien" href="/cgu#garantie">La garantie <Fleche /></Link></article>
        </div>
      </section>

      {/* 5. une annonce, point par point (l'exemple qui avance seul) */}
      <div className="a-bloc a-gris"><Anatomie /></div>

      {/* 6. le guide de réception, à cocher */}
      <div className="a-bloc"><Reception /></div>

      {/* 7. vendre */}
      <section className="a-vendre-section">
        <div className="a-vendre-texte" data-revele>
          <p className="a-sur">Vendre</p>
          <h2>Il dort dans un placard. <span>Vendez-le en six photos.</span></h2>
          <p className="a-sous">Mise en ligne gratuite. 5 % de commission à la vente, 0 % à vie pour les vendeurs fondateurs. L&apos;étiquette d&apos;envoi est prépayée.</p>
          <div className="a-actions-hero"><Link className="a-bouton" href="/vendre">Vendre un parfum</Link><Link className="a-lien" href="/placard">Estimer mon placard <Fleche /></Link></div>
        </div>
        <div className="a-vendre-visuel" aria-hidden="true"><img src={demo('vendre.webp')} alt="" width={600} height={800} loading="lazy" /></div>
      </section>

      {/* 8. le marché inversé */}
      <section className="a-section">
        <div className="a-tete" data-revele>
          <h2>Ce que les gens cherchent. <span>{total ? `${total} personne${total > 1 ? 's attendent' : ' attend'} un parfum.` : 'Dites-nous le vôtre.'}</span></h2>
          {recherches.length ? <Link className="a-lien" href="/recherches">Toutes les recherches <Fleche /></Link> : null}
        </div>
        {recherches.length ? (
          <ul className="a-recherches" data-revele>
            {recherches.slice(0, 4).map((g) => (
              <li key={g.cle}><span className="a-recherches-n">{g.n}</span><span className="a-recherches-nom"><strong>{g.lien ? g.nom : `« ${g.nom} »`}</strong><small>{[g.maison, g.conc].filter(Boolean).join(' · ') || 'toutes concentrations'}</small></span><Link className="a-lien" href={g.vendre}>Je l&apos;ai <Fleche /></Link></li>
            ))}
          </ul>
        ) : null}
        <div className="a-dites" data-revele><DitesLe id="a-dites" /></div>
      </section>

      {/* 9. le placard, la cote, nos chiffres, les guides */}
      <section className="a-section a-gris">
        <h2 className="a-centre a-tuiles-titre" data-revele>Tout pour bien acheter. <span>Et bien vendre.</span></h2>
        <div className="a-tuiles">
          <Link className="a-tuile" href="/placard" data-revele><p className="a-sur">Le placard</p><h3>Combien valent vos parfums&nbsp;?</h3><p>Ajoutez ceux que vous avez, même entamés : on estime chacun d&apos;après la cote.</p><span className="a-lien">Estimer <Fleche /></span></Link>
          <Link className="a-tuile" href="/cote" data-revele><p className="a-sur">La cote</p><h3>Le juste prix, au millilitre.</h3><p>Ce que valent les parfums d&apos;occasion, d&apos;après les annonces vérifiées.</p><span className="a-lien">Voir la cote <Fleche /></span></Link>
          <Link className="a-tuile" href="/verification" data-revele><p className="a-sur">Nos chiffres</p><h3>{chiffres ? <>{chiffres.pub} publiée{chiffres.pub > 1 ? 's' : ''}, {chiffres.ref} refusée{chiffres.ref > 1 ? 's' : ''}, ces 30 derniers jours.</> : 'Ce qu\'on publie, ce qu\'on refuse.'}</h3><p>Nos chiffres de vérification sont publics, raisons des refus comprises.</p><span className="a-lien">Voir les chiffres <Fleche /></span></Link>
          <Link className="a-tuile" href="/guides" data-revele><p className="a-sur">Les guides</p><h3>Tout savoir avant d&apos;acheter ou de vendre.</h3><p>Reconnaître un faux, conserver un parfum, l&apos;estimer, le photographier, l&apos;emballer.</p><span className="a-lien">Lire les guides <Fleche /></span></Link>
        </div>
      </section>

      <section className="a-section a-avis" data-revele><BlocTrustpilot /></section>
    </div>
  );
}
