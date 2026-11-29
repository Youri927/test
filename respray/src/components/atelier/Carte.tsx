/* Une annonce, en carte, pour la refonte « Vitrine » : la photo en grand, le prix posé dessus dans une étiquette de
   verre, le niveau qui apparaît au survol, la coche « vérifiée ». Mêmes données et même favori que <Carte />. */
import Link from 'next/link';
import type {AnnonceAvecPhotos} from '@/lib/annonces';
import {eur} from '@/lib/regles';
import {remise} from '@/lib/cote';
import {basculerFavori} from '@/app/actions/favoris';

const depuis = (d: Date | null) => {
  if (!d) return '';
  const j = Math.floor((Date.now() - d.getTime()) / 864e5);
  return j < 1 ? 'aujourd\'hui' : j === 1 ? 'hier' : `il y a ${j} j`;
};

export function CarteVitrine({a, favori = false, connecte = false, grande = false}: {a: AnnonceAvecPhotos; favori?: boolean; connecte?: boolean; grande?: boolean}) {
  const r = a.parfum ? remise(a.parfum.formats, a) : null;
  const niveau = a.etat === 'neuf' ? 100 : a.niveau;
  return (
    <article className={`vt-carte${grande ? ' vt-carte-grande' : ''}`} data-revele data-maison={a.maisonNom}>
      <Link className="vt-carte-lien" href={`/annonces/${a.id}`}>
        <div className="vt-carte-photo">
          {a.photos.face ? <img src={`/photos/${a.photos.face}`} alt={`${a.parfumNom}, de face`} loading="lazy" /> : <span className="vt-carte-vide" />}
          <span className="vt-verif"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l7 3v5c0 4.5-3 7.9-7 9-4-1.1-7-4.5-7-9v-5z" /><path d="M8.8 12.2l2.2 2.2 4.3-4.4" /></svg>Vérifiée {depuis(a.publieeLe)}</span>
          <span className="vt-prix">{eur(a.prix)}{r ? <small>−{r.pct} %</small> : null}</span>
          <span className="vt-niveau" aria-label={`Reste environ ${niveau} %`}><i style={{'--n': `${niveau}%`} as React.CSSProperties} /><b>{a.etat === 'neuf' ? 'Neuf' : `${niveau} %`}</b></span>
        </div>
        <div className="vt-carte-texte">
          <span className="vt-maison">{a.maisonNom}</span>
          <span className="vt-nom">{a.parfumNom}</span>
          <span className="vt-meta">{a.ml} ml{a.vendeur.note ? <> · <span className="vt-note">★ {a.vendeur.note.moyenne.toLocaleString('fr-FR')}</span></> : null}{a.vendeur.fondateur ? ' · fondateur' : ''}</span>
        </div>
      </Link>
      {connecte ? (
        <form action={basculerFavori} className="vt-coeur-form">
          <input type="hidden" name="id" value={a.id} />
          <button className="vt-coeur" type="submit" aria-pressed={favori} aria-label={favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
          </button>
        </form>
      ) : null}
    </article>
  );
}
