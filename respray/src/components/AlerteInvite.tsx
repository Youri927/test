'use client';
/* « Me prévenir » pour un visiteur sans compte : le bouton ouvre, sur place, un petit formulaire avec la recherche
   déjà renseignée et un seul champ, l'e-mail. Après l'envoi, le message de confirmation remplace le formulaire.
   Sans JavaScript, <details> s'ouvre quand même et le formulaire part normalement. */
import {useActionState, useRef} from 'react';
import {creerAlerte, type EtatAlerte} from '@/app/actions/alertes';
import {ChampsCriteres} from '@/components/Criteres';

export function AlerteInvite({parfumId, texte, quoi, libelle}: {parfumId?: number; texte?: string; quoi: string; libelle: string}) {
  const [etat, envoyer, enCours] = useActionState<EtatAlerte, FormData>(creerAlerte, {});
  const champ = useRef<HTMLInputElement>(null);
  if (etat.ok) return <p className="envie-ok alerte-ok" role="status">✓ {etat.ok}</p>;
  return (
    <details className="alerte-invite" open={!!etat.erreur} onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && setTimeout(() => champ.current?.focus(), 30)}>
      <summary className="btn btn-noir">{libelle}</summary>
      <form action={envoyer} className="alerte-form">
        {parfumId ? <input type="hidden" name="parfumId" value={parfumId} /> : <input type="hidden" name="texte" value={texte} />}
        <p className="alerte-quoi">Alerte pour <strong>« {quoi} »</strong></p>
        <label className="vh" htmlFor={`alerte-${parfumId ?? 't'}`}>Votre adresse e-mail</label>
        <div className="alerte-ligne">
          <input ref={champ} id={`alerte-${parfumId ?? 't'}`} name="email" type="email" inputMode="email" autoComplete="email" required className="champ" placeholder="votre@email.fr" defaultValue={etat.email} />
          <button className="btn btn-noir" type="submit" disabled={enCours}>{enCours ? 'Envoi…' : 'Me prévenir'}</button>
        </div>
        <ChampsCriteres id={`a-${parfumId ?? 't'}`} />
        <input className="vh" tabIndex={-1} autoComplete="off" name="site" aria-hidden="true" />
        {etat.erreur ? <p className="erreur" role="alert">{etat.erreur}</p> : null}
        <p className="aide">Un seul e-mail, dès qu&apos;une annonce vérifiée correspond. Valable 30 jours, prolongeable. Sans compte, sans newsletter, annulable à tout moment.</p>
      </form>
    </details>
  );
}
