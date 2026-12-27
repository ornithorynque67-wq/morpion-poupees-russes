import { EMPTY_STATS, type Stats } from "./stats.ts";
import type { SoloGame } from "./useSolo.ts";

/**
 * Jeton secret d'un joueur pour une partie. Il est créé et enregistré avant
 * l'envoi au serveur : une réponse perdue en route ne fait pas perdre la place.
 */
const tokenKey = (code: string) => `morpion:jeton:${code}`;
const NAME_KEY = "morpion:nom";
const LAST_KEY = "morpion:derniere-partie";
const SOLO_KEY = "morpion:solo";
const PROFILE_KEY = "morpion:profil";
const GROUPS_KEY = "morpion:groupes";
const MUTED_KEY = "morpion:muet";
const VISITOR_KEY = "morpion:visiteur";
const NO_TRACKING_KEY = "morpion:sans-suivi";
/** Au-delà, l'appareil reçoit un nouveau numéro. */
const VISITOR_LIFETIME_MS = 395 * 24 * 60 * 60 * 1000;
const STATS_KEY = "morpion:statistiques";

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

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(read(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface SavedGroup { readonly code: string; readonly name: string }
const groups = (): readonly SavedGroup[] => readJson<SavedGroup[]>(GROUPS_KEY) ?? [];
const saveGroups = (list: readonly SavedGroup[]) => write(GROUPS_KEY, JSON.stringify(list));

export const session = {
  token: (code: string) => read(tokenKey(code)),
  saveToken: (code: string, token: string) => write(tokenKey(code), token),
  name: () => read(NAME_KEY) ?? "",
  saveName: (name: string) => write(NAME_KEY, name),
  lastGame: () => read(LAST_KEY),
  saveLastGame: (code: string) => write(LAST_KEY, code),
  solo(): SoloGame | null {
    const saved = readJson<SoloGame>(SOLO_KEY);
    // Une partie enregistrée par une version précédente n'a ni identifiant ni score.
    return saved && { ...saved, id: saved.id ?? "ancienne", score: saved.score ?? [0, 0] };
  },
  saveSolo: (solo: SoloGame) => write(SOLO_KEY, JSON.stringify(solo)),
  /** Identité secrète de cet appareil dans les classements. */
  profile(): string {
    const known = read(PROFILE_KEY);
    if (known) return known;
    const created = newToken();
    write(PROFILE_KEY, created);
    return created;
  },
  groups,
  /** Le groupe ouvert en dernier passe en tête. */
  saveGroup: (group: SavedGroup) => saveGroups([group, ...groups().filter((g) => g.code !== group.code)]),
  forgetGroup: (code: string) => saveGroups(groups().filter((g) => g.code !== code)),
  muted: () => read(MUTED_KEY) === "oui",
  saveMuted: (muted: boolean) => write(MUTED_KEY, muted ? "oui" : null),
  /** Numéro au hasard de la mesure d'audience, sans rapport avec `profile`. */
  visitor(): string {
    const known = readJson<{ id: string; since: number }>(VISITOR_KEY);
    if (known && Date.now() - known.since < VISITOR_LIFETIME_MS) return known.id;
    const id = newToken();
    write(VISITOR_KEY, JSON.stringify({ id, since: Date.now() }));
    return id;
  },
  trackingAllowed: () => read(NO_TRACKING_KEY) !== "oui",
  allowTracking(allowed: boolean) {
    write(NO_TRACKING_KEY, allowed ? null : "oui");
    if (!allowed) write(VISITOR_KEY, null);
  },
  stats: (): Stats => ({ ...EMPTY_STATS, ...readJson<Stats>(STATS_KEY) }),
  saveStats: (stats: Stats) => write(STATS_KEY, JSON.stringify(stats)),
  forget(code: string) {
    write(tokenKey(code), null);
    if (read(LAST_KEY) === code) write(LAST_KEY, null);
  },
};
