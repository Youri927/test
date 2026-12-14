import 'server-only';
/* Le cycle d'une commande, et l'argent qui va avec.
   Respray encaisse (Stripe Checkout), garde l'argent pendant l'envoi et les 7 jours de vérification, puis transfère
   au vendeur le prix moins sa commission (Stripe Connect, « separate charges and transfers »). Respray garde la
   commission, la protection, l'envoi et l'assurance. Chaque étape prévient la bonne personne et laisse une ligne au journal. */
import {and, asc, desc, eq, gt, inArray, isNotNull, lt, ne, sql} from 'drizzle-orm';
import {randomInt} from 'crypto';
import {db, schema} from '@/db';
import {stripe, centimes, cle} from '@/lib/stripe';
import {notifier} from '@/lib/activite';
import {noter} from '@/lib/journal';
import {etiquetteSimulee, simule, suivre} from '@/lib/envoi';
import {pretPourVersements, compteInconnu, oublierCompte} from '@/lib/connect';
import {actualiserIdentite} from '@/lib/identite';
import {purgerAlertes, rappelerFins} from '@/lib/alertes';
import {protection, ASSURANCE, SEUIL_ASSURANCE, eur, jourDeVersement, dateVersement} from '@/lib/regles';

/* ce que reçoit le vendeur : le prix, moins la commission enregistrée à la commande */
export const net = (c: {prix: number; commission: number}) => Math.round((c.prix - c.commission) * 100) / 100;

export type Commande = typeof schema.commandes.$inferSelect;
const JOUR = 864e5;
export const DELAI_DEPOT = 5; // jours pour déposer le colis
export const DELAI_VERIF = 7; // jours pour vérifier, après la livraison

/* le prix pour cet acheteur : une offre acceptée (ou un prix proposé par le vendeur) encore valable, le plus bas */
export async function prixPour(a: {id: number; prix: number}, acheteurId: number) {
  const o = await db.select().from(schema.offres).where(and(eq(schema.offres.annonceId, a.id), eq(schema.offres.acheteurId, acheteurId), eq(schema.offres.statut, 'acceptee'), gt(schema.offres.expire, new Date()))).orderBy(asc(schema.offres.montant)).limit(1);
  return o[0] ? {prix: o[0].montant, offreId: o[0].id} : {prix: a.prix, offreId: null};
}

/* parrainage : la protection est offerte sur le premier achat de la personne invitée */
export async function protectionOfferte(m: {id: number; parrainId: number | null}) {
  if (!m.parrainId) return false;
  const deja = await db.$count(schema.commandes, and(eq(schema.commandes.acheteurId, m.id), inArray(schema.commandes.statut, ['payee', 'expediee', 'livree', 'litige', 'confirmee', 'versee'])));
  return deja === 0;
}

/* envoi : le prix de l'envoi pour ce colis (envoiPour), 0 en main propre */
export function montants(prix: number, {offerte, assurance, envoi}: {offerte: boolean; assurance: boolean; envoi: number}) {
  const pr = offerte ? 0 : protection(prix);
  const as = assurance && envoi > 0 && prix >= SEUIL_ASSURANCE ? ASSURANCE : 0;
  return {prix, protection: pr, envoi, assurance: as, total: Math.round((prix + pr + envoi + as) * 100) / 100};
}

const ref = (c: {id: number}) => `commande:${c.id}`;

/* ——— le paiement ——— */

/* après le paiement (le webhook, ou le retour sur le site : le premier arrivé fait le travail) */
export async function synchroniser(commandeId: number) {
  const c = await db.query.commandes.findFirst({where: eq(schema.commandes.id, commandeId)});
  if (!c || c.statut !== 'attente_paiement' || !c.checkoutId) return c;
  const s = await stripe.checkout.sessions.retrieve(c.checkoutId, {expand: ['payment_intent']});
  if (s.payment_status === 'paid') return enregistrerPaiement(c, typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id ?? null);
  if (s.status === 'expired') return annuler(c, 'Paiement non terminé.');
  return c;
}

