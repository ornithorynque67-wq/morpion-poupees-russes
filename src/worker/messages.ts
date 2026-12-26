import { isValidCode, MAX_GROUPS, REACTIONS, TOKEN_PATTERN, type ClientMessage } from "../shared/protocol.ts";

const MAX_MESSAGE_LENGTH = 512;

/** Convertit un message brut du navigateur, qui n'est jamais digne de confiance. */
export function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_LENGTH) return null;
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (data?.type === "rematch") return { type: "rematch" };
  if (data?.type === "reaction") {
    return REACTIONS.includes(data.reaction) ? { type: "reaction", reaction: data.reaction } : null;
  }
  if (data?.type === "identify") {
    const { profile, groups } = data;
    if (typeof profile !== "string" || !TOKEN_PATTERN.test(profile)) return null;
    if (!Array.isArray(groups) || groups.length > MAX_GROUPS) return null;
    if (!groups.every((g) => typeof g === "string" && isValidCode(g))) return null;
    return { type: "identify", profile, groups: [...new Set(groups)] };
  }
  if (data?.type !== "move" || typeof data.revision !== "number") return null;

  const { kind, pieceId, to } = data.move ?? {};
  if ((kind !== "place" && kind !== "move") || typeof pieceId !== "string" || typeof to !== "number") return null;
  return { type: "move", revision: data.revision, move: { kind, pieceId, to } };
}
