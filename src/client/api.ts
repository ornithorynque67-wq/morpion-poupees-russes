import type { Variant } from "../engine/variants.ts";
import type { InsightsView } from "../shared/insights.ts";
import type { GroupLookup, JoinResult, RankingView, RoomLookup } from "../shared/protocol.ts";
import { session } from "./session.ts";

async function request<T>(path: string, token: string | null, body?: object): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

export const api = {
  create: (token: string, name: string, variant: Variant) =>
    request<{ code: string }>("/api/games", token, { name, variant, tracked: session.trackingAllowed() }),
  lookup: (code: string, token: string | null) => request<RoomLookup>(`/api/games/${code}`, token),
  join: (code: string, token: string, name: string) =>
    request<{ result: JoinResult }>(`/api/games/${code}/join`, token, { name }),
  sendFeedback: (rating: number, text: string) => request<{ result: string }>("/api/feedback", null, { rating, text }),
  insights: (password: string) =>
    request<InsightsView | { problem: "unset" | "refused" | "locked" }>("/api/insights", encodeURIComponent(password)),
  createGroup: (profile: string, group: string, name: string) =>
    request<{ code: string }>("/api/groups", profile, { group, name }),
  ranking: (profile: string) => request<RankingView>("/api/ranking", profile),
  lookupGroup: (code: string, profile: string) => request<GroupLookup>(`/api/groups/${code}`, profile),
  joinGroup: (code: string, profile: string, name: string) =>
    request<{ result: JoinResult }>(`/api/groups/${code}/join`, profile, { name }),
  leaveGroup: (code: string, profile: string) => request<{ result: "left" }>(`/api/groups/${code}/leave`, profile, {}),
};
