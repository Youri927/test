import 'server-only';
/* L'identité des vendeurs, vérifiée par Stripe dans le cadre de Stripe Connect (le compte qui reçoit les versements) :
   nom, date de naissance et adresse, plus une pièce d'identité (carte, passeport ou titre de séjour) que Stripe
   contrôle et compare à ces informations. Pas de coût à chaque vérification. On peut publier sans l'avoir fait ; elle
   devient obligatoire dès la première vente, avant d'envoyer le colis (ou de remettre le flacon), et avant tout
   versement. Respray ne garde que le résultat (vérifiée ou non, et la date) : la pièce reste chez Stripe. */
import {eq} from 'drizzle-orm';
import {db, schema} from '@/db';
import {lireIdentite, compteParticulier} from '@/lib/connect';
import {notifier} from '@/lib/activite';

export type EtatIdentite = (typeof schema.membres.$inferSelect)['identite'];

/* l'état relu chez Stripe (à chaque visite des pages concernées, après chaque envoi, et dans les tâches) ;
   le vendeur est prévenu quand ça change */
export async function actualiserIdentite(membreId: number): Promise<EtatIdentite> {
  const m = await db.query.membres.findFirst({where: eq(schema.membres.id, membreId)});
  if (!m) return 'aucune';
  if (m.identite === 'verifiee') return m.identite;
  const compte = await compteParticulier(m.stripeCompte).catch(() => null);
  const lu = compte ? await lireIdentite(compte) : null;
  const etat: EtatIdentite = lu?.etat ?? 'aucune';
  if (etat !== m.identite) {
    await db.update(schema.membres).set({identite: etat, ...(etat === 'verifiee' ? {identiteLe: new Date()} : {})}).where(eq(schema.membres.id, m.id));
    if (etat === 'verifiee') await notifier(m.id, 'vente', 'Votre identité est vérifiée : vous pouvez envoyer vos ventes, et vos annonces portent la mention « identité vérifiée ».', '/compte/versements');
    if (etat === 'a_refaire') await notifier(m.id, 'vente', `Stripe n'a pas pu vérifier votre pièce d'identité${lu?.raison ? ` : ${lu.raison}` : ''}. Envoyez-en une autre (une minute).`, '/compte/versements');
  }
  return etat;
}

/* pour la page : l'état et, s'il faut recommencer, la raison en clair */
export async function identiteDe(membreId: number) {
  const etat = await actualiserIdentite(membreId).catch(() => null);
  const m = await db.query.membres.findFirst({where: eq(schema.membres.id, membreId)});
  const compte = etat === 'a_refaire' ? await compteParticulier(m?.stripeCompte ?? null).catch(() => null) : null;
  const raison = compte ? (await lireIdentite(compte))?.raison ?? '' : '';
  return {etat: etat ?? m?.identite ?? 'aucune', le: m?.identiteLe ?? null, raison};
}
