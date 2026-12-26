import {
  CODE_ALPHABET, CODE_LENGTH, cleanName, isValidCode, normalizeCode,
} from "../shared/protocol.ts";

export { GameRoom } from "./gameRoom.ts";

const TOKEN_PATTERN = /^[0-9a-f]{32}$/;
const MAX_CODE_ATTEMPTS = 5;

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/games" && request.method === "POST") {
      const token = readToken(request);
      const name = await readName(request);
      if (!token || !name) return json({ error: "BAD_REQUEST" }, 400);
      return createRoom(env, token, name);
    }

    const match = /^\/api\/games\/([^/]+)(\/join|\/ws)?$/.exec(pathname);
    if (!match) return json({ error: "NOT_FOUND" }, 404);
    const code = normalizeCode(match[1]);
    if (!isValidCode(code)) return json({ status: "missing" }, 404);
    const room = env.GAME_ROOM.getByName(code);

    if (match[2] === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return json({ error: "UPGRADE_REQUIRED" }, 426);
      return room.fetch(request);
    }
    if (match[2] === "/join" && request.method === "POST") {
      const token = readToken(request);
      const name = await readName(request);
      if (!token || !name) return json({ error: "BAD_REQUEST" }, 400);
      return json({ result: await room.join(token, name) });
    }
    if (!match[2] && request.method === "GET") {
      return json(await room.lookup(readToken(request) ?? ""));
    }
    return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  },
} satisfies ExportedHandler<Env>;

async function createRoom(env: Env, token: string, name: string): Promise<Response> {
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = randomCode();
    if (await env.GAME_ROOM.getByName(code).create(code, token, name)) return json({ code }, 201);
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

async function readName(request: Request): Promise<string> {
  const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
  return cleanName(body?.name);
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
