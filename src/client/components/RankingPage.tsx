import { useCallback, useEffect, useState } from "react";
import { RANKING_SIZE, type RankingView } from "../../shared/protocol.ts";
import { api } from "../api.ts";
import { session } from "../session.ts";
import { RankingTable } from "./RankingTable.tsx";
import { track } from "../tracking.ts";
import { Shell } from "./Shell.tsx";

/** Classement général : on y entre d'office en terminant une partie à distance. */
export function RankingPage({ onFriends, onLeave }: { onFriends: () => void; onLeave: () => void }) {
  const [ranking, setRanking] = useState<RankingView | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setRanking(await api.ranking(session.profile()));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  useEffect(() => track("ranking"), []);

  const you = ranking?.you ?? null;
  return (
    <Shell title="" toast={null} onLeave={onLeave}>
      <main className="page">
        <h1>Classement général</h1>
        <p className="lead">Chaque partie à distance rapporte 3 points par victoire et 1 par nul.</p>
        {failed && (
          <div className="stack">
            <p className="notice" role="alert">Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.</p>
            <button className="button" onClick={() => void refresh()}>Réessayer</button>
          </div>
        )}
        {!ranking && !failed && <p className="lead" role="status">Chargement du classement…</p>}
        {ranking && (
          <>
            {ranking.top.length > 0 && <RankingTable members={ranking.top} />}
            {you && !ranking.top.some((m) => m.you) && <RankingTable members={[you]} />}
            {ranking.total > RANKING_SIZE && <p className="lead">Les {RANKING_SIZE} premiers sur {ranking.total} joueurs.</p>}
            {!you && <p className="notice">Terminez une partie à distance pour entrer dans le classement.</p>}
          </>
        )}
        <button className="button" onClick={onFriends}>Groupes d'amis</button>
      </main>
    </Shell>
  );
}
