import { env, evictDurableObject, runDurableObjectAlarm, runInDurableObject, SELF } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import type { Move } from "../../src/engine/types.ts";
import type { ClientMessage, RoomView, ServerMessage } from "../../src/shared/protocol.ts";
import { ROOM_LIFETIME_MS } from "../../src/worker/gameRoom.ts";

const BASE = "https://morpion.test";
const newToken = () => crypto.randomUUID().replaceAll("-", "");

const post = (path: string, token: string, name: string) =>
  SELF.fetch(BASE + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name }),
  });

const lookup = async (code: string, token = newToken()) =>
  (await SELF.fetch(`${BASE}/api/games/${code}`, { headers: { Authorization: `Bearer ${token}` } })).json();

/** Un vrai client WebSocket, comme celui du navigateur. */
class Client {
  messages: ServerMessage[] = [];
  closeCode: number | null = null;
  private constructor(readonly socket: WebSocket) {
    socket.addEventListener("message", (e) => { this.messages.push(JSON.parse(e.data as string)); });
    socket.addEventListener("close", (e) => { this.closeCode = e.code; });
    socket.accept();
  }
  static async open(code: string, token: string) {
    const response = await SELF.fetch(`${BASE}/api/games/${code}/ws`, {
      headers: { Upgrade: "websocket", "Sec-WebSocket-Protocol": `morpion, ${token}` },
    });
    expect(response.status).toBe(101);
    return new Client(response.webSocket!);
  }
  get room(): RoomView {
    const states = this.messages.filter((m) => m.type === "state");
    return states[states.length - 1].room;
  }
  until(check: (c: Client) => unknown) {
    return vi.waitFor(() => { if (!check(this)) throw new Error("pas encore"); }, { timeout: 3000, interval: 5 });
  }
  send(message: ClientMessage) { this.socket.send(JSON.stringify(message)); }
  async play(move: Move) {
    const { revision } = this.room;
    this.send({ type: "move", revision, move });
    await this.until((c) => c.room.revision > revision);
  }
  async refused(message: ClientMessage | string) {
    const count = this.messages.length;
    this.socket.send(typeof message === "string" ? message : JSON.stringify(message));
    await this.until((c) => c.messages.length > count);
    const answer = this.messages[count];
    return answer.type === "error" ? answer.code : "ACCEPTÉ";
  }
}

async function startGame() {
  const tokens = [newToken(), newToken()];
  const { code } = (await (await post("/api/games", tokens[0], "Anna")).json()) as { code: string };
  expect(await (await post(`/api/games/${code}/join`, tokens[1], "Boris")).json()).toEqual({ result: "joined" });
  const clients = [await Client.open(code, tokens[0]), await Client.open(code, tokens[1])];
  await Promise.all(clients.map((c) => c.until((x) => x.messages.length && x.room.players[1]?.connected)));
  const s = clients[0].room.game!.turn;
  const o = s === 0 ? 1 : 0;
  return { code, tokens, clients, s, o, starter: clients[s], other: clients[o] };
}

const place = (pieceId: string, to: number): Move => ({ kind: "place", pieceId, to });
const move = (pieceId: string, to: number): Move => ({ kind: "move", pieceId, to });

describe("salon", () => {
  it("crée un code, accueille un deuxième joueur, refuse un troisième", async () => {
    const host = newToken();
    const created = await post("/api/games", host, "  Anna  ");
    expect(created.status).toBe(201);
    const { code } = (await created.json()) as { code: string };
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(await lookup(code)).toEqual({ status: "open", hostName: "Anna", variant: "small" });
    expect(await lookup(code, host)).toEqual({ status: "seated" });

    const guest = newToken();
    for (let i = 0; i < 2; i++) {
      expect(await (await post(`/api/games/${code}/join`, guest, "Boris")).json()).toEqual({ result: "joined" });
    }
    expect(await (await post(`/api/games/${code}/join`, newToken(), "Intrus")).json()).toEqual({ result: "full" });
    expect(await lookup(code)).toEqual({ status: "full" });
  });

  it("refuse les codes inconnus, les noms vides et les jetons mal formés", async () => {
    expect(await lookup("ZZZZZZ")).toEqual({ status: "missing" });
    expect(await (await post("/api/games/ZZZZZZ/join", newToken(), "X")).json()).toEqual({ result: "missing" });
    expect((await post("/api/games", newToken(), "   ")).status).toBe(400);
    expect((await post("/api/games", "court", "Anna")).status).toBe(400);
  });

  it("ferme la connexion d'un intrus sans rien lui envoyer", async () => {
    const { code } = await startGame();
    const intruder = await Client.open(code, newToken());
    await intruder.until((c) => c.closeCode === 4001);
    expect(intruder.messages).toEqual([]);
  });
});

