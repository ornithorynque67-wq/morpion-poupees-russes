import { useState, type FormEvent } from "react";
import type { Level } from "../../ai/search.ts";
import { variantOf, type Variant } from "../../engine/variants.ts";
import { dayNumber, puzzleOfDay } from "../../puzzle/puzzle.ts";
import { CODE_LENGTH, isValidCode, normalizeCode } from "../../shared/protocol.ts";
import { api } from "../api.ts";
import { useInstall } from "../install.ts";
import { newToken, session } from "../session.ts";
import { LEVEL_NAMES, VARIANT_NAMES } from "../text.ts";
import { newSoloGame } from "../useSolo.ts";
import { VariantField } from "./VariantField.tsx";
import { Doll } from "./Doll.tsx";
import { NameField } from "./NameField.tsx";
import { RulesButton } from "./Rules.tsx";

interface HomeProps {
  onOpen: (code: string) => void;
  onGo: (path: string) => void;
  badLink: boolean;
}

export function Home({ onOpen, onGo, badLink }: HomeProps) {
  const [mode, setMode] = useState<"menu" | "create" | "join" | "solo">("menu");
  const last = session.lastGame();
  const install = useInstall();
  const today = dayNumber(new Date());
  const solvedToday = session.stats().lastPuzzle === today;

  return (
    <main className="home">
      <div className="home-dolls" aria-hidden="true">
        <Doll owner={0} size={3} /><Doll owner={1} size={2} /><Doll owner={0} size={1} />
      </div>
      <h1>Morpion à poupées russes</h1>
      <p className="lead">Alignez vos pions. Les grands avalent les petits, et ce qui est caché peut resurgir.</p>
      {badLink && <p className="notice" role="alert">Ce lien d'invitation est incomplet. Demandez-en un nouveau ou saisissez le code.</p>}

      {mode === "menu" && (
        <div className="stack">
          <button className="button primary" onClick={() => setMode("create")}>Créer une partie</button>
          <button className="button" onClick={() => setMode("join")}>Rejoindre une partie</button>
          <button className="button" onClick={() => setMode("solo")}>Jouer contre l'ordinateur</button>
          <button className="button" onClick={() => onGo("/enigme")}>
            Énigme du jour<span className="button-hint">{solvedToday ? "Résolue, à demain !" : `Gagnez en ${puzzleOfDay(today).moves} coups`}</span>
          </button>
          {last && <button className="button quiet" onClick={() => onOpen(last)}>Reprendre la partie {last}</button>}
          <div className="extras">
            <button className="button quiet" onClick={() => onGo("/tutoriel")}>Tutoriel</button>
            <RulesButton className="button quiet" />
            <button className="button quiet" onClick={() => onGo("/classement")}>Classements</button>
            <button className="button quiet" onClick={() => onGo("/statistiques")}>Statistiques et défis</button>
            <button className="button quiet" onClick={() => onGo("/avis")}>Donner mon avis</button>
            <button className="button quiet" onClick={() => onGo("/confidentialite")}>Confidentialité</button>
            {install && <button className="button quiet" onClick={install}>Installer l'application</button>}
          </div>
        </div>
      )}
      {mode === "create" && <CreateForm onOpen={onOpen} onBack={() => setMode("menu")} />}
      {mode === "join" && <JoinForm onOpen={onOpen} onBack={() => setMode("menu")} />}
      {mode === "solo" && <LevelChoice onSolo={() => onGo("/solo")} onBack={() => setMode("menu")} />}
    </main>
  );
}

const LEVEL_HINTS: Record<Level, string> = {
  easy: "Il joue souvent au hasard",
  medium: "Il bloque vos menaces",
  hard: "Quasi imbattable",
};

function LevelChoice({ onSolo, onBack }: { onSolo: () => void; onBack: () => void }) {
  const saved = session.solo();
  const [variant, setVariant] = useState<Variant>(saved ? variantOf(saved.game.board) : "small");
  const start = (level: Level) => {
    session.saveSolo(newSoloGame(level, variant));
    onSolo();
  };
  return (
    <div className="stack">
      {saved?.game.lastMove && !saved.game.result && (
        <button className="button primary" onClick={onSolo}>
          Reprendre la partie en cours<span className="button-hint">{VARIANT_NAMES[variantOf(saved.game.board)]}, niveau {LEVEL_NAMES[saved.level].toLowerCase()}</span>
        </button>
      )}
      <VariantField value={variant} onChange={setVariant} />
      {(["easy", "medium", "hard"] as const).map((level) => (
        <button key={level} className="button" onClick={() => start(level)}>
          {LEVEL_NAMES[level]}<span className="button-hint">{level === "hard" && variant === "large" ? "Il calcule plusieurs coups d'avance" : LEVEL_HINTS[level]}</span>
        </button>
      ))}
      <button className="button quiet" onClick={onBack}>Retour</button>
    </div>
  );
}

interface FormProps { onOpen: (code: string) => void; onBack: () => void }

function CreateForm({ onOpen, onBack }: FormProps) {
  const [name, setName] = useState(session.name());
  const [variant, setVariant] = useState<Variant>("small");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      const token = newToken();
      const { code } = await api.create(token, name, variant);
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
      <NameField value={name} onChange={setName} ranked />
      <VariantField value={variant} onChange={setVariant} />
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
