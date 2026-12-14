import Link from 'next/link';
import {recherchesEnCours} from '@/lib/recherches';
import {DitesLe} from '@/components/Recherches';
import {eur} from '@/lib/regles';

export const metadata = {
  title: 'Les parfums recherchés en ce moment',
  description: 'Les parfums que les acheteurs attendent sur Respray, en temps réel et anonymement. Vous en avez un ? Vendez-le : ces personnes sont prévenues dès que votre annonce est vérifiée.',
};
export const dynamic = 'force-dynamic';

/* Le marché inversé, côté public : ce que les gens attendent, regroupé et anonyme (lib/recherches). */
export default async function Recherches() {
  const {lignes, total} = await recherchesEnCours();
  return (
    <div className="env page">
      <p className="surtitre">Le marché inversé</p>
      <h1 className="titre-page">Ce que les gens cherchent</h1>
      <p className="chapo">Les parfums attendus en ce moment sur Respray, anonymement. Vous en avez un dans votre placard ? Mettez-le en vente : ces personnes sont prévenues dès que votre annonce est vérifiée.</p>
      {lignes.length ? (
        <>
          <p className="aide">{total} personne{total > 1 ? 's attendent' : ' attend'} un parfum en ce moment. Seules les alertes confirmées et actives comptent (elles durent 30 jours), et chaque personne une seule fois.</p>
          <ul className="recherches-liste">
            {lignes.map((g) => (
              <li key={g.cle}>
                <div className="recherches-nom">
                  {g.lien ? <Link className="lien-souligne" href={g.lien}><strong>{g.nom}</strong></Link> : <strong>« {g.nom} »</strong>}
                  <small>{[g.maison, g.conc || 'toutes concentrations'].filter(Boolean).join(' · ')}</small>
                  <span className="recherches-details">
                    {g.budget ? <>budget médian {eur(g.budget)} livré</> : null}
                    {g.budget && g.mlMin ? ' · ' : null}
                    {g.mlMin ? <>souvent au moins {g.mlMin} ml</> : null}
                  </span>
                </div>
                <div className="recherches-n"><b>{g.n}</b><small>personne{g.n > 1 ? 's' : ''}</small></div>
                <div className="recherches-actions">
                  <Link className="btn btn-noir btn-petit" href={g.vendre}>Je l&apos;ai : le vendre</Link>
                  <Link className="lien-souligne" href={g.lien ?? `/parfums?q=${encodeURIComponent(g.recherche)}`}>Moi aussi, je le cherche</Link>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="bientot">
          <h3>Les premières recherches arrivent.</h3>
          <p className="aide">Vous cherchez un parfum ? Dites-le : on vous prévient par e-mail dès qu&apos;une annonce vérifiée arrive, sans compte.</p>
          <DitesLe />
        </div>
      )}
      <p className="aide recherches-note">Une alerte n&apos;engage personne à acheter. Ces chiffres sont calculés en direct, sans retouche.</p>
    </div>
  );
}
