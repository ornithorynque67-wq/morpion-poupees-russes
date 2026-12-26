import { useSyncExternalStore } from "react";

/** Événement de Chrome (Android et ordinateur), absent des types standard. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setOffer(next: InstallPromptEvent | null): void {
  offer = next;
  listeners.forEach((notify) => notify());
}

/** À appeler au démarrage : l'événement peut arriver avant le premier affichage. */
export function listenForInstall(): void {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setOffer(event as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => setOffer(null));
}

function install(): void {
  const current = offer;
  // Une proposition ne sert qu'une fois ; Chrome en envoie une autre si besoin.
  setOffer(null);
  void current?.prompt();
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

/** Fonction d'installation, ou null si le navigateur ne la propose pas. */
export function useInstall(): (() => void) | null {
  return useSyncExternalStore(subscribe, () => offer) ? install : null;
}
