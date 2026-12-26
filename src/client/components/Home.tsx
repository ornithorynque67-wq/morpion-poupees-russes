import { useState, type FormEvent } from "react";
import { CODE_LENGTH, isValidCode, normalizeCode } from "../../shared/protocol.ts";
import { api } from "../api.ts";
import { useInstall } from "../install.ts";
import { newToken, session } from "../session.ts";
import { Doll } from "./Doll.tsx";
import { NameField } from "./NameField.tsx";
import { RulesButton } from "./Rules.tsx";

export function Home({ onOpen, badLink }: { onOpen: (code: string) => void; badLink: boolean }) {
  const [mode, setMode] = useState<"menu" | "create" | "join">("menu");
  const last = session.lastGame();
  const install = useInstall();

  return (
    <main className="home">
      <div className="home-dolls" aria-hidden="true">
        <Doll owner={0} size={3} /><Doll owner={1} size={2} /><Doll owner={0} size={1} />
      </div>
      <h1>Morpion à poupées russes</h1>
      <p className="lead">Alignez trois pions. Les grands avalent les petits, et ce qui est caché peut resurgir.</p>
      {badLink && <p className="notice" role="alert">Ce lien d'invitation est incomplet. Demandez-en un nouveau ou saisissez le code.</p>}

      {mode === "menu" && (
        <div className="stack">
          <button className="button primary" onClick={() => setMode("create")}>Créer une partie</button>
          <button className="button" onClick={() => setMode("join")}>Rejoindre une partie</button>
          {last && <button className="button quiet" onClick={() => onOpen(last)}>Reprendre la partie {last}</button>}
          {install && <button className="button quiet" onClick={install}>Installer l'application</button>}
          <RulesButton className="button quiet" />
        </div>
      )}
      {mode === "create" && <CreateForm onOpen={onOpen} onBack={() => setMode("menu")} />}
      {mode === "join" && <JoinForm onOpen={onOpen} onBack={() => setMode("menu")} />}
    </main>
  );
}

interface FormProps { onOpen: (code: string) => void; onBack: () => void }

function CreateForm({ onOpen, onBack }: FormProps) {
  const [name, setName] = useState(session.name());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      const token = newToken();
      const { code } = await api.create(token, name);
      session.saveName(name.trim());
      session.saveToken(code, token);
      onOpen(code);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <NameField value={name} onChange={setName} />
      {failed && <p className="notice" role="alert">La partie n'a pas pu être créée. Vérifiez votre connexion, puis réessayez.</p>}
      <button className="button primary" disabled={busy || !name.trim()}>{busy ? "Création…" : "Créer la partie"}</button>
      <button type="button" className="button quiet" onClick={onBack}>Retour</button>
    </form>
  );
}

function JoinForm({ onOpen, onBack }: FormProps) {
  const [code, setCode] = useState("");
  const complete = code.length === CODE_LENGTH;
  const valid = isValidCode(code);

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (valid) onOpen(code); }}>
      <label className="field">
        <span>Code d'invitation</span>
        <input className="code-input" value={code} onChange={(e) => setCode(normalizeCode(e.target.value))}
          placeholder="ABC234" autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} />
      </label>
      {complete && !valid && <p className="notice" role="alert">Un code ne contient jamais I, L, O, 0 ni 1. Vérifiez la saisie.</p>}
      <button className="button primary" disabled={!valid}>Continuer</button>
      <button type="button" className="button quiet" onClick={onBack}>Retour</button>
    </form>
  );
}
