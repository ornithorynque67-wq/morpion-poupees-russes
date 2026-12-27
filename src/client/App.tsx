import { useCallback, useEffect, useState } from "react";
import { isValidCode, normalizeCode } from "../shared/protocol.ts";
import { CreatorPage } from "./components/CreatorPage.tsx";
import { Entrance } from "./components/Entrance.tsx";
import { FeedbackPage } from "./components/FeedbackPage.tsx";
import { FriendsPage, GroupPage } from "./components/Friends.tsx";
import { Home } from "./components/Home.tsx";
import { PrivacyPage } from "./components/PrivacyPage.tsx";
import { PuzzlePage } from "./components/PuzzlePage.tsx";
import { RankingPage } from "./components/RankingPage.tsx";
import { Solo } from "./components/Solo.tsx";
import { StatsPage } from "./components/StatsPage.tsx";
import { Tutorial } from "./components/Tutorial.tsx";

const codeFromPath = (path: string, section: "p" | "amis") => {
  const match = new RegExp(`^/${section}/([^/]+)/?$`).exec(path);
  return match ? normalizeCode(match[1]) : null;
};

export function App() {
  const [path, setPath] = useState(location.pathname);

  useEffect(() => {
    const sync = () => setPath(location.pathname);
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const go = useCallback((next: string) => {
    history.pushState(null, "", next);
    setPath(next);
    scrollTo(0, 0);
  }, []);

  if (path === "/solo") return <Solo onLeave={() => go("/")} />;
  if (path === "/tutoriel") return <Tutorial onLeave={() => go("/")} />;
  if (path === "/statistiques") return <StatsPage onLeave={() => go("/")} />;
  if (path === "/createur") return <CreatorPage onLeave={() => go("/")} />;
  if (path === "/avis") return <FeedbackPage onLeave={() => go("/")} />;
  if (path === "/confidentialite") return <PrivacyPage onLeave={() => go("/")} />;
  if (path === "/enigme") return <PuzzlePage onLeave={() => go("/")} />;
  if (path === "/classement") return <RankingPage onFriends={() => go("/amis")} onLeave={() => go("/")} />;
  const group = codeFromPath(path, "amis");
  if (group !== null && isValidCode(group)) {
    return <GroupPage key={group} code={group} onList={() => go("/amis")} onLeave={() => go("/")} />;
  }
  if (path === "/amis" || group !== null) return <FriendsPage onOpen={(next) => go(`/amis/${next}`)} onLeave={() => go("/")} />;
  const code = codeFromPath(path, "p");
  return code !== null && isValidCode(code)
    ? <Entrance key={code} code={code} onLeave={() => go("/")} />
    : <Home onOpen={(next) => go(`/p/${next}`)} onGo={go} badLink={code !== null} />;
}