/* le paiement est fait : on le note (une seule fois), on crée l'étiquette, on prévient tout le monde */
export async function enregistrerPaiement(c: Commande, paymentIntentId: string | null) {
  // une seule fois, même si le webhook et le retour arrivent en même temps
  const [maj] = await db.update(schema.commandes).set({statut: 'payee', payeeLe: new Date()}).where(and(eq(schema.commandes.id, c.id), eq(schema.commandes.statut, 'attente_paiement'))).returning();
  if (!maj) return db.query.commandes.findFirst({where: eq(schema.commandes.id, c.id)});
  const pi = paymentIntentId ? await stripe.paymentIntents.retrieve(paymentIntentId) : null;
  const chargeId = pi ? (typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id) ?? null : null;
  // en simulation, l'étiquette factice tout de suite ; sinon le vendeur la crée en donnant son adresse d'expéditeur
  const etiquette = c.mode === 'relais' && simule() ? etiquetteSimulee() : null;
  const codeRemise = c.mode === 'main' ? String(randomInt(100000, 999999)) : null;
  await db.update(schema.commandes).set({paiementId: pi?.id ?? null, chargeId, etiquette, codeRemise, deposerAvant: new Date(Date.now() + DELAI_DEPOT * JOUR)}).where(eq(schema.commandes.id, c.id));
  await db.update(schema.annonces).set({statut: 'vendue'}).where(eq(schema.annonces.id, c.annonceId));
  if (c.offreId) await db.update(schema.offres).set({statut: 'annulee'}).where(and(eq(schema.offres.annonceId, c.annonceId), ne(schema.offres.id, c.offreId)));
  const a = await db.query.annonces.findFirst({where: eq(schema.annonces.id, c.annonceId)});
  const v = await db.query.membres.findFirst({where: eq(schema.membres.id, c.vendeurId)});
  await notifier(c.vendeurId, 'vente', c.mode === 'relais' ? `Vendu : ${a?.parfumNom}, ${eur(net(c))} pour vous. Imprimez l'étiquette et déposez le colis en point relais sous ${DELAI_DEPOT} jours.` : `Vendu : ${a?.parfumNom}, ${eur(net(c))} pour vous, remise en main propre. Convenez du rendez-vous par message.`, `/commandes/${c.id}`);
  if (v?.identite !== 'verifiee') await notifier(c.vendeurId, 'vente', `Avant d'envoyer ${a?.parfumNom ?? 'le parfum'}, enregistrez vos informations de versement et votre pièce d'identité : deux minutes, une seule fois, obligatoire pour toute première vente. C'est aussi ce qui vous permet d'être payé.`, `/compte/versements?retour=${encodeURIComponent(`/commandes/${c.id}`)}`);
  else if (!v?.versementsOk) await notifier(c.vendeurId, 'vente', `Pour recevoir vos ${eur(net(c))}, vérifiez vos informations de versement.`, '/compte/versements');
  await notifier(c.acheteurId, 'achat', `Paiement reçu pour ${a?.parfumNom}. L'argent reste bloqué jusqu'à ce que vous ayez vérifié le parfum.`, `/commandes/${c.id}`);
  await noter(null, 'commande_payee', ref(c), `commande ${c.id} payée : ${a?.parfumNom}, ${eur(c.total)}`);
  return db.query.commandes.findFirst({where: eq(schema.commandes.id, c.id)});
}

/* une commande qui n'aboutit pas : remboursement s'il y a eu paiement, annonce remise en ligne */
export async function annuler(c: Commande, raison: string) {
  if (['annulee', 'remboursee', 'versee'].includes(c.statut)) return c;
  if (c.paiementId && c.statut !== 'attente_paiement') {
    const r = await stripe.refunds.create({payment_intent: c.paiementId, reason: 'requested_by_customer', metadata: {commande: String(c.id)}}, {idempotencyKey: cle('remboursement', c.id, c.creeLe)});
    await db.update(schema.commandes).set({remboursementId: r.id}).where(eq(schema.commandes.id, c.id));
  } else if (c.checkoutId && c.statut === 'attente_paiement') {
    const s = await stripe.checkout.sessions.retrieve(c.checkoutId);
    if (s.status === 'open') await stripe.checkout.sessions.expire(c.checkoutId);
  }
  await db.update(schema.commandes).set({statut: 'annulee', litige: c.litige ? {...c.litige, decision: raison} : null}).where(eq(schema.commandes.id, c.id));
  await db.update(schema.annonces).set({statut: 'publiee'}).where(and(eq(schema.annonces.id, c.annonceId), inArray(schema.annonces.statut, ['reservee', 'vendue'])));
  if (c.statut !== 'attente_paiement') {
    await notifier(c.acheteurId, 'achat', `Commande ${c.id} annulée : ${raison} Vous êtes remboursé en entier (sous 5 à 10 jours sur votre carte).`, `/commandes/${c.id}`);
    await notifier(c.vendeurId, 'vente', `Commande ${c.id} annulée : ${raison} L'annonce est de nouveau en ligne.`, `/commandes/${c.id}`);
    await noter(null, 'commande_annulee', ref(c), `commande ${c.id} annulée et remboursée : ${raison}`);
  }
  return db.query.commandes.findFirst({where: eq(schema.commandes.id, c.id)});
}

