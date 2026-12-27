import { DurableObject } from "cloudflare:workers";
import { addWin, applyMove, createGame, opponentOf } from "../engine/rules.ts";
import type { GameState, Result, Seat } from "../engine/types.ts";
import type { Variant } from "../engine/variants.ts";
import { toView } from "../engine/view.ts";
import {
  CLOSE_EXPIRED, CLOSE_UNAUTHORIZED, PING, PONG, WS_PROTOCOL,
  type ClientMessage, type JoinResult, type PlayerView, type RoomLookup, type RoomView, type ServerMessage,
} from "../shared/protocol.ts";
import type { Counter } from "./insights.ts";
import { parseClientMessage } from "./messages.ts";

const PRESENCE_CHECK_MS = 30_000;
/** Au-delà d'une minute : les navigateurs ralentissent les onglets en arrière-plan. */
const SILENCE_LIMIT_MS = 75_000;
/** Au plus une réaction par joueur dans cet intervalle. */
const REACTION_INTERVAL_MS = 600;
export const ROOM_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

interface Player {
  readonly token: string;
  readonly name: string;
  /** Identité et groupes pour les classements, s'il en a. */
  readonly profile?: string;
  readonly groups?: readonly string[];
}

interface Room {
  readonly code: string;
  readonly variant: Variant;
  /** Compte dans le suivi du créateur. */
  readonly tracked: boolean;
  readonly players: readonly [Player, Player | null];
  readonly game: GameState | null;
  readonly starter: Seat;
  readonly revision: number;
  readonly rematch: readonly [boolean, boolean];
  readonly score: readonly [number, number];
  readonly lastActivity: number;
}

/** Une partie. Seule autorité sur son état : les navigateurs n'envoient que des intentions. */
export class GameRoom extends DurableObject<Env> {
  /** Perdu si l'instance s'endort, sans conséquence. */
  private readonly lastReaction: [number, number] = [0, 0];

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  /** Renvoie false si ce code est déjà utilisé par une autre partie. */
  create(code: string, token: string, name: string, variant: Variant, tracked: boolean): boolean {
    if (this.load()) return false;
    this.save({
      code,
      variant,
      tracked,
      players: [{ token, name }, null],
      game: null,
      starter: crypto.getRandomValues(new Uint8Array(1))[0] % 2 === 0 ? 0 : 1,
      revision: 0,
      rematch: [false, false],
      score: [0, 0],
      lastActivity: Date.now(),
    });
    return true;
  }

  lookup(token: string): RoomLookup {
    const room = this.load();
    if (!room) return { status: "missing" };
    if (seatOf(room, token) !== null) return { status: "seated" };
    return room.players[1] ? { status: "full" } : { status: "open", hostName: room.players[0].name, variant: room.variant };
  }

  /** Sans effet si ce jeton a déjà une place : la requête peut être répétée. */
  join(token: string, name: string): JoinResult {
    const room = this.load();
    if (!room) return "missing";
    if (seatOf(room, token) !== null) return "joined";
    if (room.players[1]) return "full";
    this.count(room, "started");
    this.commit({
      ...room,
      players: [room.players[0], { token, name }],
      game: createGame(room.starter, room.variant),
      revision: room.revision + 1,
    });
    return "joined";
  }

  override async fetch(request: Request): Promise<Response> {
    const token = request.headers.get("Sec-WebSocket-Protocol")?.split(",")[1]?.trim() ?? "";
    const headers = { "Sec-WebSocket-Protocol": WS_PROTOCOL };
    const { 0: client, 1: server } = new WebSocketPair();
    const room = this.load();
    const seat = room && seatOf(room, token);

    if (!room || seat === null) {
      // Un refus HTTP serait indiscernable d'une panne réseau côté navigateur.
      server.accept();
      server.close(room ? CLOSE_UNAUTHORIZED : CLOSE_EXPIRED, "refused");
      return new Response(null, { status: 101, webSocket: client, headers });
    }

    this.ctx.acceptWebSocket(server, [seatTag(seat)]);
    server.serializeAttachment({ connectedAt: Date.now() });
    this.broadcast(room);
    await this.ctx.storage.setAlarm(Date.now() + PRESENCE_CHECK_MS);
    return new Response(null, { status: 101, webSocket: client, headers });
  }

