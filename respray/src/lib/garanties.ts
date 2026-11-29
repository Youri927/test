import 'server-only';
/* La garantie Respray contre les contrefaçons.
   Après les 7 jours de vérification, l'acheteur qui découvre que son parfum est un faux peut le signaler pendant
   6 mois (à compter de la confirmation de la commande). L'équipe lui demande le flacon, l'examine et le compare aux
   photos de l'annonce (même code lot, niveau cohérent), puis décide :
   - faux : l'acheteur est remboursé par Respray de tout ce qu'il a payé (parfum, protection, livraison) ; Respray se
     retourne contre le vendeur, dont l'identité a été vérifiée (reprise du versement si possible, compte exclu) ;
   - pas un faux, ou pas le flacon de l'annonce : la demande est refusée, avec la raison.
   Chaque étape prévient l'acheteur et laisse une ligne au journal. */
import {and, eq, inArray} from 'drizzle-orm';
import {db, schema} from '@/db';
import {stripe, centimes, cle} from '@/lib/stripe';
import {notifier} from '@/lib/activite';
import {noter} from '@/lib/journal';
import {eur, finGarantie} from '@/lib/regles';
import type {Commande} from '@/lib/commandes';

export type Garantie = typeof schema.garanties.$inferSelect;
const ref = (c: {id: number}) => `commande:${c.id}`;
export const ADRESSE_RETOUR = () => process.env.ADRESSE_RETOUR || '';

/* l'acheteur peut-il signaler un faux pour cette commande ? (commande terminée, dans les 6 mois, pas déjà signalée) */
export async function garantieOuverte(c: Commande) {
  if (!['confirmee', 'versee'].includes(c.statut) || !c.confirmeeLe) return false;
  if (Date.now() > finGarantie(c.confirmeeLe).getTime()) return false;
  const deja = await db.query.garanties.findFirst({where: eq(schema.garanties.commandeId, c.id)});
  return !deja;
}

export async function demandeDe(commandeId: number) {
  return db.query.garanties.findFirst({where: eq(schema.garanties.commandeId, commandeId)});
}

export async function signalerFaux(c: Commande, acheteurId: number, texte: string) {
  if (c.acheteurId !== acheteurId || !(await garantieOuverte(c))) return false;
  await db.insert(schema.garanties).values({commandeId: c.id, acheteurId, texte: texte.slice(0, 3000)});
  await notifier(acheteurId, 'achat', `Votre signalement pour la commande ${c.id} est bien reçu. L'équipe vous répond sous 48 h avec les instructions pour nous envoyer le flacon.`, `/commandes/${c.id}`);
  await noter(acheteurId, 'garantie_ouverte', ref(c), `a signalé une contrefaçon sur la commande ${c.id}`);
  return true;
}

/* l'équipe demande le flacon (avec ses instructions), le reçoit, puis décide */
export async function demanderRetour(g: Garantie, message: string, equipeId: number) {
  if (g.statut !== 'ouverte') return;
  await db.update(schema.garanties).set({statut: 'retour', reponse: message}).where(eq(schema.garanties.id, g.id));
  await notifier(g.acheteurId, 'achat', `Garantie Respray, commande ${g.commandeId} : envoyez-nous le flacon. ${message}`, `/commandes/${g.commandeId}`);
  await noter(equipeId, 'garantie_retour', `commande:${g.commandeId}`, `a demandé le retour du flacon (commande ${g.commandeId})`);
}

export async function flaconRecu(g: Garantie, equipeId: number) {
  if (g.statut !== 'retour') return;
  await db.update(schema.garanties).set({statut: 'recue'}).where(eq(schema.garanties.id, g.id));
  await notifier(g.acheteurId, 'achat', `Garantie Respray, commande ${g.commandeId} : nous avons bien reçu le flacon. L'équipe l'examine et vous répond rapidement.`, `/commandes/${g.commandeId}`);
  await noter(equipeId, 'garantie_recue', `commande:${g.commandeId}`, `a reçu le flacon (commande ${g.commandeId})`);
}

