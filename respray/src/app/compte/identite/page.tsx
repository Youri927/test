import {redirect} from 'next/navigation';

/* L'identité se vérifie avec les informations de versement (Stripe Connect) : tout est sur la page « Être payé ». */
export default async function Identite({searchParams}: {searchParams: Promise<{retour?: string}>}) {
  const {retour} = await searchParams;
  const sur = retour && retour.startsWith('/') && !retour.startsWith('//') ? retour : '';
  redirect(`/compte/versements${sur ? `?retour=${encodeURIComponent(sur)}` : ''}`);
}
