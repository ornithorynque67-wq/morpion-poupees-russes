import { useState } from "react";

export function Invite({ code }: { code: string }) {
  const link = `${location.origin}/p/${code}`;
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <main className="home">
      <h1>Invitez votre adversaire</h1>
      <p className="lead">Envoyez-lui le lien ou dictez-lui ce code. La partie démarre dès son arrivée.</p>
      <p className="big-code" aria-label={`Code ${[...code].join(" ")}`}>{code}</p>
      <p className="invite-link">{link}</p>
      <div className="stack">
        <button className="button primary" onClick={copy}>{copied === "yes" ? "Lien copié" : "Copier le lien"}</button>
        {typeof navigator.share === "function" && (
          <button className="button" onClick={() => void navigator.share({ title: "Morpion à poupées russes", url: link }).catch(() => {})}>
            Partager
          </button>
        )}
        {copied === "failed" && <p className="notice" role="alert">La copie est bloquée par le navigateur. Sélectionnez le lien ci-dessus.</p>}
      </div>
      <p className="waiting" role="status"><span className="pulse" />En attente du deuxième joueur</p>
    </main>
  );
}