/* ——— l'envoi et la vérification ——— */

export async function deposee(c: Commande) {
  if (c.statut !== 'payee' || c.mode !== 'relais') return;
  await db.update(schema.commandes).set({statut: 'expediee', expedieeLe: new Date()}).where(eq(schema.commandes.id, c.id));
  await notifier(c.acheteurId, 'achat', `Votre colis est parti (suivi ${c.etiquette}). Vous serez prévenu à son arrivée au point relais.`, `/commandes/${c.id}`);
}

export async function livree(c: Commande) {
  if (!['payee', 'expediee'].includes(c.statut)) return;
  const fin = new Date(Date.now() + DELAI_VERIF * JOUR);
  // le suivi Mondial Relay peut signaler l'arrivée sans qu'on ait vu le dépôt : le colis a forcément été déposé
  await db.update(schema.commandes).set({statut: 'livree', expedieeLe: c.expedieeLe ?? new Date(), livreeLe: new Date(), finVerif: fin}).where(eq(schema.commandes.id, c.id));
  await notifier(c.acheteurId, 'achat', `Votre colis est arrivé${c.relais ? ` chez ${c.relais.nom}` : ''}. Vous avez ${DELAI_VERIF} jours pour vérifier le parfum : confirmez, ou signalez un problème.`, `/commandes/${c.id}`);
  await notifier(c.vendeurId, 'vente', `Le colis de la commande ${c.id} est arrivé. L'acheteur a ${DELAI_VERIF} jours pour vérifier ; ensuite, l'argent vous est versé.`, `/commandes/${c.id}`);
}

/* remise en main propre : le vendeur saisit le code que l'acheteur lui montre */
export async function remiseEnMain(c: Commande, code: string) {
  if (c.mode !== 'main' || c.statut !== 'payee' || !c.codeRemise || code.replace(/\D/g, '') !== c.codeRemise) return false;
  await db.update(schema.commandes).set({statut: 'livree', livreeLe: new Date(), finVerif: new Date()}).where(eq(schema.commandes.id, c.id));
  await confirmer({...c, statut: 'livree'}, 'Remise en main propre, code saisi.');
  return true;
}

export async function confirmer(c: Commande, comment: string) {
  if (!['livree', 'litige'].includes(c.statut)) return;
  await db.update(schema.commandes).set({statut: 'confirmee', confirmeeLe: new Date(), litige: c.litige ? {...c.litige, decision: comment} : null}).where(eq(schema.commandes.id, c.id));
  await noter(null, 'commande_confirmee', ref(c), `commande ${c.id} confirmée : ${comment}`);
  const vend = await db.query.membres.findFirst({where: eq(schema.membres.id, c.vendeurId)});
  await notifier(c.acheteurId, 'achat', `Comment s'est passée votre commande avec @${vend?.pseudo} ? Un avis (deux clics) aide les prochains acheteurs, et le vendeur.`, `/commandes/${c.id}#avis`);
  // le versement part le lundi, avec les autres ventes confirmées du vendeur (tâches automatiques)
  await notifier(c.vendeurId, 'vente', `Commande ${c.id} confirmée : ${eur(net(c))} vous seront versés ${dateVersement()}, avec vos autres ventes de la semaine.`, `/commandes/${c.id}`);
  if (jourDeVersement()) await actualiserVersements(c.vendeurId).catch(() => null);
}