describe("partie en temps réel", () => {
  it("transmet chaque coup aux deux joueurs", async () => {
    const { starter, other, s, o } = await startGame();
    await starter.play(place(`${s}-2a`, 4));
    await other.until((c) => c.room.game!.cells[4]?.id === `${s}-2a`);
    expect(other.room.game!.turn).toBe(o);
  });

  it("refuse côté serveur les coups illégaux et les messages falsifiés", async () => {
    const { starter, other, s, o } = await startGame();
    const revision = starter.room.revision;
    expect(await other.refused({ type: "move", revision, move: place(`${o}-1a`, 0) })).toBe("NOT_YOUR_TURN");
    expect(await starter.refused({ type: "move", revision, move: place(`${o}-1a`, 0) })).toBe("NOT_YOUR_PIECE");
    expect(await starter.refused("{pas du json")).toBe("BAD_MESSAGE");
    expect(await starter.refused('{"type":"state","room":{}}')).toBe("BAD_MESSAGE");
    expect(await starter.refused("null")).toBe("BAD_MESSAGE");
    await starter.play(place(`${s}-1a`, 0));
    expect(await starter.refused({ type: "move", revision: revision + 1, move: place(`${s}-1b`, 1) })).toBe("NOT_YOUR_TURN");
  });

  it("ignore un coup envoyé en double", async () => {
    const { starter, s } = await startGame();
    const message = { type: "move", revision: starter.room.revision, move: place(`${s}-1a`, 0) } as const;
    starter.send(message);
    starter.send(message);
    await starter.until((c) => c.messages.some((m) => m.type === "error"));
    expect(starter.messages.find((m) => m.type === "error")).toEqual({ type: "error", code: "STALE" });
    expect(starter.room.revision).toBe(message.revision + 1);
  });

  it("applique le dévoilement, sans jamais révéler les pions cachés avant", async () => {
    const { starter, other, s, o } = await startGame();
    const turns: [Client, Move][] = [
      [starter, place(`${s}-1a`, 8)], [other, place(`${o}-2a`, 1)],
      [starter, place(`${s}-3a`, 1)], [other, place(`${o}-1a`, 0)],
      [starter, place(`${s}-2a`, 7)], [other, place(`${o}-1b`, 2)],
    ];
    for (const [client, m] of turns) {
      await client.play(m);
      const { revision } = client.room;
      await Promise.all([starter, other].map((c) => c.until((x) => x.room.revision === revision)));
    }
    for (const c of [starter, other]) {
      expect(JSON.stringify(c.room)).not.toContain(`${o}-2a`);
    }
    // Ce déplacement alignerait 6-7-8, mais il dévoile la ligne adverse 0-1-2.
    await starter.play(move(`${s}-3a`, 6));
    await other.until((c) => c.room.game!.result);
    for (const c of [starter, other]) {
      expect(c.room.game!.result).toEqual({ kind: "win", winner: o, reason: "reveal", lines: [[0, 1, 2]] });
      expect(c.room.game!.inHand?.id).toBe(`${s}-3a`);
    }

    expect(starter.room.score[o]).toBe(1);
    expect(starter.room.score[s]).toBe(0);

    starter.send({ type: "rematch" });
    await other.until((c) => c.room.rematch[s]);
    expect(other.room.game!.result).not.toBeNull();
    other.send({ type: "rematch" });
    await starter.until((c) => c.room.game!.result === null);
    expect(starter.room.score[o]).toBe(1);
    expect(starter.room.game!.turn).toBe(o);
    expect(starter.room.game!.reserves[0]).toHaveLength(6);
  });
});

