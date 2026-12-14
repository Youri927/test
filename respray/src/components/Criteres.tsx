/* Les critères facultatifs d'une envie ou d'une alerte : ce qu'il doit rester au minimum, et le budget livraison
   comprise. Repliés par défaut : le formulaire reste un seul champ tant qu'on ne les ouvre pas. */
export function ChampsCriteres({id}: {id: string}) {
  return (
    <details className="criteres">
      <summary>Préciser la quantité et le budget <small>(facultatif)</small></summary>
      <div className="criteres-champs">
        <label htmlFor={`ml-${id}`}>Il doit rester au moins</label>
        <select id={`ml-${id}`} name="mlMin" className="champ" defaultValue="">
          <option value="">Peu importe</option>
          {[10, 30, 50, 70, 90].map((n) => <option key={n} value={n}>{n} ml</option>)}
        </select>
        <label htmlFor={`budget-${id}`}>Budget maximum, livraison comprise</label>
        <div className="champ-prix"><input id={`budget-${id}`} name="budget" className="champ" inputMode="decimal" placeholder="ex. 75" /><span>€</span></div>
      </div>
    </details>
  );
}
