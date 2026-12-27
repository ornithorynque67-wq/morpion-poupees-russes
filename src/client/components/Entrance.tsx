import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Variant } from "../../engine/variants.ts";
import type { RoomLookup } from "../../shared/protocol.ts";
import { api } from "../api.ts";
import { newToken, session } from "../session.ts";
import { VARIANT_NAMES } from "../text.ts";
import { NameField } from "./NameField.tsx";
import { Room } from "./Room.tsx";

type Step = "loading" | "unreachable" | RoomLookup["status"];

/** Décide, pour un code donné, entre jouer, rejoindre ou expliquer pourquoi c'est impossible. */
export function Entrance({ code, onLeave }: { code: string; onLeave: () => void }) {
  const [token] = useState(() => session.token(code) ?? newToken());
  const [step, setStep] = useState<Step>("loading");
  const [host, setHost] = useState({ hostName: "", variant: "small" as Variant });

  const check = useCallback(async () => {
    setStep("loading");
    try {
      const found = await api.lookup(code, token);
      if (found.status === "open") setHost(found);
      if (found.status === "missing") session.forget(code);
      setStep(found.status);
    } catch {
      setStep("unreachable");
    }
  }, [code, token]);

  useEffect(() => void check(), [check]);

  useEffect(() => {
    if (step === "seated") session.saveLastGame(code);
  }, [step, code]);

  if (step === "seated") return <Room code={code} token={token} onLeave={onLeave} onGone={check} />;
  if (step === "loading") return <main className="home"><p className="lead" role="status">Ouverture de la partie {code}…</p></main>;
  if (step === "open") {
    return <JoinRoom code={code} token={token} {...host} onJoined={setStep} onLeave={onLeave} />;
  }

  const [title, text] = {
    full: ["Partie complète", "Deux joueurs occupent déjà cette partie. Si vous étiez l'un d'eux, rouvrez le lien dans le navigateur utilisé au départ."],
    missing: ["Partie introuvable", `Aucune partie ne porte le code ${code}. Les parties sont effacées après sept jours sans activité.`],
    unreachable: ["Serveur injoignable", "Vérifiez votre connexion internet, puis réessayez."],
  }[step];
  return (
    <main className="home">
      <h1>{title}</h1>
      <p className="lead">{text}</p>
      <div className="stack">
        {step === "unreachable" && <button className="button primary" onClick={check}>Réessayer</button>}
        <button className="button" onClick={onLeave}>Retour à l'accueil</button>
      </div>
    </main>
  );
}

interface JoinRoomProps {
  code: string; token: string; hostName: string; variant: Variant;
  onJoined: (step: Step) => void; onLeave: () => void;
}

function JoinRoom({ code, token, hostName, variant, onJoined, onLeave }: JoinRoomProps) {
  const [name, setName] = useState(session.name());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    session.saveToken(code, token);
    session.saveName(name.trim());
    try {
      const { result } = await api.join(code, token, name);
      onJoined(result === "joined" ? "seated" : result);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <main className="home">
      <h1>{hostName} vous attend</h1>
      <p className="lead">Plateau {VARIANT_NAMES[variant]}, partie {code}</p>
      <form className="stack" onSubmit={submit}>
        <NameField value={name} onChange={setName} ranked />
        {failed && <p className="notice" role="alert">Impossible de rejoindre la partie. Vérifiez votre connexion, puis réessayez.</p>}
        <button className="button primary" disabled={busy || !name.trim()}>{busy ? "Connexion…" : "Rejoindre la partie"}</button>
        <button type="button" className="button quiet" onClick={onLeave}>Retour à l'accueil</button>
      </form>
    </main>
  );
}
