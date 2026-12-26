import { LEVEL_NAMES } from "../text.ts";
import { session } from "../session.ts";
import { CHALLENGES, isDone, totalWins, type Mode } from "../stats.ts";
import { Shell } from "./Shell.tsx";

const MODES: [Mode, string][] = [
  ["online", "À distance"],
  ["easy", `Ordinateur, ${LEVEL_NAMES.easy.toLowerCase()}`],
  ["medium", `Ordinateur, ${LEVEL_NAMES.medium.toLowerCase()}`],
  ["hard", `Ordinateur, ${LEVEL_NAMES.hard.toLowerCase()}`],
];

export function StatsPage({ onLeave }: { onLeave: () => void }) {
  const stats = session.stats();
  const done = CHALLENGES.filter((c) => isDone(c, stats)).length;
  return (
    <Shell title="" toast={null} onLeave={onLeave}>
      <main className="page">
        <h1>Statistiques</h1>
        <dl className="figures">
          <div><dt>Victoires</dt><dd>{totalWins(stats)}</dd></div>
          <div><dt>Énigmes résolues</dt><dd>{stats.puzzles}</dd></div>
          <div><dt>Série en cours</dt><dd>{stats.streak}</dd></div>
          <div><dt>Meilleure série</dt><dd>{stats.bestStreak}</dd></div>
        </dl>
        <table className="tallies">
          <thead><tr><th scope="col">Parties</th><th scope="col">Gagnées</th><th scope="col">Perdues</th><th scope="col">Nulles</th></tr></thead>
          <tbody>
            {MODES.map(([mode, label]) => {
              const { wins, losses, draws } = stats.tallies[mode];
              return <tr key={mode}><th scope="row">{label}</th><td>{wins}</td><td>{losses}</td><td>{draws}</td></tr>;
            })}
          </tbody>
        </table>
        <h2>Défis <span className="count">{done} sur {CHALLENGES.length}</span></h2>
        <ul className="challenges">
          {CHALLENGES.map((c) => {
            const complete = isDone(c, stats);
            return (
              <li key={c.title} className={complete ? "is-done" : ""}>
                <span className="medal" aria-hidden="true">{complete ? "🏆" : ""}</span>
                <span><strong>{c.title}</strong><br />{c.detail}</span>
                <span className="progress">{complete ? "Réussi" : `${c.progress(stats)}/${c.goal}`}</span>
              </li>
            );
          })}
        </ul>
        <p className="lead">Ces résultats sont enregistrés sur cet appareil uniquement.</p>
      </main>
    </Shell>
  );
}
