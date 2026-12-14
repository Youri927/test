import Link from 'next/link';
import {asc, eq} from 'drizzle-orm';
import {db, schema} from '@/db';
import {moi} from '@/lib/auth';
import {estimer} from '@/lib/cote';
import {prixAuMl} from '@/lib/marche';
import {eur, eur2, netVendeur} from '@/lib/regles';
import {demandeActive, demandePour, totalLivre} from '@/lib/alertes';
import {retirerDuPlacard} from '@/app/actions/marche';
import {FormPlacard, Partager} from '@/components/Placard';

export const metadata = {
  title: 'Combien vaut votre placard ?',
  description: 'Ajoutez les parfums que vous possédez : Respray estime ce qu\'ils valent d\'occasion, d\'après la cote. Vendez ensuite celui que vous voulez, en un geste.',
};
export const dynamic = 'force-dynamic';

/* Le placard : ce qu'on possède, ce que ça vaut. L'argent qui dort devient visible ; chaque flacon se vend ensuite en
   un geste, le formulaire déjà rempli. */
export default async function Placard({searchParams}: {searchParams: Promise<{propose?: string}>}) {
  const q = await searchParams;
  const m = await moi();
  if (!m) {
    return (
      <div className="env page placard-accueil">
        <p className="surtitre">Le placard</p>
        <h1 className="titre-page">Combien valent les parfums qui dorment dans votre placard ?</h1>
        <p className="chapo">Ajoutez ceux que vous avez, avec ce qu'il en reste. Respray estime leur valeur d'occasion d'après la cote, flacon par flacon. Vous gardez ceux que vous aimez ; les autres se vendent en un geste.</p>
        <div className="boutons"><Link className="btn btn-noir btn-large" href="/inscription?retour=/placard">Estimer mon placard</Link><Link className="btn btn-large" href="/connexion?retour=/placard">J'ai déjà un compte</Link></div>
        <p className="aide">Gratuit. Rien n'est mis en vente sans que vous le demandiez.</p>
      </div>
    );
  }
  const items = await db.select({x: schema.placard, p: schema.parfums, maison: schema.maisons.nom}).from(schema.placard).innerJoin(schema.parfums, eq(schema.placard.parfumId, schema.parfums.id)).innerJoin(schema.maisons, eq(schema.parfums.maisonId, schema.maisons.id)).where(eq(schema.placard.membreId, m.id)).orderBy(asc(schema.placard.creeLe));
  const ids = [...new Set(items.map((i) => i.p.id))];
  const [occ, actives] = await Promise.all([prixAuMl(ids), demandeActive()]);
  // pour chaque flacon : sa cote, le prix conseillé (le milieu de la cote), et la demande réelle qui lui correspond
  // (bonne variante, assez de parfum, et combien dans leur budget à ce prix) ; on ne compte pas ses propres envies
  const estimes = items.map((i) => {
    const etat = i.x.niveau >= 100 ? ('neuf' as const) : ('entame' as const);
    const cote = estimer({formats: i.p.formats, ml: i.x.ml, niveau: i.x.niveau, etat, occMl: occ[i.p.id]});
    const flacon = {parfumId: i.p.id, parfumNom: i.p.nom, maisonNom: i.maison, conc: i.p.conc, ml: i.x.ml, niveau: i.x.niveau, etat, prix: cote?.milieu ?? 0, details: {format: 'flacon'}};
    const d = demandePour(actives, flacon, m.id);
    return {...i, cote, d, livre: cote ? totalLivre(flacon) : null};
  });
  const total = estimes.reduce((s, i) => s + (i.cote?.milieu ?? 0), 0);
  const estimables = estimes.filter((i) => i.cote).length;
  const sansCote = estimes.length - estimables;
  const site = process.env.SITE_URL || 'https://respray.fr';
  return (
    <div className="env page">
      <p className="surtitre">Mon placard</p>
      {items.length ? (
        <div className="placard-total">
          {estimables ? (
            <>
              <p>Votre placard vaut environ</p>
              <strong>{eur(total)}</strong>
              <p className="aide">{estimables} flacon{estimables > 1 ? 's' : ''} estimé{estimables > 1 ? 's' : ''} d'après la cote Respray{sansCote ? `, ${sansCote} pas encore coté${sansCote > 1 ? 's' : ''}` : ''}. C'est ce que vous toucheriez en {estimables > 1 ? 'les' : 'le'} vendant ici : 5 % de commission seulement.</p>
              <div className="boutons"><Partager texte={`Mon placard de parfums vaut ${eur(total)} d'occasion. Et le vôtre ?`} url={`${site}/placard`} /></div>
            </>
          ) : (
            <>
              <p>Votre placard</p>
              <strong>{items.length} flacon{items.length > 1 ? 's' : ''}</strong>
              <p className="aide">Pas encore de cote pour {items.length > 1 ? 'ces parfums' : 'ce parfum'} : elle arrive dès que l'équipe a son prix neuf, ou dès que trois annonces sont publiées.</p>
            </>
          )}
        </div>
      ) : (
        <>
          <h1 className="titre-page">Combien vaut votre placard ?</h1>
          <p className="chapo">Ajoutez les parfums que vous avez, même entamés. On estime chacun d'après la cote, et le total s'affiche ici.</p>
        </>
      )}
      <section className="section">
        <h2 className="h2">Ajouter un flacon</h2>
        {q.propose ? <p className="envie-ok" role="status">✓ Merci : l&apos;équipe ajoute ce parfum au catalogue. Vous pourrez ensuite le mettre dans votre placard.</p> : null}
        <FormPlacard key={items.length} />
      </section>
      {estimes.length ? (
        <section className="section">
          <h2 className="h2">Vos flacons</h2>
          <ul className="placard-liste">
            {estimes.map(({x, p, maison, cote, d, livre}) => (
              <li key={x.id} className={d.personnes ? 'placard-demande-li' : undefined}>
                <div className="placard-nom"><strong>{p.nom}</strong><small>{maison} · {x.ml} ml · {x.niveau >= 100 ? 'neuf' : `reste ~${x.niveau} %`}</small></div>
                <div className="placard-valeur">{cote ? <><strong>{eur(cote.milieu)}</strong><small>{eur(cote.bas)} à {eur(cote.haut)}</small></> : <small>Pas encore de cote</small>}</div>
                <div className="placard-actions">
                  {d.personnes ? null : <Link className="btn btn-noir btn-petit" href={`/vendre?parfum=${p.id}&ml=${x.ml}&niveau=${x.niveau}${cote ? `&prix=${cote.milieu}` : ''}`}>Le vendre</Link>}
                  <form action={retirerDuPlacard}><input type="hidden" name="id" value={x.id} /><button className="lien-bouton" type="submit">Retirer</button></form>
                </div>
                {/* le marché inversé : des gens cherchent déjà ce flacon */}
                {d.personnes ? (
                  <div className="placard-demande">
                    <p className="placard-demande-titre"><strong>{d.personnes} personne{d.personnes > 1 ? 's cherchent' : ' cherche'} votre flacon</strong>{cote ? <span>{d.dansBudget === d.personnes ? (d.personnes > 1 ? 'toutes dans leur budget au prix conseillé' : 'dans son budget au prix conseillé') : `${d.dansBudget} dans leur budget au prix conseillé`}</span> : null}</p>
                    {cote ? (
                      <dl className="placard-demande-prix">
                        <div><dt>Prix conseillé</dt><dd>{eur(cote.milieu)}</dd></div>
                        <div><dt>Vous recevrez</dt><dd>{eur2(netVendeur(cote.milieu, m.fondateur))}</dd></div>
                        <div><dt>L&apos;acheteur paie, livré</dt><dd>{eur2(livre!)}</dd></div>
                      </dl>
                    ) : null}
                    <Link className="btn btn-noir" href={`/vendre?parfum=${p.id}&ml=${x.ml}&niveau=${x.niveau}${cote ? `&prix=${cote.milieu}` : ''}`}>Mettre en vente</Link>
                    <small className="aide">Elles seront prévenues dès que votre annonce est vérifiée. Une alerte n&apos;engage personne à acheter ; vous restez libre de votre prix.</small>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="aide"><Link className="lien-souligne" href="/recherches">Voir tous les parfums recherchés en ce moment</Link></p>
          <p className="aide">La cote suit les annonces de chaque parfum sur Respray quand il y en a au moins 3 ; sinon, elle part du prix neuf indicatif, de l'état et de ce qu'il reste. <Link className="lien-souligne" href="/cote">Voir la cote de tous les parfums</Link></p>
        </section>
      ) : null}
    </div>
  );
}
