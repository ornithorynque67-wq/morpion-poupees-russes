import "@fontsource/yeseva-one/400.css";
import "@fontsource-variable/golos-text/wght.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { listenForInstall } from "./install.ts";
import { prepareSound } from "./sound.ts";
import { startTracking } from "./tracking.ts";

listenForInstall();
prepareSound();
startTracking();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
