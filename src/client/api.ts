import type { JoinResult, RoomLookup } from "../shared/protocol.ts";

async function request<T>(path: string, token: string | null, name?: string): Promise<T> {
  const response = await fetch(path, {
    method: name === undefined ? "GET" : "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(name === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: name === undefined ? undefined : JSON.stringify({ name }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

export const api = {
  create: (token: string, name: string) => request<{ code: string }>("/api/games", token, name),
  lookup: (code: string, token: string | null) => request<RoomLookup>(`/api/games/${code}`, token),
  join: (code: string, token: string, name: string) =>
    request<{ result: JoinResult }>(`/api/games/${code}/join`, token, name),
};
