import 'server-only';
/* Les e-mails de Respray. Envoi par SMTP (Brevo, la messagerie Hostinger ou un autre service : SMTP_HOST, SMTP_PORT,
   SMTP_USER, SMTP_PASS). Sans SMTP_HOST (développement), rien ne part : l'e-mail est seulement noté comme « simulé ».
   Chaque e-mail laisse une ligne dans la table emails.

   Le modèle reprend la DA du site : fond crème ; en tête, un bandeau graphite (pastille d'état, titre, photo et prix du parfum),
   avec sa photo, le suivi de la commande, le récapitulatif, le bouclier, un bouton noir. Tableaux et styles en ligne :
   c'est ce que lisent Gmail, Outlook et Apple Mail. Les images sont servies par le site (public/email). */
import nodemailer, {type Transporter} from 'nodemailer';
import {and, eq, gt} from 'drizzle-orm';
import {db, schema} from '@/db';
import {SOCIETE} from '@/lib/legal';
import {eur, eur2} from '@/lib/regles';

const SITE = process.env.SITE_URL || 'https://respray.fr';
const EXPEDITEUR = process.env.EMAIL_EXPEDITEUR || 'Respray <noreply@respray.fr>';
const REPONSE = process.env.EMAIL_REPONSE || 'contact@respray.fr';

const g = globalThis as unknown as {transport?: Transporter | null};
function transport() {
  if (g.transport !== undefined) return g.transport;
  const h = process.env.SMTP_HOST;
  g.transport = !h
    ? null
    : h === 'json' // pour les tests : l'e-mail est construit mais pas envoyé
      ? nodemailer.createTransport({jsonTransport: true})
      : nodemailer.createTransport({host: h, port: Number(process.env.SMTP_PORT || 587), secure: Number(process.env.SMTP_PORT) === 465, auth: {user: process.env.SMTP_USER, pass: process.env.SMTP_PASS}});
  return g.transport;
}

const e = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (l: string) => (l.startsWith('http') ? l : SITE + l);

/* ——— le modèle ——— */
export type Ton = 'ok' | 'action' | 'alerte' | 'info';
export type CarteMail = {photo?: string | null; maison: string; nom: string; details: string; prix?: string};
export type Mail = {
  titre: string;
  texte: string; // paragraphes séparés par une ligne vide
  bouton?: string;
  lien?: string;
  pied: string;
  badge?: string;
  ton?: Ton;
  carte?: CarteMail | null;
  suivi?: {etapes: string[]; fait: number} | null; // fait : nombre d'étapes terminées
  lignes?: [string, string][];
  total?: [string, string];
  note?: string; // le bandeau vert, avec le bouclier
  points?: [string, string][]; // une petite liste « titre, explication » (bienvenue)
  icone?: string; // public/email/icones/<icone>-<ton>.png, quand il n'y a pas de photo de parfum
  citation?: {qui: string; texte: string}; // un message reçu, affiché comme une bulle de conversation
};

const POLICE = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
// [couleur du texte, fond teinté] : vert = c'est fait, ambre = à faire, rouge = problème, pétrole (l'accent du site) = info
const TONS: Record<Ton, [string, string]> = {ok: ['#1a7f4b', '#e6f4ec'], action: ['#8a4b0b', '#fbefe2'], alerte: ['#b3261e', '#fbe9e7'], info: ['#1d5c63', '#e8f2f3']};
const ENCRE = '#1d1d1f';
// les pastilles sur le bandeau sombre : la même couleur, éclaircie, sur un fond teinté sombre
const SOMBRE: Record<Ton, [string, string]> = {ok: ['#7fd6a4', '#1f3a2b'], action: ['#f0b878', '#3d2c17'], alerte: ['#f29b93', '#45201d'], info: ['#8fcbd1', '#1d3a3d']};
const GRIS = '#6e6e73';
const TRAIT = '#e9e6e0';
const CREME = '#f4f2ee';