describe("réactions", () => {
  const received = (c: Client) => c.messages.filter((m) => m.type === "reaction");

  it("sont transmises aux deux joueurs, en limitant les envois répétés", async () => {
    const { starter, other, o } = await startGame();
    for (let i = 0; i < 5; i++) other.send({ type: "reaction", reaction: "👏" });
    await starter.until((c) => received(c).length);
    // Une réponse à un autre message prouve que les cinq envois ont été traités.
    await other.refused("{");
    expect(received(starter)).toEqual([{ type: "reaction", seat: o, reaction: "👏" }]);
    expect(received(other)).toHaveLength(1);
  });

  it("refusent tout autre texte", async () => {
    const { starter, other } = await startGame();
    expect(await other.refused('{"type":"reaction","reaction":"insulte"}')).toBe("BAD_MESSAGE");
    expect(received(starter)).toEqual([]);
  });
});

describe("plateau 4×4", () => {
  const create = async (variant: unknown) => {
    const tokens = [newToken(), newToken()];
    const response = await SELF.fetch(`${BASE}/api/games`, {
      method: "POST", headers: { Authorization: `Bearer ${tokens[0]}` }, body: JSON.stringify({ name: "Anna", variant }),
    });
    const { code } = await response.json<{ code: string }>();
    return { code, tokens };
  };

  it("annonce le plateau à l'invité, l'impose aux deux et le garde à la revanche", async () => {
    const { code, tokens } = await create("large");
    expect(await lookup(code)).toMatchObject({ status: "open", variant: "large" });
    await post(`/api/games/${code}/join`, tokens[1], "Boris");
    const clients = [await Client.open(code, tokens[0]), await Client.open(code, tokens[1])];
    await Promise.all(clients.map((c) => c.until((x) => x.messages.length)));
    const s = clients[0].room.game!.turn;
    const o = s === 0 ? 1 : 0;
    const turns: [number, Move][] = [
      [s, place(`${s}-4a`, 0)], [o, place(`${o}-1a`, 12)], [s, place(`${s}-4b`, 5)], [o, place(`${o}-1b`, 13)],
      [s, place(`${s}-4c`, 10)], [o, place(`${o}-1c`, 14)], [s, place(`${s}-3a`, 15)],
    ];
    for (const [seat, m] of turns) {
      await clients[seat].play(m);
      const { revision } = clients[seat].room;
      await Promise.all(clients.map((c) => c.until((x) => x.room.revision === revision)));
    }
    expect(clients[o].room.game!.result).toMatchObject({ winner: s, lines: [[0, 5, 10, 15]] });
    clients.forEach((c) => c.send({ type: "rematch" }));
    await clients[0].until((c) => c.room.game!.result === null);
    expect(clients[0].room.game!.cells).toHaveLength(16);
    expect(clients[0].room.game!.turn).toBe(o);
  });

  it("revient au 3×3 si le plateau demandé n'existe pas", async () => {
    for (const odd of [undefined, "enorme", 5]) expect(await lookup((await create(odd)).code)).toMatchObject({ variant: "small" });
  });
});

