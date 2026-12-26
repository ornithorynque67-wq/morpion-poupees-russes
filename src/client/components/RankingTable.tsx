import { points, type RankedMember } from "../../shared/protocol.ts";

export function RankingTable({ members }: { members: readonly RankedMember[] }) {
  return (
    <table className="tallies ranking">
      <thead><tr>
        <th scope="col">Joueur</th><th scope="col">Points</th>
        <th scope="col"><abbr title="Gagnées">G</abbr></th><th scope="col"><abbr title="Nulles">N</abbr></th><th scope="col"><abbr title="Perdues">P</abbr></th>
      </tr></thead>
      <tbody>
        {members.map((m, i) => (
          <tr key={i} className={m.you ? "is-you" : ""}>
            <th scope="row"><span className="rank">{["🥇", "🥈", "🥉"][m.rank - 1] ?? m.rank}</span>{m.name}{m.you && <span className="panel-tag"> vous</span>}</th>
            <td className="points">{points(m)}</td><td>{m.wins}</td><td>{m.draws}</td><td>{m.losses}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
