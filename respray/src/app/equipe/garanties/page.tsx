import Link from 'next/link';
import {desc, inArray} from 'drizzle-orm';
import {db, schema} from '@/db';
import {eur} from '@/lib/regles';
import {ADRESSE_RETOUR} from '@/lib/garanties';
import {garantieRetour, garantieRecue, garantieRembourser, garantieRefuser} from '@/app/actions/garanties';

export const metadata = {title: 'Garanties'};
export const dynamic = 'force-dynamic';

const court = new Intl.DateTimeFormat('fr-FR', {day: 'numeric', month: 'short', year: 'numeric'});
const ETATS = {ouverte: 'Nouvelle', retour: 'Flacon attendu', recue: 'Flacon reçu', remboursee: 'Remboursée', refusee: 'Refusée'} as const;

/* La garantie contre les contrefaçons, côté équipe : demander le flacon, le recevoir, le comparer aux photos vérifiées
   de l'annonce (code lot, niveau, détails), puis rembourser (et fermer le compte du vendeur) ou refuser, avec la raison. */
export default async function Garanties() {
  const liste = await db.select().from(schema.garanties).orderBy(desc(schema.garanties.creeLe)).limit(200);
  const commandes = liste.length ? await db.select().from(schema.commandes).where(inArray(schema.commandes.id, liste.map((g) => g.commandeId))) : [];
  const annonces = commandes.length ? await db.select().from(schema.annonces).where(inArray(schema.annonces.id, commandes.map((c) => c.annonceId))) : [];
  const membres = commandes.length ? await db.select().from(schema.membres).where(inArray(schema.membres.id, commandes.flatMap((c) => [c.acheteurId, c.vendeurId]))) : [];
  const photos = annonces.length ? await db.select().from(schema.photos).where(inArray(schema.photos.annonceId, annonces.map((a) => a.id))) : [];
  const adresse = ADRESSE_RETOUR();
  return (
    <>
      <div className="bo-tete"><div><p className="surtitre">Faux = remboursé</p><h1 className="bo-titre">Garanties</h1></div></div>
      <p className="aide">L&apos;acheteur signale une contrefaçon jusqu&apos;à 6 mois après la confirmation. On demande le flacon, on le compare aux photos vérifiées de l&apos;annonce (même code lot, niveau cohérent), puis on décide. Rembourser rembourse tout ce que l&apos;acheteur a payé, reprend le versement du vendeur si son solde le permet, ferme son compte et retire ses annonces.</p>
      {!adresse ? <p className="p-alerte">Aucune adresse de retour configurée (ADRESSE_RETOUR) : indiquez-la dans le message à l&apos;acheteur.</p> : null}
      {liste.length ? liste.map((g) => {
        const c = commandes.find((x) => x.id === g.commandeId);
        const a = annonces.find((x) => x.id === c?.annonceId);
        const ach = membres.find((x) => x.id === c?.acheteurId);
        const ven = membres.find((x) => x.id === c?.vendeurId);
        if (!c || !a) return null;
        const finie = g.statut === 'remboursee' || g.statut === 'refusee';
        return (
          <article key={g.id} className="bo-carte litige">
            <p><strong>Commande {c.id} · {a.maisonNom} {a.parfumNom}</strong> ({eur(c.total)} payés) · @{ach?.pseudo} contre @{ven?.pseudo}{ven?.identite === 'verifiee' ? ' (identité vérifiée)' : ' (identité NON vérifiée)'} · signalé le {court.format(g.creeLe)} · <strong>{ETATS[g.statut]}</strong></p>
            <p>« {g.texte} »</p>
            {g.reponse ? <p className="aide">Notre réponse : {g.reponse}</p> : null}
            <div className="litige-photos">{photos.filter((p) => p.annonceId === a.id).map((p) => <a key={p.id} href={`/photos/${p.fichier}`} target="_blank" rel="noopener"><img src={`/photos/${p.fichier}`} alt={p.vue} /></a>)}</div>
            <p className="aide">Code lot déclaré : {a.lot || 'illisible'} · niveau à la vente : {a.niveau} % · <Link className="lien-souligne" href={`/messages/${a.id}?avec=${c.acheteurId}`}>Échanges</Link> · <Link className="lien-souligne" href={`/commandes/${c.id}`}>Commande</Link></p>
            {g.statut === 'ouverte' ? (
              <form action={garantieRetour} className="litige-form">
                <input type="hidden" name="id" value={g.id} />
                <label htmlFor={`r${g.id}`}>Instructions de retour, envoyées à l&apos;acheteur</label>
                <textarea id={`r${g.id}`} name="message" className="champ" rows={3} required defaultValue={`Envoyez le flacon, bien protégé, à : ${adresse || '[adresse de retour]'}. Gardez le reçu de dépôt : les frais d'envoi vous seront remboursés.`} />
                <button className="btn btn-noir" type="submit">Demander le flacon</button>
              </form>
            ) : null}
            {g.statut === 'retour' ? <form action={garantieRecue}><input type="hidden" name="id" value={g.id} /><button className="btn" type="submit">Flacon reçu</button></form> : null}
            {!finie ? (
              <form action={garantieRembourser} className="litige-form">
                <input type="hidden" name="id" value={g.id} />
                <label htmlFor={`d${g.id}`}>La décision, telle qu&apos;elle sera envoyée</label>
                <textarea id={`d${g.id}`} name="decision" className="champ" rows={2} required placeholder="ex. Le flacon reçu est une contrefaçon : code lot absent des registres de la marque, bague différente de la photo vérifiée." />
                <div className="boutons">
                  {g.statut !== 'ouverte' ? <button className="btn btn-noir" type="submit">C&apos;est un faux : rembourser {eur(c.total)}</button> : null}
                  <button className="btn" type="submit" formAction={garantieRefuser}>Refuser</button>
                </div>
                {g.statut === 'ouverte' ? <p className="aide">Le remboursement n&apos;est possible qu&apos;une fois le flacon demandé.</p> : null}
              </form>
            ) : null}
          </article>
        );
      }) : <p className="aide">Aucune demande pour l&apos;instant.</p>}
    </>
  );
}