describe("classement entre amis", () => {
  const group = async (code: string, profile: string) =>
    (await SELF.fetch(`${BASE}/api/groups/${code}`, { headers: { Authorization: `Bearer ${profile}` } })).json<any>();
  const createGroup = async (profile: string, name: string) =>
    ((await (await SELF.fetch(`${BASE}/api/groups`, {
      method: "POST", headers: { Authorization: `Bearer ${profile}` }, body: JSON.stringify({ group: "La famille", name }),
    })).json()) as { code: string }).code;
  const rows = (g: any) => g.members.map((m: any) => [m.name, m.wins, m.draws, m.losses, m.you]);

  /** Le premier joueur aligne trois pions en cinq coups. */
  async function winQuickly({ starter, other, s, o }: Awaited<ReturnType<typeof startGame>>) {
    const turns: [Client, Move][] = [
      [starter, place(`${s}-3a`, 0)], [other, place(`${o}-1a`, 8)],
      [starter, place(`${s}-3b`, 1)], [other, place(`${o}-1b`, 7)], [starter, place(`${s}-2a`, 2)],
    ];
    for (const [client, m] of turns) {
      await client.play(m);
      const { revision } = client.room;
      await Promise.all([starter, other].map((c) => c.until((x) => x.room.revision === revision)));
    }
  }

  it("compte une partie entre deux membres, une seule fois et sans dévoiler les identités", async () => {
    const profiles = [newToken(), newToken()];
    const code = await createGroup(profiles[0], "Anna");
    expect(await group(code, profiles[1])).toEqual({ status: "open", name: "La famille", size: 1 });
    await post(`/api/groups/${code}/join`, profiles[1], "Boris");
    const elsewhere = await createGroup(profiles[0], "Anna");

    const match = await startGame();
    match.clients[0].send({ type: "identify", profile: profiles[0], groups: [code, elsewhere] });
    match.clients[1].send({ type: "identify", profile: profiles[1], groups: [code] });
    await winQuickly(match);

    const [w, l] = match.s === 0 ? ["Anna", "Boris"] : ["Boris", "Anna"];
    await vi.waitFor(async () => expect(rows(await group(code, profiles[0]))).toEqual([
      [w, 1, 0, 0, w === "Anna"], [l, 0, 0, 1, l === "Anna"],
    ]));
    expect(rows(await group(elsewhere, profiles[0]))).toEqual([["Anna", 0, 0, 0, true]]);
    for (const p of profiles) expect(JSON.stringify(await group(code, profiles[0]))).not.toContain(p);
    for (const c of match.clients) expect(JSON.stringify(c.messages)).not.toMatch(/profile|groups/);
  });

  it("ne compte ni un inconnu du groupe, ni une partie contre soi-même", async () => {
    const [mine, stranger] = [newToken(), newToken()];
    const code = await createGroup(mine, "Anna");
    for (const second of [stranger, mine]) {
      const match = await startGame();
      match.clients[0].send({ type: "identify", profile: mine, groups: [code] });
      match.clients[1].send({ type: "identify", profile: second, groups: [code] });
      await winQuickly(match);
    }
    await new Promise((r) => setTimeout(r, 100));
    expect(rows(await group(code, mine))).toEqual([["Anna", 0, 0, 0, true]]);
  });

  const general = async (profile: string) =>
    (await SELF.fetch(`${BASE}/api/ranking`, { headers: { Authorization: `Bearer ${profile}` } })).json<any>();

  it("général : les deux joueurs sont classés d'office, et tout le monde le voit", async () => {
    const [player, other, visitor] = [newToken(), newToken(), newToken()];
    const match = await startGame();
    const seats = match.s === 0 ? [player, other] : [other, player];
    match.clients.forEach((c, i) => c.send({ type: "identify", profile: seats[i], groups: [] }));
    await winQuickly(match);

    const { players } = match.starter.room;
    await vi.waitFor(async () => expect((await general(player)).you).toMatchObject({ name: players[match.s]!.name, wins: 1, losses: 0 }));
    expect((await general(other)).you).toMatchObject({ name: players[match.o]!.name, wins: 0, losses: 1 });
    const seen = await general(visitor);
    expect(seen.you).toBeNull();
    expect(seen.total).toBeGreaterThanOrEqual(2);
    for (const secret of [player, other]) expect(JSON.stringify(seen)).not.toContain(secret);

    await post("/api/ranking/leave", player, "");
    expect((await general(player)).you).toBeNull();
    expect((await general(other)).you).not.toBeNull();
  });

  it("général : compte tout, une fois par partie, et suit le dernier pseudo", async () => {
    const ranking = env.GLOBAL_RANKING.getByName("test-du-tri");
    const [a, b, c, d] = [newToken(), newToken(), newToken(), newToken()];
    for (let i = 0; i < 9; i++) await ranking.record(`x${i}`, [a, b], 0, [`A${i}`, "B"]);
    await ranking.record("x0", [a, b], 0, ["A", "B"]);
    await ranking.record("nul", [d, c], null, ["D", "C"]);
    await ranking.record("seul", [a, a], 0, ["A", "A"]);
    const { top, total, you } = await ranking.lookup(c);
    expect(top.map((m) => [m.name, m.rank, m.wins, m.draws, m.losses])).toEqual([
      ["A8", 1, 9, 0, 0], ["C", 2, 0, 1, 0], ["D", 2, 0, 1, 0], ["B", 4, 0, 0, 9],
    ]);
    expect(total).toBe(4);
    expect(you).toMatchObject({ name: "C", rank: 2, you: true });
  });

  it("ignore un second envoi de la même partie", async () => {
    const [a, b] = [newToken(), newToken()];
    const code = await createGroup(a, "Anna");
    await post(`/api/groups/${code}/join`, b, "Boris");
    const stub = env.FRIEND_GROUP.getByName(code);
    await stub.record("partie", [a, b], null);
    await stub.record("partie", [a, b], null);
    expect(rows(await group(code, a))).toEqual([["Anna", 0, 1, 0, true], ["Boris", 0, 1, 0, false]]);
  });

  it("efface les points de qui s'en va, et le groupe quand il est vide", async () => {
    const [a, b] = [newToken(), newToken()];
    const code = await createGroup(a, "Anna");
    await post(`/api/groups/${code}/join`, b, "Boris");
    await post(`/api/groups/${code}/leave`, a, "");
    expect(rows(await group(code, b))).toEqual([["Boris", 0, 0, 0, true]]);
    expect(await group(code, a)).toMatchObject({ status: "open" });
    await post(`/api/groups/${code}/leave`, b, "");
    expect(await group(code, b)).toEqual({ status: "missing" });
  });

  it("refuse une identité ou des groupes mal formés", async () => {
    const { starter } = await startGame();
    for (const bad of [{ profile: "x", groups: [] }, { profile: newToken(), groups: ["!"] }, { profile: newToken(), groups: Array(9).fill("ABCDEF") }]) {
      expect(await starter.refused(JSON.stringify({ type: "identify", ...bad }))).toBe("BAD_MESSAGE");
    }
  });
});

