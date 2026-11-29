import 'server-only';
/* Les e-mails de Respray. Envoi par SMTP (Brevo, la messagerie Hostinger ou un autre service : SMTP_HOST, SMTP_PORT,
   SMTP_USER, SMTP_PASS). Sans SMTP_HOST (développement), rien ne part : l'e-mail est seulement noté comme « simulé ».
   Chaque e-mail laisse une ligne dans la table emails.

   Le modèle : en tête, une illustration animée (GIF, ambiance graphite) selon le message ; puis la pastille d'état, le titre, la carte du parfum,
   avec sa photo, le suivi de la commande, le récapitulatif, le bouclier, un bouton noir. Tableaux et styles en ligne :
   c'est ce que lisent Gmail, Outlook et Apple Mail. Les images sont servies par le site (public/email). */
import nodemailer, {type Transporter} from 'nodemailer';
import {createHash} from 'crypto';
import {readFileSync} from 'fs';
import {join} from 'path';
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

/* une image des e-mails (public/email/…), avec l'empreinte de son contenu dans l'adresse : Gmail et les autres
   messageries gardent les images en cache d'après leur adresse ; quand une image change, son adresse change aussi */
const empreintes = new Map<string, string>();
function image(chemin: string) {
  if (!empreintes.has(chemin)) {
    let v = '';
    try { v = createHash('sha1').update(readFileSync(join(process.cwd(), 'public', chemin))).digest('hex').slice(0, 10); } catch { /* fichier introuvable : adresse sans empreinte */ }
    empreintes.set(chemin, v);
  }
  const v = empreintes.get(chemin);
  return SITE + chemin + (v ? `?v=${v}` : '');
}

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
const GRIS = '#6e6e73';
const TRAIT = '#ece8e1';
const CREME = '#f6f4f0';
const FOND = '#efece6';
const PETROLE = '#1d5c63';

/* l'illustration animée de chaque e-mail (public/email/anim, GIF rendus par tools/emails/animer.cjs) */
const SCENES: Record<string, string> = {
  cadenas: 'cadenas', colis: 'colis', camion: 'colis', relais: 'relais', euro: 'euro', banque: 'euro', retour: 'euro', etoile: 'etoiles',
  bulle: 'bulle', etiquette: 'etiquette', coeur: 'coeur', cle: 'cle', photo: 'photo', alerte: 'alerte', croix: 'alerte', bouclier: 'spray', spray: 'spray',
};

