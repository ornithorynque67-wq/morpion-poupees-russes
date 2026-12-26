import { useCallback, useEffect, useState, type FormEvent } from "react";
import { GROUP_NAME_MAX_LENGTH, isValidCode, normalizeCode, points, type GroupLookup } from "../../shared/protocol.ts";
import { api } from "../api.ts";
import { session } from "../session.ts";
import { NameField } from "./NameField.tsx";
import { ShareLink } from "./ShareLink.tsx";
import { Shell } from "./Shell.tsx";

const OFFLINE = "Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.";

/** Liste des groupes de cet appareil, création et accès par code. */
export function FriendsPage({ onOpen, onLeave }: { onOpen: (code: string) => void; onLeave: () => void }) {
  const [groups] = useState(session.groups);
  const [groupName, setGroupName] = useState("");
  const [name, setName] = useState(session.name());
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      const { code: created } = await api.createGroup(session.profile(), groupName, name);
      session.saveName(name.trim());
      session.saveGroup({ code: created, name: groupName.trim() });
      onOpen(created);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Shell title="" toast={null} onLeave={onLeave}>
      <main className="page">
        <h1>Classement entre amis</h1>
        <p className="lead">
          Créez un groupe et partagez son code. Chaque partie à distance entre deux membres compte :
          3 points pour une victoire, 1 pour un nul.
        </p>
        {groups.length > 0 && (
          <section className="stack">
            <h2>Mes groupes</h2>
            {groups.map((g) => <button key={g.code} className="button" onClick={() => onOpen(g.code)}>{g.name}</button>)}
          </section>
        )}
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (isValidCode(code)) onOpen(code); }}>
          <h2>Rejoindre un groupe</h2>
          <label className="field">
            <span>Code du groupe</span>
            <input className="code-input" value={code} onChange={(e) => setCode(normalizeCode(e.target.value))}
              placeholder="ABC234" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          </label>
          <button className="button" disabled={!isValidCode(code)}>Continuer</button>
        </form>
        <form className="stack" onSubmit={create}>
          <h2>Créer un groupe</h2>
          <label className="field">
            <span>Nom du groupe</span>
            <input value={groupName} onChange={(e) => setGroupName(e.target.value)} maxLength={GROUP_NAME_MAX_LENGTH}
              placeholder="La famille" autoComplete="off" />
          </label>
          <NameField value={name} onChange={setName} focus={false} />
          {failed && <p className="notice" role="alert">{OFFLINE}</p>}
          <button className="button primary" disabled={busy || !name.trim() || !groupName.trim()}>
            {busy ? "Création…" : "Créer le groupe"}
          </button>
        </form>
      </main>
    </Shell>
  );
}

export function GroupPage({ code, onList, onLeave }: { code: string; onList: () => void; onLeave: () => void }) {
  const [group, setGroup] = useState<GroupLookup | "loading" | "unreachable">("loading");
  const [name, setName] = useState(session.name());
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const found = await api.lookupGroup(code, session.profile());
      if (found.status === "member") session.saveGroup({ code, name: found.name });
      else session.forgetGroup(code);
      setGroup(found);
    } catch {
      setGroup((previous) => (typeof previous === "object" ? previous : "unreachable"));
    }
  }, [code]);

  useEffect(() => {
    void refresh();
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  async function join(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.joinGroup(code, session.profile(), name);
      session.saveName(name.trim());
      await refresh();
    } catch {
      setGroup("unreachable");
    }
    setBusy(false);
  }

  async function leave() {
    try {
      await api.leaveGroup(code, session.profile());
      session.forgetGroup(code);
      onList();
    } catch {
      setGroup("unreachable");
    }
  }

  const page = (content: React.ReactNode) => (
    <Shell title={`Groupe ${code}`} toast={null} onLeave={onLeave}><main className="page">{content}</main></Shell>
  );

  if (group === "loading") return page(<p className="lead" role="status">Ouverture du groupe…</p>);
  if (group === "unreachable") {
    return page(<><h1>Serveur injoignable</h1><p className="lead">{OFFLINE}</p>
      <button className="button primary" onClick={() => { setGroup("loading"); void refresh(); }}>Réessayer</button></>);
  }
  if (group.status === "missing" || group.status === "full") {
    return page(<><h1>{group.status === "full" ? "Groupe complet" : "Groupe introuvable"}</h1>
      <p className="lead">{group.status === "full"
        ? "Ce groupe a atteint son nombre maximal de membres."
        : `Aucun groupe ne porte le code ${code}. Vérifiez-le auprès de vos amis.`}</p>
      <button className="button" onClick={onList}>Voir mes groupes</button></>);
  }
  if (group.status === "open") {
    return page(
      <>
        <h1>{group.name}</h1>
        <p className="lead">{group.size > 1 ? `${group.size} joueurs vous attendent` : "Un joueur vous attend"} dans ce classement.</p>
        <form className="stack" onSubmit={join}>
          <NameField value={name} onChange={setName} />
          <button className="button primary" disabled={busy || !name.trim()}>Rejoindre le groupe</button>
        </form>
      </>,
    );
  }

  return page(
    <>
      <h1>{group.name}</h1>
      <table className="tallies ranking">
        <thead><tr>
          <th scope="col">Joueur</th><th scope="col">Points</th>
          <th scope="col"><abbr title="Gagnées">G</abbr></th><th scope="col"><abbr title="Nulles">N</abbr></th><th scope="col"><abbr title="Perdues">P</abbr></th>
        </tr></thead>
        <tbody>
          {group.members.map((m, i) => (
            <tr key={i} className={m.you ? "is-you" : ""}>
              <th scope="row"><span className="rank">{["🥇", "🥈", "🥉"][m.rank - 1] ?? m.rank}</span>{m.name}{m.you && <span className="panel-tag"> vous</span>}</th>
              <td className="points">{points(m)}</td><td>{m.wins}</td><td>{m.draws}</td><td>{m.losses}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {group.members.length === 1 && <p className="lead">Invitez vos amis pour lancer le classement.</p>}
      <h2>Inviter</h2>
      <p className="big-code" aria-label={`Code ${[...code].join(" ")}`}>{code}</p>
      <ShareLink link={`${location.origin}/amis/${code}`} title={`Classement « ${group.name} »`} />
      <p className="lead">Pour marquer des points, jouez depuis « Créer une partie » avec un autre membre du groupe.</p>
      {leaving
        ? (
          <div className="stack">
            <p className="notice">Vos points dans ce groupe seront effacés.</p>
            <button className="button" onClick={leave}>Quitter et effacer mes points</button>
            <button className="button quiet" onClick={() => setLeaving(false)}>Rester</button>
          </div>
        )
        : <button className="button quiet" onClick={() => setLeaving(true)}>Quitter le groupe</button>}
    </>,
  );
}