  override webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): void {
    const room = this.load();
    if (!room) return socket.close(CLOSE_EXPIRED, "expired");
    const seat: Seat = this.ctx.getTags(socket).includes(seatTag(0)) ? 0 : 1;
    const message = parseClientMessage(raw);
    if (!message) return send(socket, { type: "error", code: "BAD_MESSAGE" });
    this.handle(room, seat, socket, message);
  }

  override webSocketClose(socket: WebSocket): void {
    this.onSocketGone(socket);
  }

  override webSocketError(socket: WebSocket): void {
    this.onSocketGone(socket);
  }

  /** Repère les connexions mortes, puis supprime les parties abandonnées. */
  override async alarm(): Promise<void> {
    const room = this.load();
    if (!room) return;

    const now = Date.now();
    for (const socket of this.ctx.getWebSockets()) {
      const { connectedAt } = socket.deserializeAttachment() as { connectedAt: number };
      const lastPing = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? connectedAt;
      if (now - lastPing > SILENCE_LIMIT_MS) {
        socket.close(1001, "silent");
        this.onSocketGone(socket);
      }
    }

    const expiresAt = room.lastActivity + ROOM_LIFETIME_MS;
    if (now >= expiresAt) {
      for (const socket of this.ctx.getWebSockets()) socket.close(CLOSE_EXPIRED, "expired");
      await this.ctx.storage.deleteAll();
      return;
    }
    const watching = this.openSockets().length > 0;
    await this.ctx.storage.setAlarm(watching ? now + PRESENCE_CHECK_MS : expiresAt);
  }

  private handle(room: Room, seat: Seat, socket: WebSocket, message: ClientMessage): void {
    if (message.type === "identify") {
      const { profile, groups } = message;
      const [host, guest] = room.players;
      return this.save({
        ...room,
        players: seat === 0 ? [{ ...host, profile, groups }, guest] : [host, guest && { ...guest, profile, groups }],
      });
    }
    if (!room.game) return send(socket, { type: "error", code: "NO_GAME" });

    if (message.type === "reaction") {
      const now = Date.now();
      if (now - this.lastReaction[seat] < REACTION_INTERVAL_MS) return;
      this.lastReaction[seat] = now;
      for (const target of this.openSockets()) {
        send(target, { type: "reaction", seat, reaction: message.reaction });
      }
      return;
    }

    if (message.type === "move") {
      // Un coup calculé sur un état périmé (doublon, reconnexion) n'est jamais joué.
      if (message.revision !== room.revision) {
        send(socket, { type: "error", code: "STALE" });
        return send(socket, { type: "state", room: this.viewFor(room, seat) });
      }
      const outcome = applyMove(room.game, seat, message.move);
      if (!outcome.ok) return send(socket, { type: "error", code: outcome.error });
      if (outcome.state.result) {
        this.count(room, "finished");
        this.ctx.waitUntil(this.report(room, outcome.state.result));
      }
      return this.commit({
        ...room,
        game: outcome.state,
        revision: room.revision + 1,
        score: addWin(room.score, outcome.state.result),
      });
    }

    if (!room.game.result) return;
    if (!room.rematch[opponentOf(seat)]) {
      return this.commit({ ...room, rematch: seat === 0 ? [true, false] : [false, true] });
    }
    this.count(room, "started");
    const starter = opponentOf(room.starter);
    this.commit({
      ...room, starter,
      game: createGame(starter, room.variant),
      revision: room.revision + 1,
      rematch: [false, false],
    });
  }

  private count(room: Room, name: Counter): void {
    if (!room.tracked) return;
    this.ctx.waitUntil(this.env.INSIGHTS.getByName("global").count(name).catch((error) => console.error("suivi", error)));
  }

  /** Compte la partie dans le classement général et dans les groupes communs aux deux joueurs. */
  private async report(room: Room, result: Result): Promise<void> {
    const [host, guest] = room.players;
    if (!host.profile || !guest?.profile) return;
    const profiles = [host.profile, guest.profile] as const;
    const names = [host.name, guest.name] as const;
    const winner = result.kind === "win" ? result.winner : null;
    // La date distingue une partie d'une autre qui réutiliserait plus tard le même code.
    const gameKey = `${room.code}:${room.revision}:${Date.now()}`;
    const common = host.groups?.filter((g) => guest.groups?.includes(g)) ?? [];
    const rankings = [
      this.env.GLOBAL_RANKING.getByName("global"),
      ...common.map((code) => this.env.FRIEND_GROUP.getByName(code)),
    ];
    await Promise.all(rankings.map(async (ranking) => {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          return await ranking.record(gameKey, profiles, winner, names);
        } catch (error) {
          console.error(`classement ${ranking.name}, essai ${attempt}`, error);
        }
      }
    }));
  }

  private onSocketGone(gone: WebSocket): void {
    const room = this.load();
    if (room) this.broadcast(room, gone);
  }

  private load(): Room | null {
    const room = this.ctx.storage.kv.get<Room>("room");
    // Les parties créées par une version précédente n'ont ni score ni choix de plateau, ni suivi.
    return room ? { ...room, score: room.score ?? [0, 0], variant: room.variant ?? "small", tracked: room.tracked ?? true } : null;
  }

  private save(room: Room): void {
    this.ctx.storage.kv.put("room", room);
    if (this.openSockets().length === 0) {
      void this.ctx.storage.setAlarm(room.lastActivity + ROOM_LIFETIME_MS);
    }
  }

  private commit(room: Room): void {
    const updated = { ...room, lastActivity: Date.now() };
    this.save(updated);
    this.broadcast(updated);
  }

  private openSockets(seat?: Seat, except?: WebSocket): WebSocket[] {
    return this.ctx
      .getWebSockets(seat === undefined ? undefined : seatTag(seat))
      .filter((s) => s !== except && s.readyState === WebSocket.OPEN);
  }

  private broadcast(room: Room, except?: WebSocket): void {
    for (const seat of [0, 1] as const) {
      const message: ServerMessage = { type: "state", room: this.viewFor(room, seat, except) };
      for (const socket of this.openSockets(seat, except)) send(socket, message);
    }
  }

  private viewFor(room: Room, you: Seat, except?: WebSocket): RoomView {
    const player = (seat: Seat, { name }: Player): PlayerView => ({
      name,
      connected: this.openSockets(seat, except).length > 0,
    });
    const [host, guest] = room.players;
    return {
      code: room.code,
      you,
      players: [player(0, host), guest && player(1, guest)],
      game: room.game && toView(room.game),
      revision: room.revision,
      rematch: room.rematch,
      score: room.score,
    };
  }
}

const seatTag = (seat: Seat) => `seat-${seat}`;

function seatOf(room: Room, token: string): Seat | null {
  if (token === room.players[0].token) return 0;
  if (room.players[1] && token === room.players[1].token) return 1;
  return null;
}

function send(socket: WebSocket, message: ServerMessage): void {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // Connexion coupée entre-temps : webSocketClose préviendra l'adversaire.
  }
}