export async function ouvrirLitige(c: Commande, raison: string, texte: string) {
  if (c.statut !== 'livree') return;
  await db.update(schema.commandes).set({statut: 'litige', litige: {raison, texte, le: new Date().toISOString()}}).where(eq(schema.commandes.id, c.id));
  await notifier(c.vendeurId, 'vente', `L'acheteur signale un problème sur la commande ${c.id} : ${raison}. L'argent reste bloqué ; l'équipe compare avec vos photos vérifiées et revient vers vous.`, `/commandes/${c.id}`);
  const equipe = await db.select({id: schema.membres.id}).from(schema.membres).where(eq(schema.membres.role, 'equipe'));
  for (const e of equipe) await notifier(e.id, 'litige', `Litige sur la commande ${c.id} : ${raison}`, '/equipe/commandes');
  await noter(null, 'litige_ouvert', ref(c), `litige ouvert sur la commande ${c.id} : ${raison}`);
}

/* l'équipe donne raison à l'acheteur : remboursement intégral, l'annonce est retirée */
export async function rembourserLitige(c: Commande, decision: string, equipeId: number) {
  if (c.statut !== 'litige' || !c.paiementId) return;
  const r = await stripe.refunds.create({payment_intent: c.paiementId, metadata: {commande: String(c.id)}}, {idempotencyKey: cle('remboursement', c.id, c.creeLe)});
  await db.update(schema.commandes).set({statut: 'remboursee', remboursementId: r.id, litige: {...c.litige!, decision}}).where(eq(schema.commandes.id, c.id));
  await db.update(schema.annonces).set({statut: 'retiree', raison: `Litige : ${decision}`}).where(eq(schema.annonces.id, c.annonceId));
  await notifier(c.acheteurId, 'achat', `Litige de la commande ${c.id} : vous êtes remboursé en entier. ${decision}`, `/commandes/${c.id}`);
  await notifier(c.vendeurId, 'vente', `Litige de la commande ${c.id} : l'acheteur est remboursé. ${decision}`, `/commandes/${c.id}`);
  await noter(equipeId, 'litige_rembourse', ref(c), `a remboursé la commande ${c.id} : ${decision}`);
}

/* ——— le versement au vendeur ——— */

export async function verser(c: Commande) {
  if (c.statut !== 'confirmee' || c.transfertId) return c;
  const v = await db.query.membres.findFirst({where: eq(schema.membres.id, c.vendeurId)});
  if (!v?.stripeCompte || !v.versementsOk) return c; // en attente de son IBAN : versé dès qu'il l'a ajouté
  if (v.identite !== 'verifiee') return c; // en attente de la vérification de son identité
  const t = await stripe.transfers.create(
    {amount: centimes(net(c)), currency: 'eur', destination: v.stripeCompte, transfer_group: ref(c), ...(c.chargeId ? {source_transaction: c.chargeId} : {}), metadata: {commande: String(c.id)}},
    {idempotencyKey: cle('versement', c.id, c.creeLe)},
  );
  await db.update(schema.commandes).set({statut: 'versee', transfertId: t.id, verseeLe: new Date()}).where(eq(schema.commandes.id, c.id));
  await notifier(c.vendeurId, 'vente', `${eur(net(c))} versés pour la commande ${c.id}. Ils arrivent sur votre compte bancaire sous quelques jours. Vos obligations fiscales : respray.fr/obligations-fiscales`, `/commandes/${c.id}`);
  await noter(null, 'commande_versee', ref(c), `commande ${c.id} : ${eur(net(c))} versés au vendeur (commission ${eur(c.commission)})`);
  return db.query.commandes.findFirst({where: eq(schema.commandes.id, c.id)});
}

/* l'état des versements d'un vendeur, relu chez Stripe (au retour de l'inscription, puis à chaque visite) */
export async function actualiserVersements(membreId: number) {
  const m = await db.query.membres.findFirst({where: eq(schema.membres.id, membreId)});
  if (!m?.stripeCompte) return false;
  const lu = await pretPourVersements(m.stripeCompte).catch(async (e) => {
    // un compte créé en mode test n'existe pas en live : on l'oublie, le vendeur refera son inscription
    if (compteInconnu(e)) await oublierCompte(m.id);
    return null;
  });
  if (!lu) return false;
  const {ok} = lu;
  if (ok !== m.versementsOk) await db.update(schema.membres).set({versementsOk: ok}).where(eq(schema.membres.id, m.id));
  // les versements partent le lundi seulement : un seul virement par semaine et par vendeur
  if (ok && jourDeVersement()) for (const c of await db.select().from(schema.commandes).where(and(eq(schema.commandes.vendeurId, m.id), eq(schema.commandes.statut, 'confirmee')))) await verser(c);
  return ok;
}

