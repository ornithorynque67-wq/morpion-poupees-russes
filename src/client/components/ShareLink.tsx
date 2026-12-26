import { useState } from "react";

/** Lien à copier ou à partager avec les applications du téléphone. */
export function ShareLink({ link, title }: { link: string; title: string }) {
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
    <>
      <p className="invite-link">{link}</p>
      <div className="stack">
        <button className="button primary" onClick={copy}>{copied === "yes" ? "Lien copié" : "Copier le lien"}</button>
        {typeof navigator.share === "function" && (
          <button className="button" onClick={() => void navigator.share({ title, url: link }).catch(() => {})}>Partager</button>
        )}
        {copied === "failed" && <p className="notice" role="alert">La copie est bloquée par le navigateur. Sélectionnez le lien ci-dessus.</p>}
      </div>
    </>
  );
}