/* une photo d'annonce dans un e-mail : la version JPEG (les messageries ne lisent pas toutes le WebP) */
const photoMail = (l: string) => (l.startsWith('/photos/') ? `${abs(l)}?email=1` : abs(l));
const ligne = (html: string, bas = 24) => `<tr><td style="padding:0 0 ${bas}px 0">${html}</td></tr>`;
const table = (html: string, style = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${style}">${html}</table>`;

export function modele(m: Mail) {
  const url = m.lien ? abs(m.lien) : '';
  const ton = m.ton ?? 'info';
  const [couleur, fond] = TONS[ton];
  const scene = SCENES[m.icone ?? 'spray'] ?? 'spray';
  const paragraphes = m.texte.split(/\n\n+/).map((p) => `<p style="margin:0 0 14px 0">${e(p).replace(/\n/g, '<br>')}</p>`).join('');
  const preheader = m.texte.replace(/^Bonjour[^\n]*\n+/, '').split(/\n/)[0].slice(0, 140);

  // l'illustration animée, en tête de la carte, sur toute sa largeur
  const animation = `<tr><td style="padding:0;line-height:0;font-size:0"><img src="${image(`/email/anim/${scene}.gif`)}" width="580" alt="" style="display:block;width:100%;max-width:580px;height:auto;border:0;border-radius:28px 28px 0 0"></td></tr>`;

  const pastille = m.badge ? ligne(`<span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${fond};color:${couleur};font-size:11.5px;font-weight:700;letter-spacing:.7px;text-transform:uppercase">${e(m.badge)}</span>`, 14) : '';
  const titre = ligne(`<h1 class="titre" style="margin:0;font-size:30px;line-height:1.12;font-weight:700;letter-spacing:-.9px;color:${ENCRE}">${e(m.titre)}</h1>`, 14);

  // le parfum : sa photo, son nom, son prix
  const carte = m.carte
    ? ligne(table(`<tr>
        ${m.carte.photo ? `<td width="104" style="padding:14px 0 14px 14px;vertical-align:middle"><img src="${e(photoMail(m.carte.photo))}" width="90" height="112" alt="" style="display:block;width:90px;height:112px;border-radius:12px;border:0;background:${CREME}"></td>` : ''}
        <td style="padding:16px 18px;vertical-align:middle">
          <div style="font-size:11.5px;color:${GRIS};letter-spacing:.5px;text-transform:uppercase;font-weight:600">${e(m.carte.maison)}</div>
          <div style="font-size:18px;line-height:1.25;font-weight:700;color:${ENCRE};letter-spacing:-.3px;padding:3px 0 5px">${e(m.carte.nom)}</div>
          <div style="font-size:13.5px;line-height:1.45;color:${GRIS}">${e(m.carte.details)}</div>
          ${m.carte.prix ? `<div style="font-size:22px;font-weight:700;color:${ENCRE};letter-spacing:-.4px;padding-top:8px">${e(m.carte.prix)}</div>` : ''}
        </td></tr>`, `border:1px solid ${TRAIT};border-radius:20px`))
    : '';

  const citation = m.citation
    ? ligne(table(`<tr><td style="padding:0 0 6px 4px;font-size:12.5px;font-weight:600;color:${GRIS}">${e(m.citation.qui)}</td></tr><tr><td style="background:${CREME};border-radius:4px 18px 18px 18px;padding:14px 18px;font-size:15.5px;line-height:1.55;color:${ENCRE}">${e(m.citation.texte).replace(/\n/g, '<br>')}</td></tr>`))
    : '';

  /* le suivi : des étapes reliées par un fil, cochées quand elles sont faites, l'étape en cours entourée */
  const suivi = m.suivi
    ? (() => {
        const n = m.suivi.etapes.length;
        const fait = Math.min(m.suivi.fait, n);
        const enCours = n === 5 ? ['Paiement', 'Dépôt du colis en point relais', 'Livraison au point relais', 'Vérification par l\'acheteur', 'Versement au vendeur'][fait] : m.suivi.etapes[fait];
        const largeur = Math.floor(100 / n);
        const rond = (i: number) => (i < fait
          ? `<div style="width:30px;height:30px;line-height:30px;border-radius:15px;background:${PETROLE};color:#ffffff;font-size:14px;font-weight:700;text-align:center;margin:0 auto">&#10003;</div>`
          : i === fait
            ? `<div style="width:24px;height:24px;border-radius:15px;border:3px solid ${PETROLE};background:#ffffff;margin:0 auto;text-align:center;line-height:24px"><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${PETROLE};vertical-align:middle"></span></div>`
            : `<div style="width:26px;height:26px;border-radius:15px;border:2px solid #d9d4cb;background:#ffffff;margin:0 auto"></div>`);
        // le fil derrière les ronds : une demi-cellule de chaque côté
        const fil = (i: number) => `<td width="${largeur}%" style="padding:0;vertical-align:middle"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="50%" style="padding:0"><div style="height:3px;line-height:3px;font-size:0;background:${i === 0 ? 'transparent' : i <= fait ? PETROLE : '#e3ded5'}">&nbsp;</div></td>
            <td style="padding:0">${rond(i)}</td>
            <td width="50%" style="padding:0"><div style="height:3px;line-height:3px;font-size:0;background:${i === n - 1 ? 'transparent' : i < fait ? PETROLE : '#e3ded5'}">&nbsp;</div></td></tr></table></td>`;
        const noms = m.suivi.etapes.map((t, i) => `<td width="${largeur}%" align="center" style="padding:8px 1px 0;font-size:11.5px;line-height:1.25;color:${i <= fait ? ENCRE : '#a19d96'};font-weight:${i === fait ? 700 : 500}">${e(t)}</td>`).join('');
        return ligne(table(`<tr><td style="padding:18px 14px 16px">
            <div style="font-size:12px;font-weight:600;color:${GRIS};text-transform:uppercase;letter-spacing:.6px;padding:0 4px 4px">${fait >= n ? 'Commande terminée' : 'En ce moment'}</div>
            ${fait >= n ? '' : `<div style="font-size:16px;font-weight:700;color:${ENCRE};padding:0 4px 16px">${e(enCours)}</div>`}
            ${table(`<tr>${m.suivi.etapes.map((_, i) => fil(i)).join('')}</tr><tr>${noms}</tr>`)}
          </td></tr>`, `background:${CREME};border-radius:20px`));
      })()
    : '';

  const recap = m.lignes?.length || m.total
    ? ligne(table(`<tr><td style="padding:18px 20px">${table(`${(m.lignes ?? [])
        .map(([k, v]) => `<tr><td style="padding:5px 0;font-size:14px;color:${GRIS}">${e(k)}</td><td align="right" style="padding:5px 0 5px 12px;font-size:14px;color:${ENCRE}">${e(v)}</td></tr>`)
        .join('')}${m.total ? `<tr><td style="padding:12px 0 0;border-top:1px solid ${TRAIT};font-size:15px;font-weight:700;color:${ENCRE}">${e(m.total[0])}</td><td align="right" style="padding:12px 0 0 12px;border-top:1px solid ${TRAIT};font-size:22px;font-weight:700;color:${ENCRE};letter-spacing:-.4px">${e(m.total[1])}</td></tr>` : ''}`)}</td></tr>`, `border:1px solid ${TRAIT};border-radius:20px`))
    : '';

  const points = m.points?.length
    ? ligne(table(m.points
        .map(([t, d], i) => `<tr><td width="48" style="vertical-align:top;padding:0 0 16px"><div style="width:34px;height:34px;line-height:34px;border-radius:17px;background:${PETROLE};color:#ffffff;font-size:15px;font-weight:700;text-align:center">${i + 1}</div></td><td style="vertical-align:top;padding:5px 0 16px;font-size:14.5px;line-height:1.5;color:#3a3a3c"><strong style="color:${ENCRE};font-size:15.5px">${e(t)}</strong><br>${e(d)}</td></tr>`)
        .join('')), 8)
    : '';

  // le bouton : graphite, comme les boutons du site, pleine largeur, facile au doigt
  const bouton = url
    ? ligne(table(`<tr><td align="center" style="border-radius:16px;background:${ENCRE}"><a href="${e(url)}" style="display:block;padding:17px 20px;font-family:${POLICE};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:16px">${e(m.bouton || 'Voir sur Respray')}&nbsp;&nbsp;&rarr;</a></td></tr>`), m.note ? 22 : 4)
    : '';

  const note = m.note
    ? ligne(table(`<tr><td width="58" style="padding:14px 0 14px 16px;vertical-align:middle"><img src="${image('/email/bouclier.png')}" width="40" height="40" alt="" style="display:block;border:0"></td><td style="padding:14px 18px 14px 12px;font-size:13.5px;line-height:1.5;color:#14532d">${e(m.note)}</td></tr>`, 'background:#e6f4ec;border-radius:18px'), 4)
    : '';

  // les trois promesses de Respray, en icônes, sous la carte
  const promesse = (icone: string, t: string) => `<td width="33%" align="center" style="vertical-align:top;padding:0 6px"><img src="${image(`/email/icones/${icone}-info.png`)}" width="40" height="40" alt="" style="display:block;border:0;margin:0 auto 8px"><div style="font-size:12px;line-height:1.35;font-weight:600;color:${ENCRE}">${t}</div></td>`;

  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${e(m.titre)}</title>
<style>@media (max-width:480px){.corps{padding:26px 20px 24px!important}.titre{font-size:25px!important}}</style></head>
<body style="margin:0;padding:0;background:${FOND};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${FOND}">${e(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${FOND}"><tr><td align="center" style="padding:26px 12px 36px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;font-family:${POLICE};color:${ENCRE}">
    <tr><td align="center" style="padding:0 0 22px"><a href="${SITE}" style="text-decoration:none"><img src="${image('/email/logo.png')}" width="112" alt="respray" style="display:block;border:0;height:auto;margin:0 auto"></a></td></tr>
    <tr><td style="background:#ffffff;border-radius:28px;box-shadow:0 18px 40px -26px rgba(20,40,40,.35)">
      ${table(`${animation}<tr><td class="corps" style="padding:30px 30px 28px">${table(`${pastille}${titre}
        ${ligne(`<div style="font-size:15.5px;line-height:1.6;color:#3a3a3c">${paragraphes}</div>`, 10)}
        ${citation}${carte}${suivi}${recap}${points}${bouton}${note}`)}</td></tr>`)}
    </td></tr>
    <tr><td style="padding:28px 8px 0">${table(`<tr>${promesse('bouclier', 'Vérifié avant<br>d\'être en ligne')}${promesse('cadenas', 'Paiement<br>bloqué')}${promesse('relais', '7 jours<br>pour vérifier')}</tr>`)}</td></tr>
    <tr><td align="center" style="padding:26px 16px 0">
      <div style="font-size:12px;line-height:1.7"><a href="${SITE}/commandes" style="color:${GRIS};text-decoration:underline">Mes commandes</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${SITE}/activite" style="color:${GRIS};text-decoration:underline">Activité</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${SITE}/comment-ca-marche" style="color:${GRIS};text-decoration:underline">Comment ça marche</a></div>
      <div style="font-size:11.5px;line-height:1.6;color:#9a968f;padding-top:12px">${e(m.pied)}<br>${e(SOCIETE.nom)} · ${e(SOCIETE.siege)}</div>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const brut = [
    m.titre,
    '',
    m.texte,
    m.citation ? `\n${m.citation.qui} : « ${m.citation.texte} »` : '',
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
  [/^Commande \d+ confirmée/, 'Vente confirmée', 'Confirmée', 'ok', 'euro'],
  [/annulée/, 'Commande annulée', 'Annulée', 'alerte', 'croix'],
  [/^Un avis a été signalé/, 'Un avis a été signalé', 'Équipe', 'action', 'etoile'],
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

/* le libellé du bouton, d'après le type et la page où il mène */
function boutonPour(type: string, lien: string, texte = '') {
  if (BOUTONS[type]) return BOUTONS[type];
  if (lien.includes('#avis')) return 'Laisser un avis';
  if (lien.startsWith('/compte/versements')) return /IBAN/.test(texte) && !/Vérifiez/.test(texte) ? 'Ajouter mon IBAN' : 'Mes versements';
  if (lien.startsWith('/vendeur/')) return 'Voir l\'avis';
  if (lien.startsWith('/equipe')) return 'Ouvrir l\'espace équipe';
  if (lien.startsWith('/commandes')) return 'Voir ma commande';
  if (lien.startsWith('/annonces')) return 'Voir l\'annonce';
  return 'Voir sur Respray';
}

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
      bouton: boutonPour(type, lien || '', texte),
      lien: lien || '/activite',
      pied: ESSENTIELS.has(type) ? 'Vous recevez cet e-mail parce qu\'il concerne une de vos commandes ou annonces sur Respray.' : 'Vous recevez cet e-mail parce que vous l\'avez demandé sur Respray. Pour ne plus en recevoir : Mon compte, Mes e-mails.',
      ...ctx,
    }),
  });
}