describe("déconnexion et conservation", () => {
  it("prévient l'adversaire puis rend sa place au joueur qui revient", async () => {
    const { code, tokens, starter, other, s } = await startGame();
    await starter.play(place(`${s}-3a`, 4));
    starter.socket.close(1000);
    await other.until((c) => !c.room.players[s]!.connected);

    const back = await Client.open(code, tokens[s]);
    await back.until((c) => c.messages.length);
    expect(back.room.you).toBe(s);
    expect(back.room.game!.cells[4]?.id).toBe(`${s}-3a`);
    await other.until((c) => c.room.players[s]!.connected);
  });

  it("retrouve l'état en base après un arrêt du serveur, connexions comprises", async () => {
    const { code, starter, other, s, o } = await startGame();
    await starter.play(place(`${s}-3a`, 4));
    await other.until((c) => c.room.game!.cells[4]);
    await evictDurableObject(env.GAME_ROOM.getByName(code));
    await other.play(place(`${o}-1a`, 0));
    await starter.until((c) => c.room.game!.cells[0]?.id === `${o}-1a`);
    expect(starter.room.game!.cells[4]?.id).toBe(`${s}-3a`);
  });

  it("supprime une partie inactive depuis sept jours, pas avant", async () => {
    const token = newToken();
    const { code } = (await (await post("/api/games", token, "Anna")).json()) as { code: string };
    const stub = env.GAME_ROOM.getByName(code);
    await runDurableObjectAlarm(stub);
    expect(await lookup(code, token)).toEqual({ status: "seated" });
    await runInDurableObject(stub, (_, state) => {
      const room = state.storage.kv.get<{ lastActivity: number }>("room")!;
      state.storage.kv.put("room", { ...room, lastActivity: Date.now() - ROOM_LIFETIME_MS });
    });
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await lookup(code, token)).toEqual({ status: "missing" });
  });

  it("déclare absent un joueur dont la connexion ne répond plus", async () => {
    const { code, starter, other, s } = await startGame();
    const stub = env.GAME_ROOM.getByName(code);
    await runInDurableObject(stub, (_, state) => {
      state.getWebSockets(`seat-${s}`)[0].serializeAttachment({ connectedAt: Date.now() - 100_000 });
    });
    await runDurableObjectAlarm(stub);
    await other.until((c) => !c.room.players[s]!.connected);
    await starter.until((c) => c.closeCode === 1001);
  });
});