/* ——— les tâches automatiques (cron toutes les 15 minutes, et à chaque visite de l'équipe) ——— */
export async function taches() {
  const maintenant = new Date();
  const fait: string[] = [];
  // paiements abandonnés depuis plus de 40 minutes
  for (const c of await db.select().from(schema.commandes).where(and(eq(schema.commandes.statut, 'attente_paiement'), lt(schema.commandes.creeLe, new Date(Date.now() - 40 * 6e4))))) {
    await synchroniser(c.id).catch(() => null);
    fait.push(`paiement ${c.id} relu`);
  }
  // les alertes sans compte : demandes jamais confirmées (7 jours) et alertes terminées (30 jours) effacées
  const purgees = await purgerAlertes().catch(() => 0);
  if (purgees) fait.push(`${purgees} alerte(s) effacée(s)`);
  const rappels = await rappelerFins().catch(() => 0);
  if (rappels) fait.push(`${rappels} rappel(s) de fin d'envie`);
  // les vendeurs qui attendent la vérification de leur pièce d'identité : relue chez Stripe (ils sont prévenus du résultat)
  const enAttente = await db.selectDistinct({id: schema.commandes.vendeurId}).from(schema.commandes).innerJoin(schema.membres, eq(schema.membres.id, schema.commandes.vendeurId)).where(and(eq(schema.commandes.statut, 'payee'), eq(schema.membres.identite, 'en_cours')));
  for (const v of enAttente) await actualiserIdentite(v.id).catch(() => null);
  // colis pas déposé à temps : annulation et remboursement
  for (const c of await db.select().from(schema.commandes).where(and(eq(schema.commandes.statut, 'payee'), eq(schema.commandes.mode, 'relais'), lt(schema.commandes.deposerAvant, maintenant)))) {
    await annuler(c, `le colis n'a pas été déposé sous ${DELAI_DEPOT} jours.`);
    fait.push(`commande ${c.id} annulée (pas déposée)`);
  }
  // le suivi Mondial Relay des colis en route
  if (!simule()) {
    for (const c of await db.select().from(schema.commandes).where(and(inArray(schema.commandes.statut, ['payee', 'expediee']), eq(schema.commandes.mode, 'relais')))) {
      if (!c.etiquette || c.etiquette === 'EN_COURS') continue;
      const etat = await suivre(c.etiquette).catch(() => null);
      if (etat === 'depose' && c.statut === 'payee') { await deposee(c); fait.push(`commande ${c.id} déposée`); }
      if (etat === 'arrive' || etat === 'retire') { await livree(c); fait.push(`commande ${c.id} arrivée au point relais`); }
      // une anomalie (colis abîmé, perdu, refusé) : notée une seule fois dans le journal de l'équipe
      if (etat === 'anomalie' && !(await db.query.journal.findFirst({where: and(eq(schema.journal.action, 'colis_anomalie'), eq(schema.journal.cible, ref(c)))}))) {
        await noter(null, 'colis_anomalie', ref(c), `commande ${c.id} : anomalie signalée par Mondial Relay sur le colis ${c.etiquette}`);
      }
    }
  }
  // 7 jours sans problème signalé : confirmée, et versée
  for (const c of await db.select().from(schema.commandes).where(and(eq(schema.commandes.statut, 'livree'), lt(schema.commandes.finVerif, maintenant)))) {
    await confirmer(c, `${DELAI_VERIF} jours sans problème signalé.`);
    fait.push(`commande ${c.id} confirmée automatiquement`);
  }
  // le lundi : les ventes confirmées sont versées (et celles des vendeurs qui viennent d'ajouter leur IBAN)
  const vendeurs = await db.selectDistinct({id: schema.commandes.vendeurId}).from(schema.commandes).where(eq(schema.commandes.statut, 'confirmee'));
  for (const v of vendeurs) await actualiserVersements(v.id).catch(() => null);
  return fait;
}

