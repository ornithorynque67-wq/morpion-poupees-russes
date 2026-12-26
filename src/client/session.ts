import type { SoloGame } from "./useSolo.ts";

/**
 * Jeton secret d'un joueur pour une partie. Il est créé et enregistré avant
 * l'envoi au serveur : une réponse perdue en route ne fait pas perdre la place.
 */
const tokenKey = (code: string) => `morpion:jeton:${code}`;
const NAME_KEY = "morpion:nom";
const LAST_KEY = "morpion:derniere-partie";
const SOLO_KEY = "morpion:solo";

const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string | null): void {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Stockage bloqué : la session vit jusqu'à la fermeture de l'onglet.
  }
}

export function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const session = {
  token: (code: string) => read(tokenKey(code)),
  saveToken: (code: string, token: string) => write(tokenKey(code), token),
  name: () => read(NAME_KEY) ?? "",
  saveName: (name: string) => write(NAME_KEY, name),
  lastGame: () => read(LAST_KEY),
  saveLastGame: (code: string) => write(LAST_KEY, code),
  solo(): SoloGame | null {
    try {
      return JSON.parse(read(SOLO_KEY) ?? "null") as SoloGame | null;
    } catch {
      return null;
    }
  },
  saveSolo: (solo: SoloGame) => write(SOLO_KEY, JSON.stringify(solo)),
  forget(code: string) {
    write(tokenKey(code), null);
    if (read(LAST_KEY) === code) write(LAST_KEY, null);
  },
};