/* une photo d'annonce dans un e-mail : la version JPEG (les messageries ne lisent pas toutes le WebP) */
const photoMail = (l: string) => (l.startsWith('/photos/') ? `${abs(l)}?email=1` : abs(l));
const ligne = (html: string, bas = 24) => `<tr><td style="padding:0 0 ${bas}px 0">${html}</td></tr>`;
const table = (html: string, style = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${style}">${html}</table>`;

function modeleBandeau(m: Mail) {
  const url = m.lien ? abs(m.lien) : '';
  const ton = m.ton ?? 'info';
  const paragraphes = m.texte.split(/\n\n+/).map((p) => `<p style="margin:0 0 14px 0">${e(p).replace(/\n/g, '<br>')}</p>`).join('');
  const preheader = m.texte.replace(/^Bonjour[^\n]*\n+/, '').split(/\n/)[0].slice(0, 140);

  /* le bandeau sombre en tête : pastille, titre en blanc, le parfum (photo, nom, prix) ou l'icône du message */
  const [pCouleur, pFond] = SOMBRE[ton];
  const pastilleSombre = m.badge ? `<span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${pFond};color:${pCouleur};font-size:11.5px;font-weight:700;letter-spacing:.7px;text-transform:uppercase">${e(m.badge)}</span>` : '';
  const titre = `<h1 class="titre" style="margin:14px 0 0;font-size:29px;line-height:1.12;font-weight:700;letter-spacing:-.8px;color:#f5f2ec">${e(m.titre)}</h1>`;
  const parfum = m.carte
    ? `<div style="padding-top:20px;font-size:11.5px;color:#a7a29a;letter-spacing:.4px;text-transform:uppercase;font-weight:600">${e(m.carte.maison)}</div>
       <div style="font-size:18px;line-height:1.25;font-weight:700;color:#f5f2ec;padding:3px 0 4px">${e(m.carte.nom)}</div>
       <div style="font-size:13px;line-height:1.45;color:#a7a29a">${e(m.carte.details)}</div>
       ${m.carte.prix ? `<div style="font-size:28px;font-weight:700;color:#ffffff;letter-spacing:-.6px;padding-top:10px">${e(m.carte.prix)}</div>` : ''}`
    : '';
  const visuel = m.carte?.photo
    ? `<img src="${e(photoMail(m.carte.photo))}" width="170" alt="${e(m.carte.nom)}" style="display:block;width:100%;max-width:170px;height:auto;border-radius:16px;border:0">`
    : m.icone
      ? `<img src="${abs(`/email/icones/${m.icone}-${ton}.png`)}" width="64" height="64" alt="" style="display:block;border:0;margin-left:auto">`
      : '';
  const tete = `<tr><td class="tete" style="background:#1b1a18;border-radius:28px 28px 0 0;padding:30px 30px 30px">${table(`<tr>
      <td style="vertical-align:${m.carte?.photo ? 'middle' : 'top'}">${pastilleSombre}${titre}${parfum}</td>
      ${visuel ? `<td width="${m.carte?.photo ? '42%' : '80'}" style="vertical-align:${m.carte?.photo ? 'middle' : 'top'};padding-left:18px">${visuel}</td>` : ''}
    </tr>`)}</td></tr>`;

  /* le suivi : une barre en 5 segments, l'étape en cours nommée au-dessus */
  const suivi = m.suivi
    ? (() => {
        const n = m.suivi.etapes.length;
        const fait = Math.min(m.suivi.fait, n);
        // ce qui se passe maintenant, en clair (les étapes de la barre disent ce qui est fait)
        const enCours = n === 5 ? ['Paiement', 'Dépôt du colis en point relais', 'Livraison au point relais', 'Vérification par l\'acheteur', 'Versement au vendeur'][fait] : m.suivi.etapes[fait];
        const titre = fait >= n ? 'Commande terminée' : `En cours : ${enCours}`;
        const segments = m.suivi.etapes.map((_, i) => `<td width="${Math.floor(100 / n)}%" style="padding:0 2px"><div style="height:6px;line-height:6px;font-size:0;border-radius:3px;background:${i < fait ? '#1d5c63' : i === fait ? '#8fcbd1' : TRAIT}">&nbsp;</div></td>`).join('');
        const noms = m.suivi.etapes.map((t, i) => `<td width="${Math.floor(100 / n)}%" align="center" style="padding:8px 1px 0;font-size:11px;line-height:1.25;color:${i <= fait ? ENCRE : '#a19d96'};font-weight:${i === fait ? 700 : 500}">${e(t)}</td>`).join('');
        return ligne(table(`<tr><td style="padding:16px 16px 14px"><div style="font-size:13px;font-weight:700;color:${ENCRE};padding:0 2px 10px">${e(titre)}</div>${table(`<tr>${segments}</tr><tr>${noms}</tr>`)}</td></tr>`, `border:1px solid ${TRAIT};border-radius:16px`));
      })()
    : '';

  /* le récapitulatif : une carte crème, le total en gras */
  const recap = m.lignes?.length || m.total
    ? ligne(table(`<tr><td style="padding:18px 20px">${table(`${(m.lignes ?? [])
        .map(([k, v]) => `<tr><td style="padding:5px 0;font-size:14px;color:${GRIS}">${e(k)}</td><td align="right" style="padding:5px 0 5px 12px;font-size:14px;color:${ENCRE}">${e(v)}</td></tr>`)
        .join('')}${m.total ? `<tr><td style="padding:12px 0 0;border-top:1px solid ${TRAIT};font-size:15px;font-weight:700;color:${ENCRE}">${e(m.total[0])}</td><td align="right" style="padding:12px 0 0 12px;border-top:1px solid ${TRAIT};font-size:20px;font-weight:700;color:${ENCRE};letter-spacing:-.3px">${e(m.total[1])}</td></tr>` : ''}`)}</td></tr>`, `background:${CREME};border-radius:16px`))
    : '';

  const citation = m.citation
    ? ligne(table(`<tr><td style="padding:0 0 6px 4px;font-size:12.5px;font-weight:600;color:${GRIS}">${e(m.citation.qui)}</td></tr><tr><td style="background:${CREME};border-radius:4px 18px 18px 18px;padding:14px 18px;font-size:15.5px;line-height:1.55;color:${ENCRE}">${e(m.citation.texte).replace(/\n/g, '<br>')}</td></tr>`))
    : '';

  const points = m.points?.length
    ? ligne(table(m.points
        .map(([t, d], i) => `<tr><td width="44" style="vertical-align:top;padding:0 0 16px"><div style="width:32px;height:32px;line-height:32px;border-radius:16px;background:#e8f2f3;color:#1d5c63;font-size:14px;font-weight:700;text-align:center">${i + 1}</div></td><td style="vertical-align:top;padding:5px 0 16px;font-size:14.5px;line-height:1.5;color:#3a3a3c"><strong style="color:${ENCRE};font-size:15px">${e(t)}</strong><br>${e(d)}</td></tr>`)
        .join('')), 8)
    : '';

  /* le bouton : pleine largeur, facile au doigt */
  const bouton = url
    ? ligne(table(`<tr><td align="center" style="border-radius:14px;background:${ENCRE}"><a href="${e(url)}" style="display:block;padding:16px 20px;font-family:${POLICE};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:14px">${e(m.bouton || 'Voir sur Respray')}&nbsp;&nbsp;&rarr;</a></td></tr>`), m.note ? 22 : 4)
    : '';

  const note = m.note
    ? ligne(table(`<tr><td width="58" style="padding:14px 0 14px 16px;vertical-align:middle"><img src="${abs('/email/bouclier.png')}" width="40" height="40" alt="" style="display:block;border:0"></td><td style="padding:14px 18px 14px 12px;font-size:13.5px;line-height:1.5;color:#14532d">${e(m.note)}</td></tr>`, 'background:#e6f4ec;border-radius:16px'), 4)
    : '';

  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${e(m.titre)}</title>
<style>@media (max-width:480px){.carte{padding:24px 20px 22px!important}.tete{padding:24px 20px 24px!important}.titre{font-size:24px!important}}</style></head>
<body style="margin:0;padding:0;background:${CREME};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${CREME}">${e(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${CREME}"><tr><td align="center" style="padding:26px 12px 36px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;font-family:${POLICE};color:${ENCRE}">
    <tr><td style="padding:2px 6px 20px"><a href="${SITE}" style="text-decoration:none"><img src="${abs('/email/logo-pastille.png')}" width="140" height="44" alt="respray" style="display:block;border:0"></a></td></tr>
    ${tete}
    <tr><td class="carte" style="background:#ffffff;border-radius:0 0 28px 28px;padding:28px 30px 28px">
      ${table(`${ligne(`<div style="font-size:15.5px;line-height:1.6;color:#3a3a3c">${paragraphes}</div>`, 10)}
        ${citation}${suivi}${recap}${points}${bouton}${note}`)}
    </td></tr>
    <tr><td align="center" style="padding:28px 16px 0">
      <img src="${abs('/email/symbole.png')}" width="26" height="26" alt="" style="display:block;border:0;margin:0 auto 10px;opacity:.8">
      <div style="font-size:13px;font-weight:600;color:${ENCRE}">Le parfum de seconde main, sans le doute.</div>
      <div style="font-size:12px;line-height:1.7;color:${GRIS};padding-top:4px">Vérifié avant d'être en ligne · Paiement bloqué · 7 jours pour vérifier</div>
      <div style="font-size:12px;line-height:1.7;padding-top:10px"><a href="${SITE}/commandes" style="color:${GRIS};text-decoration:underline">Mes commandes</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${SITE}/activite" style="color:${GRIS};text-decoration:underline">Activité</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${SITE}/comment-ca-marche" style="color:${GRIS};text-decoration:underline">Comment ça marche</a></div>
      <div style="font-size:11.5px;line-height:1.6;color:#9a968f;padding-top:12px">${e(m.pied)}<br>${e(SOCIETE.nom)} · ${e(SOCIETE.siege)}</div>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const brut = [
    m.titre,
    '',
    m.texte,
    m.carte ? `\n${m.carte.maison} · ${m.carte.nom} · ${m.carte.details}${m.carte.prix ? ` · ${m.carte.prix}` : ''}` : '',
    m.suivi ? `Suivi : ${m.suivi.etapes.map((t, i) => (i < m.suivi!.fait ? `✓ ${t}` : t)).join(' → ')}` : '',
    ...(m.lignes ?? []).map(([k, v]) => `${k} : ${v}`),
    m.total ? `${m.total[0]} : ${m.total[1]}` : '',
    ...(m.points ?? []).map(([t, d]) => `- ${t} : ${d}`),
    url ? `\n${m.bouton || 'Voir sur Respray'} : ${url}` : '',
    m.note ? `\n${m.note}` : '',
    `\n—\nRespray, le parfum de seconde main, sans le doute.\n${m.pied}\n${SOCIETE.nom} · ${SOCIETE.siege}`,
  ]
    .filter((x) => x !== '')
    .join('\n');
  return {html, texte: brut};
}

/* ——— le style « étiquette » : une étiquette de parfumerie ———
   Papier crème, double filet noir, titres en serif, petites capitales espacées, la photo du flacon en pleine largeur
   avec sa légende, le suivi en liste numérotée et le récapitulatif en ticket (pointillés, chiffres alignés). */
const SERIF = "Georgia,'Times New Roman',Times,serif";
const MONO = "'SF Mono',Menlo,Consolas,'Courier New',monospace";
const PAPIER = '#efe9df';
const CARTON = '#fbf8f2';
const NOIR = '#1b1a18';
const SEPIA = '#7a7268';
const TAMPON: Record<Ton, string> = {ok: '#1a7f4b', action: '#a1560c', alerte: '#b3261e', info: '#1d5c63'};

function modeleEtiquette(m: Mail) {
  const url = m.lien ? abs(m.lien) : '';
  const ton = m.ton ?? 'info';
  const cap = (t: string, taille = 11, couleur = SEPIA, espace = 2.4) => `<span style="font-family:${POLICE};font-size:${taille}px;letter-spacing:${espace}px;text-transform:uppercase;color:${couleur};font-weight:600">${t}</span>`;
  const filet = (bas = 22, style = 'solid') => ligne(`<div style="border-top:1px ${style} ${style === 'solid' ? NOIR : '#b9b1a5'};height:0;line-height:0;font-size:0">&nbsp;</div>`, bas);
  const paragraphes = m.texte.split(/\n\n+/).map((p) => `<p style="margin:0 0 14px 0">${e(p).replace(/\n/g, '<br>')}</p>`).join('');
  const preheader = m.texte.replace(/^Bonjour[^\n]*\n+/, '').split(/\n/)[0].slice(0, 140);
  // une ligne à pointillés : « Parfum ........ 85,00 € »
  const pointilles = (k: string, v: string, fort = false) => `<tr>
      <td style="padding:7px 0 3px;font-family:${POLICE};font-size:${fort ? 15 : 14}px;color:${NOIR};font-weight:${fort ? 700 : 400};white-space:nowrap">${e(k)}</td>
      <td width="100%" style="padding:0 8px;vertical-align:bottom"><div style="border-bottom:1.5px dotted #b9b1a5;height:0;margin-bottom:6px;line-height:0;font-size:0">&nbsp;</div></td>
      <td align="right" style="padding:7px 0 3px;font-family:${/€$|^MR?\d/.test(v) ? MONO : POLICE};font-size:${fort ? 18 : 14}px;color:${NOIR};font-weight:${fort ? 700 : 400};white-space:nowrap">${e(v)}</td></tr>`;

  const tampon = m.badge ? ligne(`<span style="display:inline-block;padding:5px 12px;border:1.5px solid ${TAMPON[ton]};border-radius:3px;font-family:${POLICE};font-size:11px;letter-spacing:2.2px;text-transform:uppercase;font-weight:700;color:${TAMPON[ton]}">${e(m.badge)}</span>`, 18) : '';
  const titre = ligne(`<h1 class="titre" style="margin:0;font-family:${SERIF};font-size:32px;line-height:1.15;font-weight:400;letter-spacing:-.3px;color:${NOIR}">${e(m.titre)}</h1>`, 18);

  const photo = m.carte?.photo
    ? ligne(`<img src="${e(photoMail(m.carte.photo))}" width="460" alt="${e(m.carte.nom)}" style="display:block;width:100%;max-width:460px;height:auto;border:1px solid ${NOIR};margin:0 auto">
      <div style="padding-top:10px;text-align:center">${cap(`${e(m.carte.maison)} &nbsp;—&nbsp; ${e(m.carte.nom)}`, 10.5, NOIR, 2)}<br>${cap(e(m.carte.details), 10, SEPIA, 1.6)}</div>`, 24)
    : m.carte
      ? ligne(`<div style="text-align:center">${cap(e(m.carte.maison), 11, SEPIA)}<div style="font-family:${SERIF};font-size:24px;color:${NOIR};padding:4px 0">${e(m.carte.nom)}</div>${cap(e(m.carte.details), 10, SEPIA, 1.6)}</div>`, 24)
      : '';

  const suivi = m.suivi
    ? ligne(`${cap('Suivi de la commande', 10.5)}${table(m.suivi.etapes.map((t, i) => {
        const fait = i < m.suivi!.fait;
        const encours = i === m.suivi!.fait;
        return `<tr><td width="34" style="padding:9px 0;border-bottom:1px solid #e3dccf;font-family:${MONO};font-size:12px;color:${fait || encours ? NOIR : '#b9b1a5'}">${String(i + 1).padStart(2, '0')}</td>
          <td style="padding:9px 0;border-bottom:1px solid #e3dccf;font-family:${POLICE};font-size:14px;color:${fait || encours ? NOIR : '#b9b1a5'};font-weight:${encours ? 700 : 400}">${e(t)}${encours ? ` <span style="font-family:${SERIF};font-style:italic;font-weight:400;color:${TAMPON[ton]}">— en cours</span>` : ''}</td>
          <td align="right" style="padding:9px 0;border-bottom:1px solid #e3dccf;font-family:${POLICE};font-size:14px;color:${TAMPON.ok}">${fait ? '&#10003;' : ''}</td></tr>`;
      }).join(''), 'margin-top:8px')}`, 26)
    : '';

  const recap = m.lignes?.length || m.total
    ? ligne(`${cap('Le détail', 10.5)}${table(`${(m.lignes ?? []).map(([k, v]) => pointilles(k, v)).join('')}${m.total ? `<tr><td colspan="3" style="padding-top:8px"><div style="border-top:1px solid ${NOIR};height:0;line-height:0;font-size:0">&nbsp;</div></td></tr>${pointilles(m.total[0], m.total[1], true)}` : ''}`, 'margin-top:6px')}`, 26)
    : '';

  const citation = m.citation
    ? ligne(`<div style="border-left:2px solid ${NOIR};padding:4px 0 4px 18px;font-family:${SERIF};font-style:italic;font-size:19px;line-height:1.45;color:${NOIR}">« ${e(m.citation.texte).replace(/\n/g, '<br>')} »</div><div style="padding:8px 0 0 20px">${cap(e(m.citation.qui), 10.5)}</div>`, 24)
    : '';

  const points = m.points?.length
    ? ligne(table(m.points.map(([t, d], i) => `<tr><td width="46" style="vertical-align:top;padding:2px 0 16px;font-family:${SERIF};font-size:26px;line-height:1;color:${NOIR}">${['I', 'II', 'III', 'IV', 'V'][i] ?? i + 1}</td><td style="vertical-align:top;padding:0 0 16px;font-family:${POLICE};font-size:14.5px;line-height:1.5;color:#3a3833"><strong style="color:${NOIR}">${e(t)}</strong><br>${e(d)}</td></tr>`).join('')), 10)
    : '';

  const bouton = url
    ? ligne(table(`<tr><td align="center" style="background:${NOIR}"><a href="${e(url)}" style="display:block;padding:17px 20px;font-family:${POLICE};font-size:12.5px;font-weight:700;letter-spacing:2.6px;text-transform:uppercase;color:#fbf8f2;text-decoration:none">${e(m.bouton || 'Voir sur Respray')} &nbsp;&rarr;</a></td></tr>`), m.note ? 24 : 6)
    : '';

  const note = m.note
    ? ligne(table(`<tr><td width="48" style="vertical-align:middle"><img src="${abs('/email/bouclier.png')}" width="38" height="38" alt="" style="display:block;border:0"></td><td style="vertical-align:middle;padding-left:10px;font-family:${SERIF};font-style:italic;font-size:15px;line-height:1.5;color:#3a3833">${e(m.note)}</td></tr>`), 4)
    : '';

  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${e(m.titre)}</title>
<style>@media (max-width:480px){.etiquette{padding:26px 20px 24px!important}.titre{font-size:27px!important}}</style></head>
<body style="margin:0;padding:0;background:${PAPIER};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${PAPIER}">${e(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPIER}"><tr><td align="center" style="padding:28px 12px 36px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:${POLICE};color:${NOIR}">
    <tr><td style="background:${CARTON};border:1px solid ${NOIR};padding:6px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="etiquette" style="border:1px solid ${NOIR};padding:30px 34px 30px">
        ${table(`
          ${ligne(`<div style="text-align:center"><a href="${SITE}" style="text-decoration:none"><img src="${abs('/email/logo.png')}" width="120" alt="respray" style="display:inline-block;border:0;height:auto"></a><div style="padding-top:8px">${cap('Parfums de seconde main &nbsp;·&nbsp; vérifiés', 9.5, SEPIA, 2.6)}</div></div>`, 22)}
          ${filet(26)}
          ${tampon}${titre}
          ${ligne(`<div style="font-family:${POLICE};font-size:15.5px;line-height:1.65;color:#3a3833">${paragraphes}</div>`, 10)}
          ${citation}${photo}${suivi}${recap}${points}${bouton}${note}
          ${filet(16)}
          ${ligne(`<div style="text-align:center;font-family:${SERIF};font-style:italic;font-size:15px;color:${NOIR}">Le parfum de seconde main, sans le doute.</div>`, 0)}`)}
      </td></tr></table>
    </td></tr>
    <tr><td align="center" style="padding:22px 16px 0;font-family:${POLICE}">
      <div style="font-size:12px;line-height:1.7"><a href="${SITE}/commandes" style="color:${SEPIA}">Mes commandes</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${SITE}/activite" style="color:${SEPIA}">Activité</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${SITE}/comment-ca-marche" style="color:${SEPIA}">Comment ça marche</a></div>
      <div style="font-size:11.5px;line-height:1.6;color:#9a9085;padding-top:10px">${e(m.pied)}<br>${e(SOCIETE.nom)} · ${e(SOCIETE.siege)}</div>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
  return {html, texte: modeleBandeau(m).texte};
}

/* le style des e-mails : EMAIL_STYLE=etiquette ou bandeau (par défaut) */
export function modele(m: Mail, style = process.env.EMAIL_STYLE || 'bandeau') {
  return style === 'etiquette' ? modeleEtiquette(m) : modeleBandeau(m);
}


export async function envoyer({a, sujet, type, membreId, contenu}: {a: string; sujet: string; type: string; membreId?: number | null; contenu: {html: string; texte: string}}) {
  const t = transport();
  if (!t) {
    await db.insert(schema.emails).values({membreId: membreId ?? null, a, sujet, type, statut: 'simule'});
    return;
  }
  try {
    await t.sendMail({from: EXPEDITEUR, replyTo: REPONSE, to: a, subject: sujet, html: contenu.html, text: contenu.texte});
    if (process.env.SMTP_HOST === 'json') console.log('E-MAIL (test) :', JSON.stringify({to: a, subject: sujet, text: contenu.texte}));
    await db.insert(schema.emails).values({membreId: membreId ?? null, a, sujet, type, statut: 'envoye'});
  } catch (err) {
    console.error('E-mail non envoyé :', (err as Error).message);
    await db.insert(schema.emails).values({membreId: membreId ?? null, a, sujet, type, statut: 'echec', erreur: (err as Error).message.slice(0, 300)});
  }
}

/* ——— l'e-mail qui accompagne une notification de l'activité ———
   Le texte de la notification donne le message ; l'objet (annonce ou commande, tiré du lien) donne la carte du parfum,
   le suivi et le récapitulatif ; une table de règles donne le titre, la pastille et sa couleur. */
const ESSENTIELS = new Set(['achat', 'vente', 'litige', 'annonce']); // toujours envoyés
const TYPES = new Set(['achat', 'vente', 'litige', 'annonce', 'envie', 'offre', 'message']);

const REGLES: [RegExp, string, string, Ton, string][] = [
  // [motif du texte, titre, pastille, ton, icône]
  [/^Comment s'est passée votre commande/, 'Votre avis compte', 'Avis', 'info', 'etoile'],
  [/^Nouvel avis/, 'Vous avez un nouvel avis', 'Avis', 'ok', 'etoile'],
  [/^Paiement reçu/, 'Paiement reçu, merci', 'Commande payée', 'ok', 'cadenas'],
  [/^Vendu/, 'Vendu ! Il ne reste qu\'à l\'envoyer', 'Vendu', 'ok', 'colis'],
  [/^Pour recevoir vos/, 'Ajoutez votre IBAN pour être payé', 'À faire', 'action', 'banque'],
  [/^Votre colis est parti/, 'Votre parfum est en route', 'Expédié', 'info', 'camion'],
  [/^Votre colis est arrivé/, 'Votre colis vous attend', 'À vérifier', 'action', 'relais'],
  [/^Le colis de la commande \d+ est arrivé/, 'Le colis est arrivé chez l\'acheteur', 'Livré', 'info', 'relais'],
  [/versés pour la commande/, 'Vous avez été payé', 'Versement envoyé', 'ok', 'euro'],
  [/annulée/, 'Commande annulée', 'Annulée', 'alerte', 'croix'],
  [/^Litige de la commande \d+ : vous êtes remboursé/, 'Vous êtes remboursé', 'Remboursé', 'ok', 'retour'],
  [/^Litige de la commande \d+ : l'acheteur est remboursé/, 'Litige : l\'acheteur est remboursé', 'Litige tranché', 'alerte', 'alerte'],
  [/^L'acheteur signale un problème/, 'L\'acheteur signale un problème', 'Litige ouvert', 'alerte', 'alerte'],
  [/conteste le paiement/, 'Contestation bancaire', 'Litige', 'alerte', 'alerte'],
  [/^(Litige|Contestation bancaire) sur la commande/, 'Un litige à trancher', 'Équipe', 'alerte', 'alerte'],
  [/^Votre paiement n'est pas passé/, 'Votre paiement n\'est pas passé', 'Paiement refusé', 'alerte', 'croix'],
  [/^Le virement vers votre banque a échoué/, 'Le virement a échoué', 'À corriger', 'alerte', 'banque'],
  [/^Vos versements sont prêts/, 'Vos versements sont prêts', 'Compte vérifié', 'ok', 'banque'],
  [/^Stripe a besoin d'informations/, 'Stripe a besoin d\'une information', 'À faire', 'action', 'banque'],
  [/est vérifié et en ligne/, 'Votre annonce est en ligne', 'Vérifiée', 'ok', 'bouclier'],
  [/^Votre .* est en ligne\. Pour le mettre en avant/, 'Votre annonce est en ligne', 'Vérifiée', 'ok', 'bouclier'],
  [/n'a pas été publié/, 'Votre annonce n\'a pas été publiée', 'Refusée', 'alerte', 'croix'],
  [/^Une photo est à refaire/, 'Une photo est à refaire', 'À faire', 'action', 'photo'],
  [/^Mise en avant active/, 'Votre annonce est mise en avant', 'Mise en avant', 'ok', 'etoile'],
  [/^Il est arrivé/, 'Il est arrivé', 'Votre envie', 'ok', 'coeur'],
  [/vous propose .* pour votre/, 'Vous avez reçu une offre', 'Offre', 'action', 'etiquette'],
  [/^Offre acceptée/, 'Votre offre est acceptée', 'Offre acceptée', 'ok', 'etiquette'],
  [/^Contre-offre du vendeur/, 'Le vendeur vous fait une contre-offre', 'Contre-offre', 'action', 'etiquette'],
  [/a décliné votre offre/, 'Votre offre n\'a pas été retenue', 'Offre', 'info', 'etiquette'],
  [/accepte votre contre-offre/, 'Contre-offre acceptée', 'Offre acceptée', 'ok', 'etiquette'],
  [/n'a pas retenu votre contre-offre/, 'Contre-offre non retenue', 'Offre', 'info', 'etiquette'],
  [/que vous avez en favori est à/, 'Un prix rien que pour vous', 'Prix proposé', 'ok', 'coeur'],
  [/^Message de/, 'Vous avez un nouveau message', 'Message', 'info', 'bulle'],
];
const BOUTONS: Record<string, string> = {message: 'Lire et répondre', offre: 'Voir l\'offre', envie: 'Voir l\'annonce', annonce: 'Voir mon annonce'};

/* « Message de @lina à propos de X : « … » » : l'intro reste dans le texte, le message devient une bulle */
function separerMessage(texte: string): {texte: string; citation?: {qui: string; texte: string}} {
  const r = texte.match(/^Message de (@\S+) (à propos de .+?) : « ([\s\S]+) »$/);
  return r ? {texte: `${r[1]} vous a écrit, ${r[2]}.`, citation: {qui: r[1], texte: r[3]}} : {texte};
}
const SUIVI_RELAIS = ['Payée', 'Déposée', 'Arrivée', 'Vérifiée', 'Versée'];

async function contexte(lien: string, membreId: number): Promise<Partial<Mail>> {
  const cmd = lien.match(/^\/commandes\/(\d+)/);
  const ann = lien.match(/^\/annonces\/(\d+)|^\/messages\/(\d+)/);
  const annonceId = ann ? Number(ann[1] || ann[2]) : null;
  if (cmd) {
    const c = await db.query.commandes.findFirst({where: eq(schema.commandes.id, Number(cmd[1]))});
    if (!c) return {};
    const a = await db.query.annonces.findFirst({where: eq(schema.annonces.id, c.annonceId)});
    const ph = a ? await db.query.photos.findFirst({where: and(eq(schema.photos.annonceId, a.id), eq(schema.photos.vue, 'face'))}) : null;
    const acheteur = c.acheteurId === membreId;
    const fait = c.verseeLe ? 5 : c.confirmeeLe ? 4 : c.livreeLe ? 3 : c.expedieeLe ? 2 : c.payeeLe ? 1 : 0;
    const fini = ['annulee', 'remboursee'].includes(c.statut);
    return {
      carte: a ? {photo: ph ? `/photos/${ph.fichier}` : null, maison: a.maisonNom, nom: a.parfumNom, details: `${a.ml} ml · ${a.etat === 'neuf' ? 'neuf' : `reste ~${a.niveau} %`} · commande ${c.id}`, prix: eur(acheteur ? c.total : c.prix - c.commission)} : null,
      suivi: !fini && c.mode === 'relais' ? {etapes: SUIVI_RELAIS, fait} : null,
      lignes: acheteur
        ? [['Parfum', eur2(c.prix)], ['Protection acheteur', c.protection ? eur2(c.protection) : 'offerte'], ['Livraison', eur2(c.envoi)], ...(c.assurance ? [['Envoi assuré', eur2(c.assurance)] as [string, string]] : []), ...(c.relais ? [['Point relais', `${c.relais.nom}, ${c.relais.cp}`] as [string, string]] : [])]
        : [['Parfum', eur2(c.prix)], ['Commission Respray', c.commission ? `− ${eur2(c.commission)}` : '0,00 €'], ...(c.mode === 'relais' && c.etiquette ? [['Suivi', c.etiquette] as [string, string]] : [])],
      total: acheteur ? ['Payé', eur2(c.total)] : ['Pour vous', eur2(c.prix - c.commission)],
      note: fini ? undefined : acheteur ? 'Votre argent reste bloqué jusqu\'à ce que vous ayez vérifié le parfum : 7 jours après la livraison. S\'il n\'est pas conforme à l\'annonce, vous êtes remboursé.' : 'Vos 6 photos, vérifiées par l\'équipe, font foi en cas de désaccord : elles prouvent l\'état du flacon avant l\'envoi.',
    };
  }
  if (annonceId) {
    const a = await db.query.annonces.findFirst({where: eq(schema.annonces.id, annonceId)});
    if (!a) return {};
    const ph = await db.query.photos.findFirst({where: and(eq(schema.photos.annonceId, a.id), eq(schema.photos.vue, 'face'))});
    return {carte: {photo: ph ? `/photos/${ph.fichier}` : null, maison: a.maisonNom, nom: a.parfumNom, details: `${a.ml} ml · ${a.etat === 'neuf' ? 'neuf' : `reste ~${a.niveau} %`}`, prix: eur(a.prix)}, note: a.vendeurId === membreId ? undefined : 'Vérifiée par l\'équipe avant d\'être en ligne. Votre paiement reste bloqué, et vous avez 7 jours pour vérifier.'};
  }
  return {};
}

export async function emailActivite(membreId: number, type: string, texte: string, lien: string) {
  if (!TYPES.has(type)) return; // les favoris restent dans l'activité, sans e-mail
  const m = await db.query.membres.findFirst({where: eq(schema.membres.id, membreId)});
  if (!m || m.statut === 'exclu') return;
  if (!ESSENTIELS.has(type) && !m.emailsActivite) return;
  // pas plus d'un e-mail de message toutes les 15 minutes : la conversation se lit sur le site
  if (type === 'message' && (await db.query.emails.findFirst({where: and(eq(schema.emails.membreId, m.id), eq(schema.emails.type, 'message'), gt(schema.emails.creeLe, new Date(Date.now() - 15 * 6e4)))}))) return;
  const r = REGLES.find(([re]) => re.test(texte));
  const titre = r?.[1] ?? 'Du nouveau sur Respray';
  const ctx = await contexte(lien || '', m.id);
  const sujet = type === 'envie' ? texte.split(/(?<=[.!?])\s/)[0].replace(/\.$/, '') : titre;
  await envoyer({
    a: m.email,
    sujet: sujet.slice(0, 110),
    type,
    membreId: m.id,
    contenu: modele({
      titre,
      badge: r?.[2],
      ton: r?.[3] ?? 'info',
      icone: r?.[4] ?? 'spray',
      texte: `Bonjour ${m.prenom || m.pseudo},\n\n${separerMessage(texte).texte}`,
      citation: separerMessage(texte).citation,
      bouton: BOUTONS[type] ?? (lien.startsWith('/commandes') ? 'Voir ma commande' : 'Voir sur Respray'),
      lien: lien || '/activite',
      pied: ESSENTIELS.has(type) ? 'Vous recevez cet e-mail parce qu\'il concerne une de vos commandes ou annonces sur Respray.' : 'Vous recevez cet e-mail parce que vous l\'avez demandé sur Respray. Pour ne plus en recevoir : Mon compte, Mes e-mails.',
      ...ctx,
    }),
  });
}

/* ——— les aperçus (page équipe /equipe/emails) : chaque e-mail, avec l'exemple de démonstration ——— */
export function apercus(style?: string): {nom: string; sujet: string; contenu: {html: string; texte: string}}[] {
  const carte = (prix: string): CarteMail => ({photo: '/demo/a101-face.webp', maison: 'Essential Parfums', nom: 'Bois Impérial', details: '100 ml · reste ~85 % · commande 12', prix});
  const acheteur: Partial<Mail> = {carte: carte('94,85 €'), lignes: [['Parfum', '85,00 €'], ['Protection acheteur', '4,95 €'], ['Livraison', '4,90 €'], ['Point relais', 'Tabac Presse du Centre, 75011']], total: ['Payé', '94,85 €'], note: 'Votre argent reste bloqué jusqu\'à ce que vous ayez vérifié le parfum : 7 jours après la livraison. S\'il n\'est pas conforme à l\'annonce, vous êtes remboursé.'};
  const vendeur: Partial<Mail> = {carte: carte('80,75 €'), lignes: [['Parfum', '85,00 €'], ['Commission Respray', '− 4,25 €'], ['Suivi', 'MR48213977']], total: ['Pour vous', '80,75 €'], note: 'Vos 6 photos, vérifiées par l\'équipe, font foi en cas de désaccord : elles prouvent l\'état du flacon avant l\'envoi.'};
  const annonce: Partial<Mail> = {carte: {photo: '/demo/a101-face.webp', maison: 'Essential Parfums', nom: 'Bois Impérial', details: '100 ml · reste ~85 %', prix: '85 €'}};
  const exemples: [string, string, string, Partial<Mail>][] = [
    ['Achat payé', 'achat', 'Paiement reçu pour Bois Impérial. L\'argent reste bloqué jusqu\'à ce que vous ayez vérifié le parfum.', {...acheteur, suivi: {etapes: SUIVI_RELAIS, fait: 1}}],
    ['Vente', 'vente', 'Vendu : Bois Impérial, 80,75 € pour vous. Imprimez l\'étiquette et déposez le colis en point relais sous 5 jours.', {...vendeur, suivi: {etapes: SUIVI_RELAIS, fait: 1}}],
    ['Colis en route', 'achat', 'Votre colis est parti (suivi MR48213977). Vous serez prévenu à son arrivée au point relais.', {...acheteur, suivi: {etapes: SUIVI_RELAIS, fait: 2}}],
    ['Colis arrivé', 'achat', 'Votre colis est arrivé chez Tabac Presse du Centre. Vous avez 7 jours pour vérifier le parfum : confirmez, ou signalez un problème.', {...acheteur, suivi: {etapes: SUIVI_RELAIS, fait: 3}}],
    ['Versement', 'vente', '80,75 € versés pour la commande 12. Ils arrivent sur votre compte bancaire sous quelques jours.', {...vendeur, suivi: {etapes: SUIVI_RELAIS, fait: 5}, note: undefined}],
    ['Litige ouvert (vendeur)', 'vente', 'L\'acheteur signale un problème sur la commande 12 : Il en reste moins qu\'annoncé. L\'argent reste bloqué ; l\'équipe compare avec vos photos vérifiées et revient vers vous.', {...vendeur, suivi: {etapes: SUIVI_RELAIS, fait: 3}}],
    ['Remboursement', 'achat', 'Litige de la commande 12 : vous êtes remboursé en entier. La photo du niveau reçue montre environ 30 %, contre 85 % sur la photo vérifiée.', {carte: acheteur.carte, lignes: acheteur.lignes, total: ['Remboursé', '94,85 €']}],
    ['Annonce en ligne', 'annonce', 'Votre Bois Impérial est vérifié et en ligne.', annonce],
    ['Annonce refusée', 'annonce', 'Votre Bois Impérial n\'a pas été publié : La photo du dessous ne permet pas de lire le code lot.', annonce],
    ['Envie arrivée', 'envie', 'Il est arrivé : Bois Impérial (Essential Parfums), 100 ml, 85 €. Vérifié par l\'équipe.', {...annonce, note: 'Vérifiée par l\'équipe avant d\'être en ligne. Votre paiement reste bloqué, et vous avez 7 jours pour vérifier.'}],
    ['Offre reçue', 'offre', '@lina vous propose 75 € pour votre Bois Impérial (affiché 85 €). Répondez sous 48 heures.', annonce],
    ['Contre-offre', 'offre', 'Contre-offre du vendeur : Bois Impérial à 80 € (vous proposiez 75 €).', annonce],
    ['Message', 'message', 'Message de @lina à propos de Bois Impérial : « Bonjour, il tient bien sur la peau ? »', annonce],
  ];
  const liste = exemples.map(([nom, type, texte, ctx]) => {
    const r = REGLES.find(([re]) => re.test(texte));
    return {
      nom,
      sujet: type === 'envie' ? texte.split(/(?<=[.!?])\s/)[0].replace(/\.$/, '') : r?.[1] ?? '',
      contenu: modele({titre: r?.[1] ?? 'Du nouveau sur Respray', badge: r?.[2], ton: r?.[3], icone: r?.[4] ?? 'spray', texte: `Bonjour Lina,\n\n${separerMessage(texte).texte}`, citation: separerMessage(texte).citation, bouton: BOUTONS[type] ?? 'Voir ma commande', lien: '/activite', pied: ESSENTIELS.has(type) ? 'Vous recevez cet e-mail parce qu\'il concerne une de vos commandes ou annonces sur Respray.' : 'Vous recevez cet e-mail parce que vous l\'avez demandé sur Respray. Pour ne plus en recevoir : Mon compte, Mes e-mails.', ...ctx}, style),
    };
  });
  liste.unshift(
    {nom: 'Bienvenue', sujet: 'Bienvenue sur Respray', contenu: modele({titre: 'Bienvenue, Lina', badge: 'Compte créé', ton: 'ok', icone: 'spray', texte: 'Votre compte Respray est prêt. Votre pseudo : @lina.', points: [['Vendre en six photos', 'L\'équipe vérifie l\'annonce, et vous touchez votre prix moins 5 % de commission.'], ['Acheter, sans le doute', 'Chaque annonce est vérifiée avant d\'être en ligne, et votre paiement reste bloqué.'], ['7 jours pour vérifier', 'Flacon en main : s\'il n\'est pas conforme à l\'annonce, vous êtes remboursé.']], bouton: 'Estimer mon placard', lien: '/placard', note: 'Respray vérifie chaque annonce avant de la publier : c\'est ce qui fait la différence.', pied: 'Vous recevez cet e-mail parce que vous venez de créer un compte sur Respray.'}, style)},
    {nom: 'Mot de passe oublié', sujet: 'Choisir un nouveau mot de passe', contenu: modele({titre: 'Un nouveau mot de passe', badge: 'Sécurité', ton: 'info', icone: 'cle', texte: 'Bonjour Lina,\n\nVous avez demandé à changer le mot de passe de votre compte Respray. Ce lien est valable une heure, une seule fois.', bouton: 'Choisir un nouveau mot de passe', lien: '/nouveau-mot-de-passe', pied: 'Vous n\'avez rien demandé ? Ignorez cet e-mail : votre mot de passe ne change pas.'}, style)},
  );
  return liste;
}
