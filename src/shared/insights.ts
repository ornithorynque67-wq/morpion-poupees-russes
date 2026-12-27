/** Ce qu'un appareil peut signaler : des usages, jamais un pseudo ni un contenu. */
export const ACTIVITIES = [
  "visit", "online_small", "online_large", "solo_small", "solo_large", "puzzle", "tutorial", "ranking",
] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const FEEDBACK_MAX_LENGTH = 500;
export interface Feedback { readonly day: string; readonly rating: number; readonly text: string }

export interface DayFigures {
  /** AAAA-MM-JJ, heure de Paris. */
  readonly day: string;
  readonly players: number;
  /** Appareils vus pour la première fois ce jour-là, et combien sont revenus le lendemain. */
  readonly newcomers: number;
  readonly returned: number;
  /** Parties à distance. */
  readonly created: number;
  readonly started: number;
  readonly finished: number;
}

export interface InsightsView {
  /** Les trente derniers jours, du plus ancien au plus récent. */
  readonly days: readonly DayFigures[];
  /** Appareils différents sur sept jours, et sur les sept précédents. */
  readonly week: number;
  readonly previousWeek: number;
  /** Appareils différents sur trente jours, par usage. */
  readonly activities: Readonly<Partial<Record<Activity, number>>>;
  /** Activité par heure de la journée, sur trente jours. */
  readonly hours: readonly number[];
  readonly feedback: readonly Feedback[];
}
