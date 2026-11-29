'use client';
/* Un bouton d'envoi qui se bloque pendant l'envoi : un seul clic part, même si on clique deux fois. */
import {useFormStatus} from 'react-dom';

export function BoutonEnvoi({children, enCours, className}: {children: React.ReactNode; enCours: string; className?: string}) {
  const {pending} = useFormStatus();
  return <button className={className} type="submit" disabled={pending} aria-busy={pending}>{pending ? enCours : children}</button>;
}
