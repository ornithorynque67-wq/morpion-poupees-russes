import { useState, type FormEvent } from "react";
import type { Activity, InsightsView } from "../../shared/insights.ts";
import { api } from "../api.ts";
import { BarChart } from "./BarChart.tsx";
import { Shell } from "./Shell.tsx";

const PROBLEMS = {
  unset: "Le mot de passe n'est pas encore choisi. Dans Cloudflare : Workers & Pages, morpion-poupees-russes, Settings, Variables and Secrets, Add. Type : Secret. Nom : ADMIN_PASSWORD.",
  refused: "Ce mot de passe n'est pas le bon.",
  locked: "Trop d'essais. Réessayez dans un quart d'heure.",
  failed: "Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.",
};

const ACTIVITY_NAMES: [Activity, string][] = [
  ["online_small", "À distance, 3×3"], ["online_large", "À distance, 4×4"],
  ["solo_small", "Ordinateur, 3×3"], ["solo_large", "Ordinateur, 4×4"],
  ["puzzle", "Énigme du jour"], ["tutorial", "Tutoriel"], ["ranking", "Classement"],
];

const shortDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

/** Tableau de bord privé : la page est publique, les chiffres demandent le mot de passe. */
export function CreatorPage({ onLeave }: { onLeave: () => void }) {
  const [password, setPassword] = useState("");
  const [view, setView] = useState<InsightsView | null>(null);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [busy, setBusy] = useState(false);

  async function load(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      const answer = await api.insights(password);
      if ("problem" in answer) setProblem(answer.problem);
      else setView(answer);
    } catch {
      setProblem("failed");
    }
    setBusy(false);
  }

  return (
    <Shell title="" toast={null} onLeave={onLeave}>
      <main className="page">
        <h1>Suivi du créateur</h1>
        {!view && (
          <form className="stack" onSubmit={load}>
            <input type="text" name="username" autoComplete="username" value="createur" readOnly hidden />
            <label className="field">
              <span>Mot de passe</span>
              <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
            </label>
            <button className="button primary" disabled={busy || !password}>{busy ? "Ouverture…" : "Ouvrir"}</button>
          </form>
        )}
        {problem && <p className="notice" role="alert">{PROBLEMS[problem]}</p>}
        {view && <Figures view={view} />}
        {view && <button className="button" disabled={busy} onClick={() => void load()}>{busy ? "Actualisation…" : "Actualiser"}</button>}
      </main>
    </Shell>
  );
}

function Figures({ view }: { view: InsightsView }) {
  const { days, week, previousWeek, activities, hours, feedback } = view;
  const today = days[days.length - 1];
  const sum = (key: "started" | "finished" | "created") => days.reduce((total, d) => total + d[key], 0);
  // Les nouveaux d'aujourd'hui n'ont pas encore eu de lendemain, ceux d'hier ont le leur en cours.
  const settled = days.slice(0, -2);
  const newcomers = settled.reduce((total, d) => total + d.newcomers, 0);
  const returned = settled.reduce((total, d) => total + d.returned, 0);
  const uses = ACTIVITY_NAMES.map(([key, label]) => ({ label, value: activities[key] ?? 0 })).sort((a, b) => b.value - a.value);
  const mostUsed = Math.max(1, uses[0].value);
  const average = feedback.length > 0 ? feedback.reduce((total, f) => total + f.rating, 0) / feedback.length : null;

  return (
    <>
      <dl className="figures">
        <div><dt>Joueurs aujourd'hui</dt><dd>{today.players}</dd></div>
        <div><dt>Joueurs sur 7 jours<br />(avant : {previousWeek})</dt><dd>{week}</dd></div>
        <div><dt>Reviennent le lendemain</dt><dd>{newcomers > 0 ? `${Math.round((returned / newcomers) * 100)} %` : "–"}</dd></div>
        <div><dt>Note moyenne</dt><dd>{average === null ? "–" : average.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</dd></div>
      </dl>
      {newcomers > 0 && newcomers < 30 && (
        <p className="lead">« Reviennent le lendemain » ne porte que sur {newcomers} {newcomers > 1 ? "nouveaux joueurs" : "nouveau joueur"} : trop peu pour en tirer une conclusion.</p>
      )}
      <BarChart title="Joueurs par jour" unit="joueurs" ticks={[0, 10, 20, 29]}
        bars={days.map((d) => ({ label: shortDay(d.day), value: d.players }))} />
      <h2>Parties à distance sur 30 jours</h2>
      <dl className="figures is-three">
        <div><dt>Créées</dt><dd>{sum("created")}</dd></div>
        <div><dt>Commencées, revanches comprises</dt><dd>{sum("started")}</dd></div>
        <div><dt>Terminées</dt><dd>{sum("finished")}</dd></div>
      </dl>
      <h2>À quoi jouent-ils ?</h2>
      <ul className="uses">
        {uses.map(({ label, value }) => (
          <li key={label}><span>{label}</span><strong>{value}</strong><i style={{ width: `${(value / mostUsed) * 100}%` }} /></li>
        ))}
      </ul>
      <p className="lead">Nombre d'appareils différents sur 30 jours.</p>
      <BarChart title="Heures d'activité" unit="activités" ticks={[0, 6, 12, 18, 23]}
        bars={hours.map((value, hour) => ({ label: `${hour} h`, value }))} />
      <p className="lead">Heure de Paris, sur 30 jours.</p>
      <h2>Avis des joueurs <span className="count">{feedback.length}</span></h2>
      {feedback.length === 0 && <p className="lead">Aucun avis pour l'instant.</p>}
      <ul className="opinions">
        {feedback.map((f, i) => (
          <li key={i}><span className="opinion-head"><span aria-label={`${f.rating} sur 5`}>{"★".repeat(f.rating)}</span> {shortDay(f.day)}</span>{f.text && <p>{f.text}</p>}</li>
        ))}
      </ul>
      <details>
        <summary>Tous les chiffres par jour</summary>
        <div className="scroll"><table className="tallies">
          <thead><tr><th scope="col">Jour</th><th scope="col">Joueurs</th><th scope="col">Nouveaux</th><th scope="col">Revenus</th><th scope="col">Créées</th><th scope="col">Finies</th></tr></thead>
          <tbody>{[...days].reverse().map((d) => (
            <tr key={d.day}><th scope="row">{shortDay(d.day)}</th><td>{d.players}</td><td>{d.newcomers}</td><td>{d.returned}</td><td>{d.created}</td><td>{d.finished}</td></tr>
          ))}</tbody>
        </table></div>
      </details>
      <p className="lead">Les appareils qui refusent la mesure d'audience ne sont pas comptés.</p>
    </>
  );
}
