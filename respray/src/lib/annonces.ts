import 'server-only';
import {eq, and, desc, inArray, sql} from 'drizzle-orm';
import {db, schema} from '@/db';
import {notesDe, type Note} from '@/lib/avis';

export type Catalogue = {id: number; nom: string; formats: {ml: number; neuf?: number}[]; famille: string; notes: string; genre: string; senteur: unknown; senteurLe: Date | null};
export type AnnonceAvecPhotos = typeof schema.annonces.$inferSelect & {photos: Record<string, string>; vendeur: {pseudo: string; ville: string; creeLe: Date; fondateur: boolean; identite: boolean; note: Note | null}; parfum: Catalogue | null};

/* des annonces, avec leurs photos (par vue) et leur vendeur */
export async function completer(liste: (typeof schema.annonces.$inferSelect)[]): Promise<AnnonceAvecPhotos[]> {
  if (!liste.length) return [];
  const ids = liste.map((a) => a.id);
  const ph = await db.select().from(schema.photos).where(inArray(schema.photos.annonceId, ids));
  const vend = await db.select({id: schema.membres.id, pseudo: schema.membres.pseudo, ville: schema.membres.ville, creeLe: schema.membres.creeLe, fondateur: schema.membres.fondateur, etatIdentite: schema.membres.identite}).from(schema.membres).where(inArray(schema.membres.id, [...new Set(liste.map((a) => a.vendeurId))]));
  const idsP = [...new Set(liste.map((a) => a.parfumId).filter((x): x is number => !!x))];
  const parf = idsP.length ? await db.select({id: schema.parfums.id, nom: schema.parfums.nom, formats: schema.parfums.formats, famille: schema.parfums.famille, notes: schema.parfums.notes, genre: schema.parfums.genre, senteur: schema.parfums.senteur, senteurLe: schema.parfums.senteurLe}).from(schema.parfums).where(inArray(schema.parfums.id, idsP)) : [];
  const notes = await notesDe(vend.map((v) => v.id));
  return liste.map((a) => ({
    ...a,
    photos: Object.fromEntries(ph.filter((p) => p.annonceId === a.id).map((p) => [p.vue, p.fichier])),
    vendeur: (({etatIdentite, ...v}) => ({...v, identite: etatIdentite === 'verifiee', note: notes[a.vendeurId] ?? null}))(vend.find((v) => v.id === a.vendeurId)!),
    parfum: parf.find((p) => p.id === a.parfumId) ?? null,
  }));
}

/* les annonces en ligne, les plus récentes d'abord ; pour l'accueil, celles mises en avant 7 jours (« et sur l'accueil »)
   passent devant tant que leur mise en avant dure */
export async function publiees(limite = 60, accueil = false) {
  const surAccueil = sql<number>`case when ${schema.annonces.miseEnAvant} = '7j' and ${schema.annonces.avantJusqua} > now() then 1 else 0 end`;
  const liste = await db.select().from(schema.annonces).where(eq(schema.annonces.statut, 'publiee')).orderBy(...(accueil ? [desc(surAccueil)] : []), desc(schema.annonces.publieeLe)).limit(limite);
  return completer(liste);
}

export async function annonce(id: number) {
  const a = await db.query.annonces.findFirst({where: eq(schema.annonces.id, id)});
  return a ? (await completer([a]))[0] : null;
}

export async function deVendeur(vendeurId: number) {
  return completer(await db.select().from(schema.annonces).where(eq(schema.annonces.vendeurId, vendeurId)).orderBy(desc(schema.annonces.creeLe)));
}

export async function aVerifier() {
  return completer(await db.select().from(schema.annonces).where(and(eq(schema.annonces.statut, 'attente'))).orderBy(schema.annonces.creeLe));
}
