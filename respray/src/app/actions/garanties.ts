'use server';
/* La garantie Respray contre les contrefaçons : l'acheteur signale, l'équipe demande le flacon, le reçoit et décide. */
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {eq} from 'drizzle-orm';
import {db, schema} from '@/db';
import {exigerMembre, exigerEquipe} from '@/lib/auth';
import {signalerFaux as signaler, demanderRetour, flaconRecu, rembourserGarantie, refuserGarantie} from '@/lib/garanties';

const num = (f: FormData, k: string) => Number(f.get(k)) || 0;
const texte = (f: FormData, k: string) => String(f.get(k) || '').trim();

export async function signalerFaux(f: FormData) {
  const id = num(f, 'id');
  const m = await exigerMembre(`/commandes/${id}`);
  const c = await db.query.commandes.findFirst({where: eq(schema.commandes.id, id)});
  const t = texte(f, 'texte');
  if (c && t.length >= 10) await signaler(c, m.id, t);
  redirect(`/commandes/${id}#garantie`);
}

async function garantieDe(f: FormData) {
  return db.query.garanties.findFirst({where: eq(schema.garanties.id, num(f, 'id'))});
}
const fin = () => { revalidatePath('/equipe/garanties'); redirect('/equipe/garanties'); };

export async function garantieRetour(f: FormData) {
  const e = await exigerEquipe();
  const g = await garantieDe(f);
  if (g && texte(f, 'message')) await demanderRetour(g, texte(f, 'message'), e.id);
  fin();
}
export async function garantieRecue(f: FormData) {
  const e = await exigerEquipe();
  const g = await garantieDe(f);
  if (g) await flaconRecu(g, e.id);
  fin();
}
export async function garantieRembourser(f: FormData) {
  const e = await exigerEquipe();
  const g = await garantieDe(f);
  if (g && texte(f, 'decision')) await rembourserGarantie(g, texte(f, 'decision'), e.id);
  fin();
}
export async function garantieRefuser(f: FormData) {
  const e = await exigerEquipe();
  const g = await garantieDe(f);
  if (g && texte(f, 'decision')) await refuserGarantie(g, texte(f, 'decision'), e.id);
  fin();
}
