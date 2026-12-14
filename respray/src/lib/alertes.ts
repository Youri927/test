import 'server-only';
/* Les alertes « préviens-moi » : la correspondance entre une envie et une annonce (pour les membres comme pour les
   visiteurs sans compte), et le cycle des alertes sans compte.

   Alerte sans compte (une ligne de la table envies, avec une adresse e-mail et sans membre) :
   1. demandée depuis la recherche : on envoie un lien de confirmation (double opt-in : rien ne part sans clic) ;
   2. confirmée par ce lien : elle devient active ;
   3. dès qu'une annonce correspondante est publiée par l'équipe, un seul e-mail part (nom, prix, lien vers la fiche),
      puis l'alerte s'arrête et l'adresse est effacée. On peut l'annuler avant, avec le même lien.
   Aucune inscription, aucune newsletter. L'adresse n'est jamais affichée : la page du lien ne montre que la recherche.
   Garde-fous : dédoublonnage (adresse + parfum ou recherche + variante), limites par adresse et par IP, et un envoi
   « réservé » en base avant de partir, pour qu'une même publication ne puisse pas envoyer deux fois. */
import {createHash, randomBytes} from 'crypto';
import {and, eq, gt, inArray, isNotNull, isNull, lt, sql} from 'drizzle-orm';
import {db, schema} from '@/db';
import {envoyer, modele, contexte} from '@/lib/email';
import {eur, normal} from '@/lib/regles';

type Envie = typeof schema.envies.$inferSelect;
type Annonce = typeof schema.annonces.$inferSelect;

const empreinte = (x: string) => createHash('sha256').update(x).digest('hex');
const SEL_IP = () => process.env.TACHES_SECRET || 'respray';
export const empreinteIp = (ip: string) => empreinte(`${SEL_IP()}|${ip}`).slice(0, 32);

const JOUR = 864e5;
export const LIMITES = {parAdresseParHeure: 5, parIpParHeure: 10, renvoiApres: 2 * 6e4, actives: 20, validiteConfirmation: 7 * JOUR};

/* ——— la correspondance ——— */

