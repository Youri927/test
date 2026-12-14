import Link from 'next/link';
import {demandeActive, lireRecherche, personnes} from '@/lib/alertes';
import {tousLesParfums, lienParfum} from '@/lib/catalogue';
import {eur, normal} from '@/lib/regles';

export const metadata = {
  title: 'Les parfums recherchés en ce moment',
  description: 'Les parfums que les acheteurs attendent sur Respray, en temps réel et anonymement. Vous en avez un ? Vendez-le : ces personnes sont prévenues dès que votre annonce est vérifiée.',
};
export const dynamic = 'force-dynamic';

const mediane = (l: number[]) => { const t = [...l].sort((a, b) => a - b); const m = Math.floor(t.length / 2); return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2; };

/* Le marché inversé, côté public : ce que les gens attendent, regroupé et anonyme. Seulement des envies actives
   (membres, alertes confirmées, pas expirées), une personne comptée une fois. Rien qui permette de savoir qui :
   pas de pseudo, pas d'e-mail ; une recherche libre n'apparaît que si au moins deux personnes l'ont faite, et un
   budget seulement à partir de trois. */
export default async function Recherches() {
  const [actives, catalogue] = await Promise.all([demandeActive(), tousLesParfums()]);
  const parId = new Map(catalogue.map((x) => [x.p.id, x]));
  type Groupe = {cle: string; nom: string; maison: string; conc: string; lien: string | null; vendre: string; recherche: string; envies: typeof actives};
  const groupes = new Map<string, Groupe>();
  for (const e of actives) {
    let g: Omit<Groupe, 'envies'>;
    if (e.parfumId) {
      const c = parId.get(e.parfumId);
      if (!c) continue;
      const conc = e.conc || c.p.conc;
      g = {cle: `p${c.p.id}|${normal(conc)}`, nom: c.p.nom, maison: c.maison, conc, lien: `/parfum/${lienParfum(c.maison, c.p.nom)}`, vendre: `/vendre?parfum=${c.p.id}`, recherche: `${c.maison} ${c.p.nom}`};
    } else {
      const r = lireRecherche(e.texte);
      if (!r.mots.length) continue;
      const conc = e.conc || r.conc;
      g = {cle: `t${[...r.mots].sort().join(' ')}|${normal(conc)}`, nom: e.texte.trim().replace(/\s+/g, ' '), maison: '', conc, lien: null, vendre: '/vendre', recherche: e.texte.trim()};
    }
    const x = groupes.get(g.cle) ?? {...g, envies: []};
    x.envies.push(e);
    groupes.set(g.cle, x);
  }
  const lignes = [...groupes.values()]
    .map((g) => ({...g, n: personnes(g.envies), budgets: g.envies.map((e) => e.budget).filter((b): b is number => !!b), mls: g.envies.map((e) => e.mlMin).filter((m): m is number => !!m)}))
    .filter((g) => g.lien || g.n >= 2) // une recherche libre faite par une seule personne reste privée
    .sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom, 'fr'));
  const total = personnes(actives);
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
                    {g.budgets.length >= 3 ? <>budget médian {eur(Math.round(mediane(g.budgets)))} livré</> : null}
                    {g.budgets.length >= 3 && g.mls.length >= 3 ? ' · ' : null}
                    {g.mls.length >= 3 ? <>souvent au moins {Math.round(mediane(g.mls))} ml</> : null}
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
          <Link className="btn btn-noir" href="/parfums">Chercher un parfum</Link>
        </div>
      )}
      <p className="aide recherches-note">Une alerte n&apos;engage personne à acheter. Ces chiffres sont calculés en direct, sans retouche.</p>
    </div>
  );
}