/* faux : Respray rembourse l'acheteur de tout ce qu'il a payé, puis tente de reprendre le versement du vendeur */
export async function rembourserGarantie(g: Garantie, decision: string, equipeId: number) {
  if (!['retour', 'recue'].includes(g.statut)) return;
  const c = await db.query.commandes.findFirst({where: eq(schema.commandes.id, g.commandeId)});
  if (!c?.paiementId) return;
  // au-delà de quelques mois, la banque peut refuser le remboursement sur la carte : l'équipe vire alors l'argent elle-même
  const r = await stripe.refunds.create({payment_intent: c.paiementId, amount: centimes(c.total), metadata: {commande: String(c.id), garantie: String(g.id)}}, {idempotencyKey: cle('garantie', g.id, g.creeLe)}).catch((e) => { console.error('garantie, remboursement', g.id, (e as Error).message); return null; });
  // le versement du vendeur est repris si son solde Stripe le permet ; sinon l'équipe le réclame (identité vérifiée)
  let repris = false;
  if (c.transfertId) repris = !!(await stripe.transfers.createReversal(c.transfertId, {metadata: {garantie: String(g.id)}}, {idempotencyKey: cle('reprise', g.id, g.creeLe)}).catch(() => null));
  await db.update(schema.garanties).set({statut: 'remboursee', reponse: decision, montant: c.total, remboursementId: r?.id ?? null, decideeLe: new Date()}).where(eq(schema.garanties.id, g.id));
  await db.update(schema.commandes).set({statut: 'remboursee', ...(r ? {remboursementId: r.id} : {})}).where(eq(schema.commandes.id, c.id));
  // le vendeur d'un faux est exclu, et ses annonces retirées
  await db.update(schema.membres).set({statut: 'exclu'}).where(eq(schema.membres.id, c.vendeurId));
  await db.update(schema.annonces).set({statut: 'retiree', raison: 'Vendeur exclu : contrefaçon'}).where(and(eq(schema.annonces.vendeurId, c.vendeurId), inArray(schema.annonces.statut, ['attente', 'photo', 'publiee'])));
  await notifier(g.acheteurId, 'achat', r ? `Garantie Respray, commande ${c.id} : vous êtes remboursé de ${eur(c.total)}, tout ce que vous aviez payé. ${decision}` : `Garantie Respray, commande ${c.id} : vous êtes remboursé de ${eur(c.total)}, tout ce que vous aviez payé. Votre carte ne peut plus recevoir ce remboursement : l'équipe vous contacte pour vous le virer. ${decision}`, `/commandes/${c.id}`);
  await notifier(c.vendeurId, 'vente', `Commande ${c.id} : le flacon vendu a été reconnu comme une contrefaçon. L'acheteur est remboursé et votre compte est fermé. ${decision}`, `/commandes/${c.id}`);
  await noter(equipeId, 'garantie_remboursee', ref(c), `contrefaçon reconnue, commande ${c.id} : ${eur(c.total)} ${r ? 'remboursés à l\'acheteur' : 'À VIRER à l\'acheteur (remboursement carte refusé)'}${c.transfertId ? (repris ? ', versement repris au vendeur' : ', versement NON repris (à réclamer au vendeur)') : ''}. ${decision}`);
}

export async function refuserGarantie(g: Garantie, decision: string, equipeId: number) {
  if (['remboursee', 'refusee'].includes(g.statut)) return;
  await db.update(schema.garanties).set({statut: 'refusee', reponse: decision, decideeLe: new Date()}).where(eq(schema.garanties.id, g.id));
  await notifier(g.acheteurId, 'achat', `Garantie Respray, commande ${g.commandeId} : votre demande n'a pas été acceptée. ${decision}`, `/commandes/${g.commandeId}`);
  await noter(equipeId, 'garantie_refusee', `commande:${g.commandeId}`, `a refusé la garantie (commande ${g.commandeId}) : ${decision}`);
}
