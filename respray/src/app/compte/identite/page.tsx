import Link from 'next/link';
import {exigerMembre} from '@/lib/auth';
import {actualiserIdentite, raisonEchec} from '@/lib/identite';
import {verifierIdentite} from '@/app/actions/identite';
import {BoutonEnvoi} from '@/components/BoutonEnvoi';

export const metadata = {title: 'Vérifier mon identité'};
export const dynamic = 'force-dynamic';

const jour = new Intl.DateTimeFormat('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'});

/* La vérification d'identité du vendeur : facultative pour publier, obligatoire dès la première vente (avant l'envoi
   et avant le versement). Elle se fait chez Stripe : pièce d'identité et selfie, en deux minutes. */
export default async function Identite({searchParams}: {searchParams: Promise<{retour?: string; erreur?: string}>}) {
  const q = await searchParams;
  const m = await exigerMembre('/compte/identite');
  const etat = await actualiserIdentite(m.id).catch(() => m.identite);
  const raison = etat === 'a_refaire' && m.identiteSession ? await raisonEchec(m.identiteSession) : '';
  const retour = q.retour && q.retour.startsWith('/') && !q.retour.startsWith('//') && q.retour !== '/compte/identite' ? q.retour : null;
  return (
    <div className="env page page-etroite">
      <nav className="fil" aria-label="Fil d'Ariane"><Link href="/compte">Mon compte</Link><span aria-hidden="true">›</span><span>Identité</span></nav>
      <h1 className="titre-page">Vérifier mon identité</h1>
      <p className="chapo">Sur Respray, chaque vendeur fait vérifier son identité avant d&apos;envoyer son premier flacon. C&apos;est ce qui permet la garantie Respray : si un parfum vendu ici s&apos;avère faux, on sait qui l&apos;a vendu.</p>
      {q.erreur ? <p className="erreur" role="alert">La vérification n&apos;a pas pu démarrer. Réessayez dans un instant ; si ça continue, écrivez-nous.</p> : null}
      {etat === 'verifiee' ? (
        <section className="action-bloc">
          <h2 className="h2">✓ Identité vérifiée</h2>
          <p>Vérifiée {m.identiteLe ? `le ${jour.format(m.identiteLe)}` : ''}. Vos annonces portent la mention « identité vérifiée ».</p>
          {retour ? <Link className="btn btn-noir" href={retour}>Continuer</Link> : null}
        </section>
      ) : etat === 'en_cours' ? (
        <section className="action-bloc">
          <h2 className="h2">Vérification en cours</h2>
          <p>Stripe vérifie votre pièce et votre selfie : c&apos;est en général l&apos;affaire de quelques minutes. Vous serez prévenu dès que c&apos;est fait.</p>
          <Link className="btn" href={`/compte/identite${retour ? `?retour=${encodeURIComponent(retour)}` : ''}`}>Actualiser</Link>
        </section>
      ) : (
        <section className="action-bloc">
          <h2 className="h2">{etat === 'a_refaire' ? 'Il faut recommencer' : 'Deux minutes, une seule fois'}</h2>
          {etat === 'a_refaire' ? <p className="erreur" role="alert">La vérification n&apos;a pas abouti{raison ? ` : ${raison}` : ''}. Recommencez avec une pièce valide, bien éclairée, sans reflet.</p> : null}
          <ol className="etapes-simples">
            <li>Prenez en photo votre carte d&apos;identité, votre passeport ou votre permis de conduire.</li>
            <li>Prenez un selfie : il est comparé à la photo de la pièce.</li>
            <li>C&apos;est tout. Vous pouvez le faire sur ordinateur : un QR code passe la main à votre téléphone.</li>
          </ol>
          <form action={verifierIdentite}>
            <input type="hidden" name="retour" value={retour ?? '/compte/identite'} />
            <BoutonEnvoi className="btn btn-noir btn-large" enCours="Ouverture…">Vérifier mon identité</BoutonEnvoi>
          </form>
          <p className="aide">La vérification est faite par Stripe, notre prestataire de paiement. Respray ne reçoit ni votre pièce ni votre selfie : seulement le résultat. Vous pouvez publier vos annonces sans attendre ; la vérification devient obligatoire dès votre première vente, avant l&apos;envoi du colis.</p>
        </section>
      )}
    </div>
  );
}
