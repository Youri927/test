import Link from 'next/link';
import {parJeton, etatDe, libelle} from '@/lib/alertes';
import {confirmer, annuler, prolonger} from '@/app/actions/alertes';
import {criteres} from '@/lib/alertes';

const jour = new Intl.DateTimeFormat('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'});

export const metadata = {title: 'Votre alerte', robots: {index: false, follow: false}};
export const dynamic = 'force-dynamic';

/* La page du lien reçu par e-mail : activer l'alerte (un clic, pour qu'un antivirus qui ouvre les liens ne l'active
   pas à votre place), ou l'annuler. Elle ne montre jamais l'adresse e-mail : seulement ce qui est recherché. */
export default async function Alerte({searchParams}: {searchParams: Promise<{jeton?: string; fait?: string}>}) {
  const {jeton = '', fait} = await searchParams;
  if (fait === 'annulee') {
    return (
      <div className="env page page-etroite">
        <h1 className="titre-page">Alerte annulée</h1>
        <p className="chapo">Vous ne recevrez aucun e-mail pour cette recherche. Votre adresse est retirée de l'alerte, et le journal d'envoi qui la mentionne est effacé sous 48 h.</p>
        <Link className="btn btn-noir" href="/parfums">Voir les parfums</Link>
      </div>
    );
  }
  const e = await parJeton(jeton);
  if (!e || e.membreId) {
    return (
      <div className="env page page-etroite">
        <h1 className="titre-page">Ce lien n&apos;est plus valable</h1>
        <p className="chapo">L&apos;alerte a peut-être été annulée, ou le lien a été remplacé par un plus récent : utilisez le dernier e-mail reçu.</p>
        <Link className="btn btn-noir" href="/parfums">Chercher un parfum</Link>
      </div>
    );
  }
  const etat = etatDe(e);
  const quoi = await libelle(e);
  return (
    <div className="env page page-etroite">
      <p className="surtitre">Alerte Respray</p>
      <h1 className="titre-page">« {quoi} »</h1>
      {criteres(e) ? <p className="chapo">{criteres(e)}</p> : null}
      {etat === 'attente' ? (
        <section className="action-bloc">
          <h2 className="h2">Activer l&apos;alerte</h2>
          <p>Vous recevrez <strong>un seul e-mail</strong>, dès qu&apos;une annonce vérifiée correspondante est publiée. Pas de compte, pas de newsletter.</p>
          <form action={confirmer}><input type="hidden" name="jeton" value={jeton} /><button className="btn btn-noir btn-large" type="submit">Activer l&apos;alerte</button></form>
        </section>
      ) : etat === 'active' ? (
        <section className="action-bloc">
          <h2 className="h2">{fait === 'confirmee' ? '✓ Alerte activée' : fait === 'prolongee' ? '✓ Alerte prolongée' : 'Votre alerte est active'}</h2>
          <p>On vous écrit une seule fois, dès qu&apos;une annonce vérifiée correspondante est publiée. Ensuite, l&apos;alerte s&apos;arrête d&apos;elle-même.{e.expireLe ? <> Sans annonce, elle se termine le <strong>{jour.format(e.expireLe)}</strong> : on vous préviendra quelques jours avant.</> : null}</p>
          <form action={prolonger}><input type="hidden" name="jeton" value={jeton} /><button className="btn btn-petit" type="submit">Prolonger de 30 jours</button></form>
        </section>
      ) : etat === 'terminee' ? (
        <section className="action-bloc">
          <h2 className="h2">Alerte terminée</h2>
          <p>Ses 30 jours sont passés sans annonce correspondante. Vous la voulez encore ?</p>
          <form action={prolonger}><input type="hidden" name="jeton" value={jeton} /><button className="btn btn-noir btn-large" type="submit">Relancer pour 30 jours</button></form>
        </section>
      ) : etat === 'envoyee' ? (
        <section className="action-bloc">
          <h2 className="h2">Alerte terminée</h2>
          <p>L&apos;e-mail est parti : une annonce correspondante a été publiée.{e.annonceId ? <> <Link className="lien-souligne" href={`/annonces/${e.annonceId}`}>Voir l&apos;annonce</Link></> : null}</p>
        </section>
      ) : (
        <section className="action-bloc">
          <h2 className="h2">Ce lien a expiré</h2>
          <p>L&apos;alerte n&apos;a pas été confirmée dans les 7 jours. Refaites la demande depuis la recherche.</p>
          <Link className="btn btn-noir" href="/parfums">Chercher un parfum</Link>
        </section>
      )}
      {etat === 'attente' || etat === 'active' || etat === 'terminee' ? (
        <form action={annuler} className="alerte-annuler"><input type="hidden" name="jeton" value={jeton} /><button className="lien-bouton" type="submit">Annuler cette alerte</button></form>
      ) : null}
    </div>
  );
}
