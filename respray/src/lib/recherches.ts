import 'server-only';
/* Le marché inversé, côté public : la demande réelle regroupée par parfum (et variante) ou par recherche libre,
   anonyme. Utilisé par la page « Ce que les gens cherchent », l'accueil et la page Vendre.
   Seulement des envies actives (lib/alertes) ; une recherche libre n'apparaît que si au moins deux personnes l'ont
   faite, et un budget ou une quantité typiques qu'à partir de trois. */
import {demandeActive, lireRecherche, personnes} from '@/lib/alertes';
import {tousLesParfums, lienParfum} from '@/lib/catalogue';
import {normal} from '@/lib/regles';

const mediane = (l: number[]) => { const t = [...l].sort((a, b) => a - b); const m = Math.floor(t.length / 2); return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2; };

export type Recherche = {cle: string; nom: string; maison: string; conc: string; lien: string | null; vendre: string; recherche: string; n: number; budget: number | null; mlMin: number | null};

export async function recherchesEnCours() {
  const [actives, catalogue] = await Promise.all([demandeActive(), tousLesParfums()]);
  const parId = new Map(catalogue.map((x) => [x.p.id, x]));
  const groupes = new Map<string, Omit<Recherche, 'n' | 'budget' | 'mlMin'> & {envies: typeof actives}>();
  for (const e of actives) {
    let g: Omit<Recherche, 'n' | 'budget' | 'mlMin'>;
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
  const lignes: Recherche[] = [...groupes.values()]
    .map(({envies, ...g}) => {
      const budgets = envies.map((e) => e.budget).filter((b): b is number => !!b);
      const mls = envies.map((e) => e.mlMin).filter((m): m is number => !!m);
      return {...g, n: personnes(envies), budget: budgets.length >= 3 ? Math.round(mediane(budgets)) : null, mlMin: mls.length >= 3 ? Math.round(mediane(mls)) : null};
    })
    .filter((g) => g.lien || g.n >= 2) // une recherche libre faite par une seule personne reste privée
    .sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom, 'fr'));
  return {lignes, total: personnes(actives)};
}
