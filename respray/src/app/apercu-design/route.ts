/* L'aperçu de la refonte visuelle « Atelier » : /apercu-design l'active pour ce navigateur (un cookie, un an),
   /apercu-design?retour la retire. Quand DESIGN_PAR_DEFAUT=2, c'est la version de tout le monde, et ?retour
   permet de revoir l'ancienne. Rien d'autre ne change : mêmes pages, mêmes fonctions. */
import {NextResponse} from 'next/server';

export function GET(req: Request) {
  const u = new URL(req.url);
  const retour = u.searchParams.has('retour');
  const r = NextResponse.redirect(new URL(u.searchParams.get('page') || '/', process.env.SITE_URL || u.origin));
  r.cookies.set('respray-design', retour ? '1' : '2', {path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax'});
  return r;
}
