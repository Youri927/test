'use server';
/* Les alertes sans compte : la demande (depuis la recherche ou une fiche parfum), puis la confirmation et
   l'annulation par le lien reçu. La réponse est la même que l'adresse soit nouvelle ou non : rien ne permet de
   savoir qui a quelle alerte. */
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {demanderAlerte, confirmerAlerte, annulerAlerte, prolongerAlerte} from '@/lib/alertes';

/* les critères facultatifs : ce qu'il doit rester (ml) et le budget livraison comprise (en euros) */
export const lireCriteres = async (f: FormData) => {
  const ml = Math.round(Number(String(f.get('mlMin') || '').replace(/[^\d]/g, '')));
  const budget = Math.round(Number(String(f.get('budget') || '').replace(',', '.').replace(/[^\d.]/g, '')) * 100) / 100;
  return {mlMin: ml >= 5 && ml <= 1000 ? ml : null, budget: budget >= 5 && budget <= 5000 ? budget : null};
};

export type EtatAlerte = {ok?: string; erreur?: string; email?: string};

export async function creerAlerte(_: EtatAlerte, f: FormData): Promise<EtatAlerte> {
  const brut = String(f.get('email') || '');
  const email = z.string().trim().toLowerCase().max(200).email().safeParse(brut);
  if (!email.success) return {erreur: 'Cette adresse e-mail ne semble pas valide.', email: brut};
  // un champ caché que seuls les robots remplissent
  if (String(f.get('site') || '')) return {ok: 'Vérifiez votre boîte mail pour activer l\'alerte.'};
  const h = await headers();
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || '';
  const r = await demanderAlerte({email: email.data, parfumId: Number(f.get('parfumId')) || null, texte: String(f.get('texte') || ''), ip, ...(await lireCriteres(f))});
  if (r.ok) return {ok: 'Vérifiez votre boîte mail pour activer l\'alerte.'};
  if (r.raison === 'trop') return {erreur: 'Trop de demandes depuis cet appareil ou pour cette adresse. Réessayez dans une heure.', email: brut};
  return {erreur: 'Cette recherche est trop courte pour créer une alerte.', email: brut};
}

const page = (jeton: string, fait: string) => `/alerte?jeton=${encodeURIComponent(jeton)}&fait=${fait}`;

export async function confirmer(f: FormData) {
  const jeton = String(f.get('jeton') || '');
  await confirmerAlerte(jeton);
  redirect(page(jeton, 'confirmee'));
}

export async function prolonger(f: FormData) {
  const jeton = String(f.get('jeton') || '');
  const ok = await prolongerAlerte(jeton);
  redirect(page(jeton, ok ? 'prolongee' : ''));
}

export async function annuler(f: FormData) {
  const jeton = String(f.get('jeton') || '');
  const ok = await annulerAlerte(jeton);
  redirect(ok ? '/alerte?fait=annulee' : page(jeton, ''));
}
