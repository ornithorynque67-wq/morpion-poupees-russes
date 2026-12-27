import { useState, type FormEvent } from "react";
import { FEEDBACK_MAX_LENGTH } from "../../shared/insights.ts";
import { api } from "../api.ts";
import { Shell } from "./Shell.tsx";

const RATINGS = ["Décevant", "Moyen", "Bien", "Très bien", "Excellent"];

export function FeedbackPage({ onLeave }: { onLeave: () => void }) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [state, setState] = useState<"writing" | "busy" | "failed" | "sent">("writing");

  async function send(event: FormEvent) {
    event.preventDefault();
    setState("busy");
    try {
      await api.sendFeedback(rating, text);
      setState("sent");
    } catch {
      setState("failed");
    }
  }

  return (
    <Shell title="" toast={null} onLeave={onLeave}>
      <main className="page">
        {state === "sent" ? (
          <>
            <h1>Merci !</h1>
            <p className="lead" role="status">Votre avis a bien été envoyé au créateur du jeu.</p>
            <button className="button primary" onClick={onLeave}>Retour à l'accueil</button>
          </>
        ) : (
          <form className="stack" onSubmit={send}>
            <h1>Votre avis</h1>
            <fieldset className="stars">
              <legend>{rating ? RATINGS[rating - 1] : "Que pensez-vous du jeu ?"}</legend>
              {RATINGS.map((label, i) => (
                <label key={label} className={i < rating ? "is-on" : ""}>
                  <input type="radio" name="rating" aria-label={`${i + 1} sur 5, ${label}`} checked={rating === i + 1} onChange={() => setRating(i + 1)} />★
                </label>
              ))}
            </fieldset>
            <label className="field">
              <span>Une idée, un problème ? (facultatif)</span>
              <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={FEEDBACK_MAX_LENGTH} rows={5} />
            </label>
            <p className="lead">Le créateur lira ce message sans savoir qui l'a écrit. N'y mettez rien de personnel.</p>
            {state === "failed" && <p className="notice" role="alert">L'avis n'est pas parti. Vérifiez votre connexion, puis réessayez.</p>}
            <button className="button primary" disabled={!rating || state === "busy"}>{state === "busy" ? "Envoi…" : "Envoyer mon avis"}</button>
          </form>
        )}
      </main>
    </Shell>
  );
}
