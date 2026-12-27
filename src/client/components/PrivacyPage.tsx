import { useState } from "react";
import { session } from "../session.ts";
import { setTracking } from "../tracking.ts";
import { Shell } from "./Shell.tsx";

export function PrivacyPage({ onLeave }: { onLeave: () => void }) {
  const [allowed, setAllowed] = useState(session.trackingAllowed());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function change() {
    setBusy(true);
    setFailed(false);
    try {
      await setTracking(!allowed);
      setAllowed(!allowed);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <Shell title="" toast={null} onLeave={onLeave}>
      <main className="page">
        <h1>Confidentialité</h1>
        <p>Pas de compte, pas d'adresse e-mail, pas de publicité, et rien n'est vendu.</p>
        <h2>Mesure d'audience</h2>
        <p>
          Pour améliorer le jeu, son créateur compte combien d'appareils jouent, à quels modes, à quelles heures, et
          s'ils reviennent. Votre appareil reçoit pour cela un numéro tiré au hasard, sans lien avec votre pseudo.
          Les passages sont effacés après 60 jours, et le numéro après 13 mois.
        </p>
        <button className="button" disabled={busy} onClick={change}>
          {allowed ? "Refuser la mesure d'audience" : "Accepter la mesure d'audience"}
        </button>
        <p className="lead" role="status">
          {allowed ? "Elle est active sur cet appareil." : "Elle est refusée sur cet appareil, et ses passages ont été effacés."}
        </p>
        {failed && <p className="notice" role="alert">Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.</p>}
        <h2>Ce que le jeu enregistre</h2>
        <ul className="plain">
          <li><strong>Classements :</strong> votre pseudo et vos résultats à distance, visibles par tous dans le classement général. Ils sont effacés après un an sans jouer.</li>
          <li><strong>Parties à distance :</strong> effacées sept jours après la dernière activité.</li>
          <li><strong>Avis :</strong> votre note et votre message, lus par le créateur, sans votre pseudo.</li>
          <li><strong>Sur votre appareil :</strong> statistiques, défis et parties contre l'ordinateur. Effacer les données du navigateur les supprime.</li>
        </ul>
        <p className="lead">L'application est hébergée par Cloudflare, qui traite les adresses techniques nécessaires à la connexion.</p>
      </main>
    </Shell>
  );
}
