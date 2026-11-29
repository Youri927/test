import 'server-only';
/* L'identité des vendeurs, vérifiée par Stripe Identity : une pièce d'identité photographiée en direct, et un selfie
   comparé à la photo de la pièce. On peut publier sans l'avoir fait ; elle devient obligatoire dès la première vente,
   avant d'envoyer le colis (ou de remettre le flacon en main propre), et avant tout versement.
   Respray ne garde que le résultat (vérifiée ou non, et la date) et l'identifiant de la session : la pièce, le selfie
   et les informations lues restent chez Stripe, consultables par l'équipe seulement en cas de litige ou de contrefaçon. */
import {eq} from 'drizzle-orm';
import {db, schema} from '@/db';
import {stripe} from '@/lib/stripe';
import type {Membre} from '@/lib/auth';

export type EtatIdentite = (typeof schema.membres.$inferSelect)['identite'];

const site = () => (process.env.SITE_URL?.startsWith('https://') ? process.env.SITE_URL : 'https://respray.fr');

/* une nouvelle session de vérification ; on renvoie l'adresse de la page Stripe où le vendeur la fait */
export async function lancerVerification(m: Membre, retour: string) {
  // une session restée ouverte est abandonnée : son lien n'est utilisable qu'une fois
  if (m.identiteSession) {
    const ancienne = await stripe.identity.verificationSessions.retrieve(m.identiteSession).catch(() => null);
    if (ancienne?.status === 'verified') { await enregistrer(m.id, 'verifiee'); return null; }
    if (ancienne?.status === 'processing') { await enregistrer(m.id, 'en_cours'); return null; }
    if (ancienne?.status === 'requires_input') await stripe.identity.verificationSessions.cancel(ancienne.id).catch(() => null);
  }
  const s = await stripe.identity.verificationSessions.create({
    type: 'document',
    client_reference_id: String(m.id),
    metadata: {membre: String(m.id)},
    options: {document: {allowed_types: ['id_card', 'passport', 'driving_license'], require_live_capture: true, require_matching_selfie: true}},
    return_url: `${site()}${retour}`,
  });
  await db.update(schema.membres).set({identiteSession: s.id}).where(eq(schema.membres.id, m.id));
  return s.url;
}

async function enregistrer(membreId: number, etat: EtatIdentite) {
  await db.update(schema.membres).set({identite: etat, ...(etat === 'verifiee' ? {identiteLe: new Date()} : {})}).where(eq(schema.membres.id, membreId));
}

/* l'état relu chez Stripe (au retour de la vérification, à chaque visite, et à chaque événement Stripe) */
export async function actualiserIdentite(membreId: number): Promise<EtatIdentite> {
  const m = await db.query.membres.findFirst({where: eq(schema.membres.id, membreId)});
  if (!m) return 'aucune';
  if (m.identite === 'verifiee' || !m.identiteSession) return m.identite;
  const s = await stripe.identity.verificationSessions.retrieve(m.identiteSession).catch(() => null);
  if (!s) return m.identite;
  const etat: EtatIdentite = s.status === 'verified' ? 'verifiee' : s.status === 'processing' ? 'en_cours' : s.status === 'requires_input' && s.last_error ? 'a_refaire' : s.status === 'canceled' ? 'aucune' : m.identite;
  if (etat !== m.identite) await enregistrer(m.id, etat);
  return etat;
}

/* pour l'équipe et les messages : la raison d'un échec, en clair */
export async function raisonEchec(sessionId: string) {
  const s = await stripe.identity.verificationSessions.retrieve(sessionId).catch(() => null);
  const code = s?.last_error?.code ?? '';
  const RAISONS: Record<string, string> = {
    document_expired: 'la pièce d\'identité est expirée',
    document_unverified_other: 'la pièce d\'identité n\'a pas pu être vérifiée',
    document_type_not_supported: 'ce type de pièce n\'est pas accepté',
    selfie_document_missing_photo: 'la photo de la pièce n\'est pas lisible',
    selfie_face_mismatch: 'le selfie ne correspond pas à la photo de la pièce',
    selfie_manipulated: 'le selfie n\'a pas pu être validé',
    selfie_unverified_other: 'le selfie n\'a pas pu être vérifié',
    consent_declined: 'la vérification a été refusée',
    under_supported_age: 'il faut avoir 18 ans',
  };
  return RAISONS[code] ?? (code ? 'la vérification n\'a pas abouti' : '');
}