export async function deMembre(membreId: number) {
  const liste = await db
    .select({c: schema.commandes, a: {id: schema.annonces.id, parfumNom: schema.annonces.parfumNom, maisonNom: schema.annonces.maisonNom, ml: schema.annonces.ml}})
    .from(schema.commandes)
    .innerJoin(schema.annonces, eq(schema.commandes.annonceId, schema.annonces.id))
    .where(and(sql`(${schema.commandes.acheteurId} = ${membreId} or ${schema.commandes.vendeurId} = ${membreId})`, isNotNull(schema.commandes.payeeLe)))
    .orderBy(desc(schema.commandes.creeLe));
  return liste;
}

/* ——— ce que Stripe nous apprend (webhooks) ——— */

const parPaiement = (paiementId: string) => db.query.commandes.findFirst({where: eq(schema.commandes.paiementId, paiementId)});

/* contestation bancaire (chargeback) : l'argent est repris à Respray par la banque de l'acheteur. Si le vendeur n'est
   pas encore payé, on bloque le versement ; s'il l'est déjà, on récupère sa part (annulation du transfert). L'équipe
   répond à la contestation depuis le tableau de bord Stripe, avec les photos vérifiées. */
export async function contestation(paiementId: string, motif: string) {
  const c = await parPaiement(paiementId);
  if (!c || c.litige?.raison === 'Contestation bancaire') return;
  if (c.transfertId) {
    await stripe.transfers.createReversal(c.transfertId, {amount: centimes(net(c)), metadata: {commande: String(c.id), raison: 'contestation'}}, {idempotencyKey: cle('reprise', c.id, c.creeLe)}).catch((e) => console.error('Reprise du transfert :', (e as Error).message));
  }
  await db.update(schema.commandes).set({statut: 'litige', litige: {raison: 'Contestation bancaire', texte: `La banque de l'acheteur conteste le paiement (${motif}).`, le: new Date().toISOString()}}).where(eq(schema.commandes.id, c.id));
  const equipe = await db.select({id: schema.membres.id}).from(schema.membres).where(eq(schema.membres.role, 'equipe'));
  for (const e of equipe) await notifier(e.id, 'litige', `Contestation bancaire sur la commande ${c.id} (${motif}) : à traiter dans Stripe, avec les photos vérifiées.`, '/equipe/commandes');
  await notifier(c.vendeurId, 'vente', `La banque de l'acheteur conteste le paiement de la commande ${c.id}. ${c.transfertId ? 'Le versement est repris le temps de l\'examen' : 'Le versement est suspendu'} ; vos photos vérifiées serviront de preuve.`, `/commandes/${c.id}`);
  await noter(null, 'contestation', ref(c), `contestation bancaire sur la commande ${c.id} : ${motif}`);
}

/* un remboursement fait ailleurs (tableau de bord Stripe) : la commande suit */
export async function rembourseeAilleurs(paiementId: string, refundId: string | null) {
  const c = await parPaiement(paiementId);
  if (!c || ['remboursee', 'annulee'].includes(c.statut)) return;
  await db.update(schema.commandes).set({statut: 'remboursee', remboursementId: refundId ?? c.remboursementId}).where(eq(schema.commandes.id, c.id));
  await noter(null, 'commande_remboursee', ref(c), `commande ${c.id} remboursée (depuis Stripe)`);
}

/* un paiement par carte refusé : l'acheteur est prévenu, l'annonce revient en ligne à l'expiration de la session */
export async function paiementEchoue(commandeId: number, message: string) {
  const c = await db.query.commandes.findFirst({where: eq(schema.commandes.id, commandeId)});
  if (c && c.statut === 'attente_paiement') await notifier(c.acheteurId, 'achat', `Votre paiement n'est pas passé : ${message} Vous pouvez réessayer avec une autre carte.`, `/annonces/${c.annonceId}`);
}

/* un virement vers la banque du vendeur a échoué (IBAN fermé, erroné…) */
export async function virementEchoue(compte: string, message: string) {
  const m = await db.query.membres.findFirst({where: eq(schema.membres.stripeCompte, compte)});
  if (m) await notifier(m.id, 'vente', `Le virement vers votre banque a échoué (${message}). Vérifiez votre IBAN dans vos versements.`, '/compte/versements');
}
