import "@fontsource/yeseva-one/400.css";
import "@fontsource-variable/golos-text/wght.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { listenForInstall } from "./install.ts";

// Efface le compteur d'essais posé par index.html, une fois sûr qu'aucun rechargement n'est en attente.
setTimeout(() => {
  if (location.hash.startsWith("#essai=")) history.replaceState(null, "", location.pathname);
}, 3000);
listenForInstall();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
