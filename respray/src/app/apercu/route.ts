/* L'aperçu de la nouvelle direction artistique : /apercu l'active pour ce navigateur seulement (un cookie),
   /apercu?retour revient au style actuel. Pour tout le monde : variable DA_V2=1. */
import {NextResponse} from 'next/server';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const site = process.env.SITE_URL || u.origin;
  const r = NextResponse.redirect(new URL('/', site));
  if (u.searchParams.has('retour')) r.cookies.set('respray-v2', '0', {path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax'});
  else r.cookies.set('respray-v2', '1', {path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax'});
  return r;
}
