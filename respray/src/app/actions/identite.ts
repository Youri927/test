'use server';
import {redirect} from 'next/navigation';
import {exigerMembre} from '@/lib/auth';
import {lancerVerification} from '@/lib/identite';
import {noter} from '@/lib/journal';

/* le vendeur part chez Stripe faire vérifier son identité, puis revient (retour : la page d'où il venait) */
export async function verifierIdentite(f: FormData) {
  const retour = String(f.get('retour') || '/compte/identite');
  const sur = retour.startsWith('/') && !retour.startsWith('//') ? retour : '/compte/identite';
  const m = await exigerMembre(sur);
  let url: string | null = null;
  try {
    url = await lancerVerification(m, `/compte/identite?retour=${encodeURIComponent(sur)}`);
    await noter(m.id, 'identite_lancee', `membre:${m.id}`, 'a lancé la vérification de son identité');
  } catch (e) {
    console.error('Stripe Identity :', (e as Error).message);
    redirect('/compte/identite?erreur=1');
  }
  redirect(url ?? '/compte/identite');
}
