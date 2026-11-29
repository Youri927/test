import sharp from 'sharp';
import {lirePhoto} from '@/lib/photos';

/* les photos envoyées par les vendeurs ; les noms sont aléatoires et ne se devinent pas.
   ?email=1 : une version JPEG de 480 px de large, pour les e-mails (Outlook et d'anciennes messageries ne lisent pas le WebP) */
export async function GET(req: Request, {params}: {params: Promise<{nom: string}>}) {
  const {nom} = await params;
  const p = await lirePhoto(nom);
  if (!p) return new Response('Introuvable', {status: 404});
  const entetes = {'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff'};
  if (new URL(req.url).searchParams.has('email')) {
    const jpg = await sharp(p.data).rotate().resize({width: 480, withoutEnlargement: true}).flatten({background: '#f4f2ee'}).jpeg({quality: 82, mozjpeg: true}).toBuffer();
    return new Response(new Uint8Array(jpg), {headers: {'Content-Type': 'image/jpeg', ...entetes}});
  }
  return new Response(new Uint8Array(p.data), {headers: {'Content-Type': p.type, ...entetes}});
}