const VARIANTES: [RegExp, string][] = [
  [/\b(eau de parfum|edp)\b/, 'Eau de parfum'],
  [/\b(extrait de parfum|extrait)\b/, 'Extrait de parfum'],
  [/\b(eau de toilette|edt)\b/, 'Eau de toilette'],
  [/\b(eau de cologne|edc)\b/, 'Eau de Cologne'],
];
const mots = (s: string) => normal(s).replace(/['’]/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);

/* une recherche saisie : ses mots (sans la concentration) et la variante qu'elle nomme, s'il y en a une */
export function lireRecherche(texte: string) {
  let t = ` ${normal(texte).replace(/['’]/g, ' ')} `;
  let conc = '';
  for (const [re, c] of VARIANTES) if (re.test(t)) { conc ||= c; t = t.replace(re, ' '); }
  return {mots: mots(t).filter((m) => m.length >= 2), conc};
}

/* l'annonce correspond-elle à l'envie ? Parfum du catalogue : même identifiant, et même variante si elle est fixée.
   Recherche libre : chaque mot cherché commence un mot du nom ou de la maison (pas la description), dans n'importe
   quel ordre ; et la variante, si la recherche en nomme une. Le prix maximum, s'il y en a un, est respecté. */
export function correspond(e: Pick<Envie, 'parfumId' | 'texte' | 'conc' | 'prixMax'>, a: Pick<Annonce, 'parfumId' | 'parfumNom' | 'maisonNom' | 'conc' | 'prix'>) {
  if (e.prixMax && a.prix > e.prixMax) return false;
  const memeVariante = (c: string) => !c || normal(c) === normal(a.conc);
  if (e.parfumId) return a.parfumId === e.parfumId && memeVariante(e.conc);
  if (!e.texte) return false;
  const r = lireRecherche(e.texte);
  if (!r.mots.length) return false;
  const nom = mots(`${a.maisonNom} ${a.parfumNom}`);
  return r.mots.every((m) => nom.some((n) => n.startsWith(m))) && memeVariante(e.conc || r.conc);
}

/* la recherche du site (page Parfums, barre du haut) : même comparaison que les alertes, sur la marque et le nom
   (sans accents, mot à mot, dans n'importe quel ordre), et la concentration si la recherche en nomme une */
export const trouve = (q: string, a: Pick<Annonce, 'parfumNom' | 'maisonNom' | 'conc'>) => correspond({parfumId: null, texte: q, conc: '', prixMax: null}, {parfumId: null, prix: 0, ...a});

/* ——— la demande (visiteur sans compte) ——— */

export type Demande = {email: string; parfumId: number | null; texte: string; ip: string};
export type Resultat = {ok: true} | {ok: false; raison: 'trop' | 'invalide'};

/* le libellé montré au visiteur et dans les e-mails : le parfum du catalogue (avec sa variante), ou la recherche */
export async function libelle(e: Pick<Envie, 'parfumId' | 'texte' | 'conc'>) {
  if (e.parfumId) {
    const p = await db.select({nom: schema.parfums.nom, conc: schema.parfums.conc, maison: schema.maisons.nom}).from(schema.parfums).innerJoin(schema.maisons, eq(schema.maisons.id, schema.parfums.maisonId)).where(eq(schema.parfums.id, e.parfumId)).then((l) => l[0]);
    if (p) return `${p.nom} (${p.maison}${e.conc || p.conc ? `, ${e.conc || p.conc}` : ''})`;
  }
  return e.conc ? `${e.texte} (${e.conc})` : e.texte;
}

export async function demanderAlerte(d: Demande): Promise<Resultat> {
  const email = d.email.trim().toLowerCase();
  const texte = d.texte.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!d.parfumId && lireRecherche(texte).mots.length === 0) return {ok: false, raison: 'invalide'};
  // un parfum du catalogue : sa variante est celle de la fiche choisie
  const parfum = d.parfumId ? await db.query.parfums.findFirst({where: eq(schema.parfums.id, d.parfumId)}) : null;
  if (d.parfumId && !parfum) return {ok: false, raison: 'invalide'};
  const conc = parfum ? parfum.conc : lireRecherche(texte).conc;
  const cle = empreinte(`${email}|${parfum ? `p:${parfum.id}` : `t:${lireRecherche(texte).mots.sort().join(' ')}`}|${normal(conc)}`);
  const ipHache = empreinteIp(d.ip || 'inconnue');
  const ilYaUneHeure = new Date(Date.now() - 3600e3);

  // limites : par IP (toutes demandes confondues) et par adresse (e-mails de confirmation partis)
  const [{n: parIp}] = await db.select({n: sql<number>`count(*)::int`}).from(schema.envies).where(and(eq(schema.envies.ipHache, ipHache), gt(schema.envies.demandeLe, ilYaUneHeure)));
  const [{n: parAdresse}] = await db.select({n: sql<number>`count(*)::int`}).from(schema.emails).where(and(eq(schema.emails.a, email), eq(schema.emails.type, 'alerte_confirmation'), gt(schema.emails.creeLe, ilYaUneHeure)));
  if (parIp >= LIMITES.parIpParHeure || parAdresse >= LIMITES.parAdresseParHeure) return {ok: false, raison: 'trop'};
  const [{n: actives}] = await db.select({n: sql<number>`count(*)::int`}).from(schema.envies).where(and(eq(schema.envies.email, email), isNull(schema.envies.envoyeeLe)));

  const jeton = randomBytes(32).toString('base64url');
  const deja = await db.query.envies.findFirst({where: eq(schema.envies.cle, cle)});
  if (deja) {
    // déjà demandée : on renvoie un lien (nouveau jeton), au plus toutes les 2 minutes ; même réponse dans tous les cas
    if (deja.demandeLe && Date.now() - deja.demandeLe.getTime() < LIMITES.renvoiApres) return {ok: true};
    await db.update(schema.envies).set({jeton: empreinte(jeton), demandeLe: new Date(), ipHache}).where(eq(schema.envies.id, deja.id));
    await mailConfirmation({...deja, jeton: empreinte(jeton)}, jeton);
    return {ok: true};
  }
  if (actives >= LIMITES.actives) return {ok: false, raison: 'trop'};
  const [ligne] = await db
    .insert(schema.envies)
    .values({email, parfumId: parfum?.id ?? null, texte: parfum ? '' : texte, conc, cle, jeton: empreinte(jeton), ipHache, demandeLe: new Date()})
    .onConflictDoNothing({target: schema.envies.cle})
    .returning();
  if (ligne) await mailConfirmation(ligne, jeton); // (en cas de double envoi simultané, la seconde ne crée rien)
  return {ok: true};
}

async function mailConfirmation(e: Envie, jeton: string) {
  if (!e.email) return;
  const quoi = await libelle(e);
  const active = !!e.confirmeeLe;
  await envoyer({
    a: e.email,
    sujet: active ? `Votre alerte est déjà active : ${quoi}` : `Activez votre alerte : ${quoi}`,
    type: 'alerte_confirmation',
    contenu: modele({
      titre: active ? 'Votre alerte est déjà active' : 'Activez votre alerte',
      icone: 'coeur',
      ton: 'info',
      texte: active
        ? `Vous serez prévenu par un seul e-mail dès qu'une annonce vérifiée correspondant à « ${quoi} » est publiée sur Respray.\n\nVous pouvez l'annuler à tout moment avec le bouton ci-dessous.`
        : `Vous avez demandé à être prévenu quand « ${quoi} » arrive sur Respray.\n\nConfirmez pour activer l'alerte : vous recevrez un seul e-mail, dès qu'une annonce vérifiée correspondante est publiée. Pas de compte, pas de newsletter.`,
      bouton: active ? 'Gérer mon alerte' : 'Activer l\'alerte',
      lien: `/alerte?jeton=${jeton}`,
      pied: 'Vous n\'avez rien demandé ? Ignorez cet e-mail : sans confirmation, aucune alerte n\'est activée et votre adresse est effacée sous 7 jours.',
    }),
  });
}

/* ——— le lien reçu : voir, confirmer, annuler ——— */

/* l'alerte d'un lien : seulement ce que la page affiche, jamais l'adresse e-mail (ni la clé, ni l'empreinte IP) */
export async function parJeton(jeton: string) {
  if (!jeton || jeton.length > 100) return null;
  const [e] = await db
    .select({id: schema.envies.id, membreId: schema.envies.membreId, parfumId: schema.envies.parfumId, texte: schema.envies.texte, conc: schema.envies.conc, demandeLe: schema.envies.demandeLe, confirmeeLe: schema.envies.confirmeeLe, envoyeeLe: schema.envies.envoyeeLe, annonceId: schema.envies.annonceId})
    .from(schema.envies)
    .where(eq(schema.envies.jeton, empreinte(jeton)))
    .limit(1);
  return e ?? null;
}

export type EtatAlerte = 'attente' | 'active' | 'envoyee' | 'expiree';
export const etatDe = (e: Pick<Envie, 'envoyeeLe' | 'confirmeeLe' | 'demandeLe'>): EtatAlerte =>
  e.envoyeeLe ? 'envoyee' : e.confirmeeLe ? 'active' : e.demandeLe && Date.now() - e.demandeLe.getTime() > LIMITES.validiteConfirmation ? 'expiree' : 'attente';

export async function confirmerAlerte(jeton: string) {
  const e = await parJeton(jeton);
  if (!e || etatDe(e) !== 'attente') return e;
  await db.update(schema.envies).set({confirmeeLe: new Date()}).where(and(eq(schema.envies.id, e.id), isNull(schema.envies.confirmeeLe)));
  return {...e, confirmeeLe: new Date()};
}

export async function annulerAlerte(jeton: string) {
  const e = await parJeton(jeton);
  if (!e || e.envoyeeLe || e.membreId) return false;
  await db.delete(schema.envies).where(and(eq(schema.envies.id, e.id), isNull(schema.envies.envoyeeLe), isNull(schema.envies.membreId)));
  return true;
}

/* ——— la publication d'une annonce : un e-mail par alerte confirmée qui correspond, une seule fois ——— */

export async function prevenirAlertes(a: Annonce) {
  const candidates = await db.select().from(schema.envies).where(and(isNull(schema.envies.membreId), isNotNull(schema.envies.email), isNotNull(schema.envies.confirmeeLe), isNull(schema.envies.envoyeeLe)));
  let envoyes = 0;
  for (const e of candidates.filter((x) => correspond(x, a))) {
    // on « réserve » l'envoi : seule la première publication qui y arrive enverra l'e-mail
    const [prise] = await db.update(schema.envies).set({envoyeeLe: new Date(), annonceId: a.id}).where(and(eq(schema.envies.id, e.id), isNull(schema.envies.envoyeeLe))).returning({id: schema.envies.id});
    if (!prise || !e.email) continue;
    const ctx = await contexte(`/annonces/${a.id}`, 0);
    const ok = await envoyer({
      a: e.email,
      sujet: `Il est arrivé : ${a.parfumNom}, ${eur(a.prix)}`,
      type: 'alerte',
      contenu: modele({
        titre: 'Il est arrivé sur Respray',
        icone: 'spray',
        ton: 'ok',
        texte: `Bonne nouvelle : une annonce correspondant à votre alerte vient d'être vérifiée par l'équipe et mise en ligne.\n\n${a.parfumNom} (${a.maisonNom}), ${a.conc}, ${a.ml} ml : ${eur(a.prix)}.`,
        ...ctx,
        bouton: 'Voir l\'annonce',
        lien: `/annonces/${a.id}`,
        pied: 'Vous recevez cet e-mail parce que vous avez activé une alerte sur Respray. C\'était la seule : l\'alerte est maintenant terminée, et votre adresse sera effacée de nos fichiers sous 48 h. Pas de compte, pas de newsletter.',
      }),
    });
    if (ok) {
      // envoyé : l'alerte est terminée, l'adresse et la clé sont effacées (le jeton reste pour la page du lien)
      await db.update(schema.envies).set({email: null, cle: null, ipHache: null}).where(eq(schema.envies.id, e.id));
      envoyes++;
    } else {
      // échec d'envoi : l'alerte redevient active, elle repartira à la prochaine annonce correspondante
      await db.update(schema.envies).set({envoyeeLe: null, annonceId: null}).where(eq(schema.envies.id, e.id));
    }
  }
  return envoyes;
}

/* ménage (tâches automatiques) : les demandes jamais confirmées après 7 jours, les alertes terminées après 30 jours
   (elles n'ont déjà plus d'adresse), et le journal des e-mails d'alerte après 48 h */
export async function purgerAlertes() {
  const avant = new Date(Date.now() - LIMITES.validiteConfirmation);
  const a = await db.delete(schema.envies).where(and(isNull(schema.envies.membreId), isNull(schema.envies.confirmeeLe), lt(schema.envies.demandeLe, avant))).returning({id: schema.envies.id});
  const b = await db.delete(schema.envies).where(and(isNull(schema.envies.membreId), lt(schema.envies.envoyeeLe, new Date(Date.now() - 30 * JOUR)))).returning({id: schema.envies.id});
  // le journal des e-mails d'alerte (il garde l'adresse) : effacé après 48 h
  await db.delete(schema.emails).where(and(inArray(schema.emails.type, ['alerte', 'alerte_confirmation']), lt(schema.emails.creeLe, new Date(Date.now() - 2 * JOUR))));
  return a.length + b.length;
}
