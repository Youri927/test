import Link from 'next/link';
import type {Recherche} from '@/lib/recherches';

/* « Dites-nous ce que vous cherchez » : un champ, qui mène à la recherche ; sans résultat, le visiteur y crée son
   alerte (avec ou sans compte). C'est ce qui remplit le marché inversé. */
export function DitesLe({id = 'dites'}: {id?: string}) {
  return (
    <form className="dites-le" action="/parfums" role="search">
      <label className="vh" htmlFor={id}>Le parfum que vous cherchez</label>
      <input id={id} name="q" className="champ" placeholder="Le parfum que vous cherchez…" autoComplete="off" required />
      <button className="btn btn-noir" type="submit">Me prévenir</button>
    </form>
  );
}

/* le bloc du marché inversé (accueil) : les parfums les plus attendus, et les deux portes : vendre, ou dire ce qu'on cherche */
export function BlocRecherches({lignes, total}: {lignes: Recherche[]; total: number}) {
  return (
    <section className="env section bloc-recherches" data-revele>
      <div className="bloc-recherches-tete">
        <div>
          <p className="surtitre">Le marché inversé</p>
          <h2 className="grand-titre">{lignes.length ? 'Ce que les gens cherchent en ce moment' : 'Vous cherchez un parfum précis ?'}</h2>
          <p className="aide">{lignes.length ? `${total} personne${total > 1 ? 's attendent' : ' attend'} un parfum sur Respray. Vous l'avez dans votre placard ? Elles sont prévenues dès que votre annonce est vérifiée.` : 'Dites-le : on vous prévient par e-mail dès qu\'une annonce vérifiée arrive. Sans compte. Et les vendeurs voient ce qui est attendu.'}</p>
        </div>
        {lignes.length ? <Link className="lien-souligne" href="/recherches">Voir toutes les recherches</Link> : null}
      </div>
      {lignes.length ? (
        <ul className="bloc-recherches-liste">
          {lignes.slice(0, 3).map((g) => (
            <li key={g.cle}>
              <div className="recherches-n"><b>{g.n}</b><small>personne{g.n > 1 ? 's' : ''}</small></div>
              <div className="recherches-nom"><strong>{g.lien ? g.nom : `« ${g.nom} »`}</strong><small>{[g.maison, g.conc].filter(Boolean).join(' · ') || 'toutes concentrations'}</small></div>
              <Link className="btn btn-noir btn-petit" href={g.vendre}>Je l&apos;ai : le vendre</Link>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="bloc-recherches-dites">
        <p><strong>{lignes.length ? 'Vous cherchez autre chose ?' : 'Le parfum que vous voulez'}</strong></p>
        <DitesLe />
      </div>
    </section>
  );
}
