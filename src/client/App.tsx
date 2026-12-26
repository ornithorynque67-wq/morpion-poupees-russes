import { useCallback, useEffect, useState } from "react";
import { isValidCode, normalizeCode } from "../shared/protocol.ts";
import { Entrance } from "./components/Entrance.tsx";
import { Home } from "./components/Home.tsx";
import { Solo } from "./components/Solo.tsx";
import { StatsPage } from "./components/StatsPage.tsx";
import { Tutorial } from "./components/Tutorial.tsx";

const codeFromPath = (path: string) => {
  const match = /^\/p\/([^/]+)\/?$/.exec(path);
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
  const code = codeFromPath(path);
  return code !== null && isValidCode(code)
    ? <Entrance key={code} code={code} onLeave={() => go("/")} />
    : <Home onOpen={(next) => go(`/p/${next}`)} onGo={go} badLink={code !== null} />;
}
