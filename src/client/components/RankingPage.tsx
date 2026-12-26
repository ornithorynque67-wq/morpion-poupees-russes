import { useCallback, useEffect, useState, type FormEvent } from "react";
import { RANKING_SIZE, type RankingView } from "../../shared/protocol.ts";
import { api } from "../api.ts";
import { session } from "../session.ts";
import { NameField } from "./NameField.tsx";
import { RankingTable } from "./RankingTable.tsx";
import { Shell } from "./Shell.tsx";

/** Classement général : lisible par tous, on n'y figure que si on le demande. */
export function RankingPage({ onFriends, onLeave }: { onFriends: () => void; onLeave: () => void }) {
  const [ranking, setRanking] = useState<RankingView | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [name, setName] = useState(session.name());

  /** Exécute une action éventuelle, puis relit le classement. */
  const refresh = useCallback(async (action?: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action?.();
      setRanking(await api.ranking(session.profile()));
      setFailed(false);
      setLeaving(false);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }, []);

  useEffect(() => {
    void refresh();
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  function join(event: FormEvent) {
    event.preventDefault();
    session.saveName(name.trim());
    void refresh(() => api.joinRanking(session.profile(), name));
  }

  const you = ranking?.you ?? null;
  return (
    <Shell title="" toast={null} onLeave={onLeave}>
      <main className="page">
        <h1>Classement général</h1>
        <p className="lead">Les parties à distance rapportent 3 points par victoire et 1 par nul.</p>
        {failed && (
          <div className="stack">
            <p className="notice" role="alert">Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.</p>
            <button className="button" disabled={busy} onClick={() => void refresh()}>Réessayer</button>
          </div>
        )}
        {!ranking && !failed && <p className="lead" role="status">Chargement du classement…</p>}
        {ranking && (
          <>
            {ranking.top.length > 0
              ? <RankingTable members={ranking.top} />
              : <p className="lead">Personne n'est encore inscrit. Soyez le premier !</p>}
            {you && !ranking.top.some((m) => m.you) && <RankingTable members={[you]} />}
            {ranking.total > RANKING_SIZE && <p className="lead">Les {RANKING_SIZE} premiers sur {ranking.total} joueurs.</p>}
            {!you && (
              <form className="stack" onSubmit={join}>
                <h2>Apparaître dans le classement</h2>
                <p className="lead">Votre pseudo et vos résultats à distance seront visibles par tous les joueurs. Évitez votre nom de famille.</p>
                <NameField value={name} onChange={setName} focus={false} />
                <button className="button primary" disabled={busy || !name.trim()}>M'inscrire</button>
              </form>
            )}
          </>
        )}
        <button className="button" onClick={onFriends}>Groupes d'amis</button>
        {you && !leaving && <button className="button quiet" onClick={() => setLeaving(true)}>Ne plus apparaître</button>}
        {you && leaving && (
          <div className="stack">
            <p className="notice">Votre pseudo et vos points du classement général seront effacés.</p>
            <button className="button" disabled={busy} onClick={() => void refresh(() => api.leaveRanking(session.profile()))}>Me retirer et effacer mes points</button>
            <button className="button quiet" onClick={() => setLeaving(false)}>Rester</button>
          </div>
        )}
      </main>
    </Shell>
  );
}
