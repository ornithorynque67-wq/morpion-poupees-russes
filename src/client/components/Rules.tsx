import { useRef } from "react";

export function RulesButton({ className }: { className: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>Règles</button>
      <dialog ref={dialog} className="rules" aria-label="Règles du jeu"
        onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
        <div className="rules-body">
          <h2>Règles du jeu</h2>
          <p>Sur le plateau 3×3, alignez trois pions visibles de votre couleur : en ligne, en colonne ou en diagonale.</p>
          <ul>
            <li>Chacun dispose de 2 petits pions (les bébés tout ronds), 2 moyens et 2 grands (ceux qui portent une couronne).</li>
            <li>À votre tour, posez un pion de votre réserve ou déplacez un de vos pions visibles.</li>
            <li>Un pion peut en recouvrir un autre, de n'importe quelle couleur, s'il est strictement plus grand.</li>
            <li>Un pion recouvert reste en place et ne peut plus bouger.</li>
          </ul>
          <h3>Attention au dévoilement</h3>
          <p>
            Soulever un pion fait réapparaître celui du dessous. Si une ligne adverse apparaît, votre adversaire
            gagne aussitôt, même si votre coup vous donnait une ligne ou bloquait la sienne.
          </p>
          <h3>Plateau 4×4</h3>
          <p>
            Les règles sont les mêmes, avec quatre pions à aligner. Chacun a 12 pions : 3 petits, 3 moyens, 3 grands
            et 3 géants (la grande coiffe ronde), qui recouvrent tous les autres.
          </p>
          <h3>Match nul</h3>
          <p>La partie est nulle quand la même position, pions cachés compris, revient trois fois avec le même joueur au trait.</p>
          <button className="button primary" onClick={() => dialog.current?.close()}>Fermer</button>
        </div>
      </dialog>
    </>
  );
}