/* ——— les aperçus (page équipe /equipe/emails) : chaque e-mail, avec l'exemple de démonstration ——— */
export function apercus(): {groupe?: string; nom: string; sujet: string; contenu: {html: string; texte: string}}[] {
  const carte = (prix: string): CarteMail => ({photo: '/demo/a101-face.webp', maison: 'Essential Parfums', nom: 'Bois Impérial', details: '100 ml · reste ~85 % · commande 12', prix});
  const acheteur: Partial<Mail> = {carte: carte('94,85 €'), lignes: [['Parfum', '85,00 €'], ['Protection acheteur', '4,95 €'], ['Livraison', '4,90 €'], ['Point relais', 'Tabac Presse du Centre, 75011']], total: ['Payé', '94,85 €'], note: 'Votre argent reste bloqué jusqu\'à ce que vous ayez vérifié le parfum : 7 jours après la livraison. S\'il n\'est pas conforme à l\'annonce, vous êtes remboursé.'};
  const vendeur: Partial<Mail> = {carte: carte('80,75 €'), lignes: [['Parfum', '85,00 €'], ['Commission Respray', '− 4,25 €'], ['Suivi', 'MR48213977']], total: ['Pour vous', '80,75 €'], note: 'Vos 6 photos, vérifiées par l\'équipe, font foi en cas de désaccord : elles prouvent l\'état du flacon avant l\'envoi.'};
  const annonce: Partial<Mail> = {carte: {photo: '/demo/a101-face.webp', maison: 'Essential Parfums', nom: 'Bois Impérial', details: '100 ml · reste ~85 %', prix: '85 €'}};
  const lienExemple = (type: string, nom: string, texte: string) =>
    /avis/i.test(nom) && type === 'achat' ? '/commandes/12#avis' : /IBAN|Versements|Stripe|Virement/.test(nom) ? '/compte/versements' : nom === 'Nouvel avis' ? '/vendeur/lea.parfums#avis-4' : type === 'litige' ? '/equipe/commandes' : type === 'annonce' || type === 'envie' || type === 'offre' ? '/annonces/12' : /commande 12|Commande 12|Paiement reçu|colis|Vendu/i.test(texte) ? '/commandes/12' : '/activite';
  const fin: Partial<Mail> = {...acheteur, suivi: {etapes: SUIVI_RELAIS, fait: 4}, note: undefined};
  const sans: Partial<Mail> = {};
  // [groupe, nom, type, texte de la notification, contexte] : tous les e-mails que le site peut envoyer
  const exemples: [string, string, string, string, Partial<Mail>][] = [
    ['Acheteur', 'Paiement reçu', 'achat', 'Paiement reçu pour Bois Impérial. L\'argent reste bloqué jusqu\'à ce que vous ayez vérifié le parfum.', {...acheteur, suivi: {etapes: SUIVI_RELAIS, fait: 1}}],
    ['Acheteur', 'Paiement refusé', 'achat', 'Votre paiement n\'est pas passé : la banque a refusé la carte. Vous pouvez réessayer avec une autre carte.', annonce],
    ['Acheteur', 'Colis en route', 'achat', 'Votre colis est parti (suivi MR48213977). Vous serez prévenu à son arrivée au point relais.', {...acheteur, suivi: {etapes: SUIVI_RELAIS, fait: 2}}],
    ['Acheteur', 'Colis arrivé', 'achat', 'Votre colis est arrivé chez Tabac Presse du Centre. Vous avez 7 jours pour vérifier le parfum : confirmez, ou signalez un problème.', {...acheteur, suivi: {etapes: SUIVI_RELAIS, fait: 3}}],
    ['Acheteur', 'Demande d\'avis', 'achat', 'Comment s\'est passée votre commande avec @lea.parfums ? Un avis (deux clics) aide les prochains acheteurs, et le vendeur.', fin],
    ['Acheteur', 'Commande annulée', 'achat', 'Commande 12 annulée : le colis n\'a pas été déposé sous 5 jours. Vous êtes remboursé en entier (sous 5 à 10 jours sur votre carte).', {carte: acheteur.carte, lignes: acheteur.lignes, total: ['Remboursé', '94,85 €']}],
    ['Acheteur', 'Litige : remboursé', 'achat', 'Litige de la commande 12 : vous êtes remboursé en entier. La photo du niveau reçue montre environ 30 %, contre 85 % sur la photo vérifiée.', {carte: acheteur.carte, lignes: acheteur.lignes, total: ['Remboursé', '94,85 €']}],
    ['Acheteur', 'Envie arrivée', 'envie', 'Il est arrivé : Bois Impérial (Essential Parfums), 100 ml, 85 €. Vérifié par l\'équipe.', {...annonce, note: 'Vérifiée par l\'équipe avant d\'être en ligne. Votre paiement reste bloqué, et vous avez 7 jours pour vérifier.'}],
    ['Acheteur', 'Prix pour un favori', 'offre', 'Le Bois Impérial que vous avez en favori est à 78 € pour vous (au lieu de 85 €), pendant 48 heures.', annonce],
    ['Acheteur', 'Offre acceptée', 'offre', 'Offre acceptée : Bois Impérial à 78 € pour vous, pendant 48 heures.', annonce],
    ['Acheteur', 'Contre-offre', 'offre', 'Contre-offre du vendeur : Bois Impérial à 80 € (vous proposiez 75 €).', annonce],
    ['Acheteur', 'Offre déclinée', 'offre', 'Le vendeur a décliné votre offre de 70 € pour Bois Impérial. Le prix affiché reste 85 €.', annonce],
    ['Vendeur', 'Annonce en ligne', 'annonce', 'Votre Bois Impérial est vérifié et en ligne.', annonce],
    ['Vendeur', 'Annonce en ligne (mise en avant à régler)', 'annonce', 'Votre Bois Impérial est en ligne. Pour le mettre en avant comme demandé, réglez la mise en avant depuis votre compte.', annonce],
    ['Vendeur', 'Photo à refaire', 'annonce', 'Une photo est à refaire pour votre Bois Impérial : le dessous du flacon (le code lot doit se lire).', annonce],
    ['Vendeur', 'Annonce refusée', 'annonce', 'Votre Bois Impérial n\'a pas été publié : La photo du dessous ne permet pas de lire le code lot.', annonce],
    ['Vendeur', 'Mise en avant active', 'annonce', 'Mise en avant active pour 7 jours.', annonce],
    ['Vendeur', 'Offre reçue', 'offre', '@lina vous propose 75 € pour votre Bois Impérial (affiché 85 €). Répondez sous 48 heures.', annonce],
    ['Vendeur', 'Contre-offre acceptée', 'offre', '@lina accepte votre contre-offre : Bois Impérial à 80 €.', annonce],
    ['Vendeur', 'Contre-offre non retenue', 'offre', '@lina n\'a pas retenu votre contre-offre pour Bois Impérial.', annonce],
    ['Vendeur', 'Vendu', 'vente', 'Vendu : Bois Impérial, 80,75 € pour vous. Imprimez l\'étiquette et déposez le colis en point relais sous 5 jours.', {...vendeur, suivi: {etapes: SUIVI_RELAIS, fait: 1}}],
    ['Vendeur', 'Ajouter son IBAN', 'vente', 'Pour recevoir vos 80,75 €, ajoutez votre IBAN (2 minutes, vérifié par Stripe).', sans],
    ['Vendeur', 'Colis arrivé chez l\'acheteur', 'vente', 'Le colis de la commande 12 est arrivé. L\'acheteur a 7 jours pour vérifier ; ensuite, l\'argent vous est versé.', {...vendeur, suivi: {etapes: SUIVI_RELAIS, fait: 3}}],
    ['Vendeur', 'Vente confirmée', 'vente', 'Commande 12 confirmée : 80,75 € vous seront versés lundi 7 décembre, avec vos autres ventes de la semaine.', {...vendeur, suivi: {etapes: SUIVI_RELAIS, fait: 4}}],
    ['Vendeur', 'Versement envoyé', 'vente', '80,75 € versés pour la commande 12. Ils arrivent sur votre compte bancaire sous quelques jours. Vos obligations fiscales : respray.fr/obligations-fiscales', {...vendeur, suivi: {etapes: SUIVI_RELAIS, fait: 5}, note: undefined}],
    ['Vendeur', 'Nouvel avis', 'vente', 'Nouvel avis de @lina : ★★★★★ « Flacon conforme, très bien emballé. ». Vous pouvez y répondre une fois.', sans],
    ['Vendeur', 'Commande annulée', 'vente', 'Commande 12 annulée : l\'acheteur a annulé avant l\'envoi. L\'annonce est de nouveau en ligne.', annonce],
    ['Vendeur', 'Litige ouvert', 'vente', 'L\'acheteur signale un problème sur la commande 12 : Il en reste moins qu\'annoncé. L\'argent reste bloqué ; l\'équipe compare avec vos photos vérifiées et revient vers vous.', {...vendeur, suivi: {etapes: SUIVI_RELAIS, fait: 3}}],
    ['Vendeur', 'Litige : acheteur remboursé', 'vente', 'Litige de la commande 12 : l\'acheteur est remboursé. La photo du niveau reçue montre environ 30 %, contre 85 % sur la photo vérifiée.', {carte: vendeur.carte}],
    ['Vendeur', 'Contestation bancaire', 'vente', 'La banque de l\'acheteur conteste le paiement de la commande 12. Le versement est suspendu ; vos photos vérifiées serviront de preuve.', {carte: vendeur.carte}],
    ['Vendeur', 'Versements prêts', 'vente', 'Vos versements sont prêts : vos ventes confirmées vous sont versées automatiquement chaque lundi.', sans],
    ['Vendeur', 'Stripe demande une information', 'vente', 'Stripe a besoin d\'informations pour continuer vos versements.', sans],
    ['Vendeur', 'Virement échoué', 'vente', 'Le virement vers votre banque a échoué (IBAN fermé). Vérifiez votre IBAN dans vos versements.', sans],
    ['Tous', 'Nouveau message', 'message', 'Message de @lina à propos de Bois Impérial : « Bonjour, il tient bien sur la peau ? »', annonce],
    ['Équipe', 'Litige à trancher', 'litige', 'Litige sur la commande 12 : Il en reste moins qu\'annoncé', {carte: acheteur.carte}],
    ['Équipe', 'Contestation à traiter', 'litige', 'Contestation bancaire sur la commande 12 (fraude) : à traiter dans Stripe, avec les photos vérifiées.', {carte: acheteur.carte}],
    ['Équipe', 'Avis signalé', 'litige', 'Un avis a été signalé (avis 4).', sans],
  ];
  const liste = exemples.map(([groupe, nom, type, texte, ctx]) => {
    const r = REGLES.find(([re]) => re.test(texte));
    return {
      groupe,
      nom,
      sujet: type === 'envie' ? texte.split(/(?<=[.!?])\s/)[0].replace(/\.$/, '') : r?.[1] ?? '',
      contenu: modele({titre: r?.[1] ?? 'Du nouveau sur Respray', badge: r?.[2], ton: r?.[3], icone: r?.[4] ?? 'spray', texte: `Bonjour Lina,\n\n${separerMessage(texte).texte}`, citation: separerMessage(texte).citation, bouton: boutonPour(type, lienExemple(type, nom, texte), texte), lien: lienExemple(type, nom, texte), pied: ESSENTIELS.has(type) ? 'Vous recevez cet e-mail parce qu\'il concerne une de vos commandes ou annonces sur Respray.' : 'Vous recevez cet e-mail parce que vous l\'avez demandé sur Respray. Pour ne plus en recevoir : Mon compte, Mes e-mails.', ...ctx}),
    };
  });
  liste.unshift(
    {groupe: 'Compte', nom: 'Bienvenue', sujet: 'Bienvenue sur Respray', contenu: modele({titre: 'Bienvenue, Lina', badge: 'Compte créé', ton: 'ok', icone: 'spray', texte: 'Votre compte Respray est prêt. Votre pseudo : @lina.', points: [['Vendre en six photos', 'L\'équipe vérifie l\'annonce, et vous touchez votre prix moins 5 % de commission.'], ['Acheter, sans le doute', 'Chaque annonce est vérifiée avant d\'être en ligne, et votre paiement reste bloqué.'], ['7 jours pour vérifier', 'Flacon en main : s\'il n\'est pas conforme à l\'annonce, vous êtes remboursé.']], bouton: 'Estimer mon placard', lien: '/placard', note: 'Respray vérifie chaque annonce avant de la publier : c\'est ce qui fait la différence.', pied: 'Vous recevez cet e-mail parce que vous venez de créer un compte sur Respray.'})},
    {groupe: 'Compte', nom: 'Mot de passe oublié', sujet: 'Choisir un nouveau mot de passe', contenu: modele({titre: 'Un nouveau mot de passe', badge: 'Sécurité', ton: 'info', icone: 'cle', texte: 'Bonjour Lina,\n\nVous avez demandé à changer le mot de passe de votre compte Respray. Ce lien est valable une heure, une seule fois.', bouton: 'Choisir un nouveau mot de passe', lien: '/nouveau-mot-de-passe', pied: 'Vous n\'avez rien demandé ? Ignorez cet e-mail : votre mot de passe ne change pas.'})},
  );
  return liste;
}
