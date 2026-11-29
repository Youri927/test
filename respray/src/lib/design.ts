import 'server-only';
/* La version du site : « 1 » (actuelle) ou « 2 » (la refonte « Vitrine », en aperçu par /apercu-design, ou pour tous
   avec DESIGN_PAR_DEFAUT=2). Les pages choisissent leur mise en page d'après elle ; les fonctions sont les mêmes. */
import {cookies} from 'next/headers';

export async function design(): Promise<'1' | '2'> {
  const c = (await cookies()).get('respray-design')?.value;
  if (c === '1' || c === '2') return c;
  return process.env.DESIGN_PAR_DEFAUT === '2' ? '2' : '1';
}
