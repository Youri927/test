import 'server-only';
import {cookies} from 'next/headers';

/* la nouvelle direction artistique : par cookie (aperçu, /apercu), ou pour tout le monde avec DA_V2=1 */
export async function styleV2() {
  const c = (await cookies()).get('respray-v2')?.value;
  if (c === '1') return true;
  if (c === '0') return false;
  return process.env.DA_V2 === '1';
}
