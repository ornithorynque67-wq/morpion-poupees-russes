import {
  CODE_ALPHABET, CODE_LENGTH, cleanGroupName, cleanMessage, cleanName, cleanVariant, isValidCode, normalizeCode, TOKEN_PATTERN,
} from "../shared/protocol.ts";
import { ACTIVITIES, FEEDBACK_MAX_LENGTH } from "../shared/insights.ts";

export { FriendGroup } from "./friendGroup.ts";
export { GameRoom } from "./gameRoom.ts";
export { GlobalRanking } from "./globalRanking.ts";
export { Insights } from "./insights.ts";

const MAX_CODE_ATTEMPTS = 5;

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const ranking = /^\/api\/ranking(?:\/(leave))?$/.exec(pathname);
    if (ranking) return globalRanking(request, env, ranking[1]);
    if (pathname === "/api/activity" && request.method === "POST") return activity(request, env);
    if (pathname === "/api/feedback" && request.method === "POST") return feedback(request, env);
    if (pathname === "/api/insights" && request.method === "GET") return insights(request, env);
    const match = /^\/api\/(games|groups)(?:\/([^/]+)(?:\/(join|leave|ws))?)?$/.exec(pathname);
    if (!match) return json({ error: "NOT_FOUND" }, 404);
    const [, kind, rawCode, action] = match;

    if (rawCode === undefined) {
      if (request.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
      return kind === "games" ? createGame(request, env) : createGroup(request, env);
    }
    const code = normalizeCode(rawCode);
    if (!isValidCode(code)) return json({ status: "missing" }, 404);
    return kind === "games" ? game(request, env, code, action) : joinable(request, env.FRIEND_GROUP.getByName(code), action);
  },
} satisfies ExportedHandler<Env>;

async function createGame(request: Request, env: Env): Promise<Response> {
  const token = readToken(request);
  const body = await readBody(request);
  const name = cleanName(body.name);
  const variant = cleanVariant(body.variant);
  if (!token || !name) return json({ error: "BAD_REQUEST" }, 400);
  // Un appareil qui refuse la mesure d'audience n'alimente aucun compteur.
  const tracked = body.tracked !== false;
  const response = await withNewCode((code) => env.GAME_ROOM.getByName(code).create(code, token, name, variant, tracked));
  if (tracked && response.ok) {
    await env.INSIGHTS.getByName("global").count("created").catch((error) => console.error("suivi", error));
  }
  return response;
}

async function activity(request: Request, env: Env): Promise<Response> {
  const { visitor, activity: name, forget } = await readBody(request);
  if (typeof visitor !== "string" || !TOKEN_PATTERN.test(visitor)) return json({ error: "BAD_REQUEST" }, 400);
  const store = env.INSIGHTS.getByName("global");
  if (forget === true) {
    await store.forget(visitor);
    return json({ result: "forgotten" });
  }
  const known = ACTIVITIES.find((a) => a === name);
  if (!known) return json({ error: "BAD_REQUEST" }, 400);
  await store.track(visitor, known);
  return json({ result: "counted" });
}

async function feedback(request: Request, env: Env): Promise<Response> {
  const { rating, text } = await readBody(request);
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: "BAD_REQUEST" }, 400);
  const accepted = await env.INSIGHTS.getByName("global").addFeedback(rating, cleanMessage(text, FEEDBACK_MAX_LENGTH));
  return accepted ? json({ result: "received" }, 201) : json({ error: "TOO_MANY" }, 429);
}

async function insights(request: Request, env: Env): Promise<Response> {
  // Encodé par le navigateur : un en-tête n'accepte pas les accents.
  let password = "";
  try {
    password = decodeURIComponent(request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "");
  } catch {
    // Mal encodé : refusé comme un mauvais mot de passe.
  }
  const answer = await env.INSIGHTS.getByName("global").open(password, request.headers.get("CF-Connecting-IP") ?? "");
  return json(typeof answer === "string" ? { problem: answer } : answer);
}

async function createGroup(request: Request, env: Env): Promise<Response> {
  const token = readToken(request);
  const body = await readBody(request);
  const name = cleanName(body.name);
  const groupName = cleanGroupName(body.group);
  if (!token || !name || !groupName) return json({ error: "BAD_REQUEST" }, 400);
  return withNewCode((code) => env.FRIEND_GROUP.getByName(code).create(code, groupName, token, name));
}

async function game(request: Request, env: Env, code: string, action?: string): Promise<Response> {
  const room = env.GAME_ROOM.getByName(code);
  if (action === "ws") {
    if (request.headers.get("Upgrade") !== "websocket") return json({ error: "UPGRADE_REQUIRED" }, 426);
    return room.fetch(request);
  }
  return joinOrLookup(request, room, action);
}

async function globalRanking(request: Request, env: Env, action?: string): Promise<Response> {
  const ranking = env.GLOBAL_RANKING.getByName("global");
  const token = readToken(request);
  if (action === "leave" && request.method === "POST") {
    if (!token) return json({ error: "BAD_REQUEST" }, 400);
    await ranking.leave(token);
    return json({ result: "left" });
  }
  if (action === undefined && request.method === "GET") return json(await ranking.lookup(token ?? ""));
  return json({ error: "METHOD_NOT_ALLOWED" }, 405);
}

/** Groupe d'amis : rejoindre, consulter, quitter. */
async function joinable(request: Request, target: Joinable & Leavable, action?: string): Promise<Response> {
  if (action === "leave" && request.method === "POST") {
    const token = readToken(request);
    if (!token) return json({ error: "BAD_REQUEST" }, 400);
    await target.leave(token);
    return json({ result: "left" });
  }
  return joinOrLookup(request, target, action);
}

interface Leavable {
  leave(token: string): Promise<void>;
}

interface Joinable {
  join(token: string, name: string): Promise<string>;
  lookup(token: string): Promise<unknown>;
}

async function joinOrLookup(request: Request, target: Joinable, action?: string): Promise<Response> {
  if (action === "join" && request.method === "POST") {
    const token = readToken(request);
    const name = cleanName((await readBody(request)).name);
    if (!token || !name) return json({ error: "BAD_REQUEST" }, 400);
    return json({ result: await target.join(token, name) });
  }
  if (action === undefined && request.method === "GET") return json(await target.lookup(readToken(request) ?? ""));
  return json({ error: "METHOD_NOT_ALLOWED" }, 405);
}

/** Tire des codes jusqu'à en trouver un libre. */
async function withNewCode(reserve: (code: string) => Promise<boolean>): Promise<Response> {
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = randomCode();
    if (await reserve(code)) return json({ code }, 201);
  }
  return json({ error: "TRY_AGAIN" }, 503);
}

function randomCode(): string {
  // Les octets au-delà du dernier multiple entier sont rejetés pour éviter tout biais.
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = "";
  while (code.length < CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return code;
}

function readToken(request: Request): string | null {
  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  return TOKEN_PATTERN.test(token) ? token : null;
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  return typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
