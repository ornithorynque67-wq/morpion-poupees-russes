import {
  CLOSE_EXPIRED, CLOSE_UNAUTHORIZED, PING, PONG, WS_PROTOCOL,
  type ClientMessage, type ServerMessage,
} from "../shared/protocol.ts";

const PING_EVERY_MS = 15_000;
const PONG_TIMEOUT_MS = 6_000;
const CONNECT_TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [300, 1000, 2000, 4000, 8000];

export interface ConnectionHandlers {
  onMessage(message: ServerMessage): void;
  /** Message à envoyer dès que la connexion est ouverte. */
  greeting(): ClientMessage;
  onStatus(status: "online" | "offline" | "gone"): void;
}

/** Connexion temps réel qui se rétablit seule jusqu'à l'appel de `stop`. */
export class Connection {
  private socket: WebSocket | null = null;
  private attempts = 0;
  private stopped = false;
  private retryTimer = 0;
  private watchdog = 0;
  private readonly pingTimer: number;

  constructor(private code: string, private token: string, private handlers: ConnectionHandlers) {
    this.pingTimer = window.setInterval(() => this.ping(), PING_EVERY_MS);
    window.addEventListener("online", this.wake);
    document.addEventListener("visibilitychange", this.wake);
    this.connect();
  }

  /** Renvoie false si le message n'a pas pu partir. */
  send(message: ClientMessage): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    this.ping();
    return true;
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.pingTimer);
    clearTimeout(this.retryTimer);
    clearTimeout(this.watchdog);
    window.removeEventListener("online", this.wake);
    document.removeEventListener("visibilitychange", this.wake);
    this.socket?.close(1000);
    this.socket = null;
  }

  private connect(): void {
    clearTimeout(this.retryTimer);
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const socket = new WebSocket(`${scheme}://${location.host}/api/games/${this.code}/ws`, [WS_PROTOCOL, this.token]);
    this.socket = socket;
    this.watch(CONNECT_TIMEOUT_MS);

    socket.onopen = () => socket.send(JSON.stringify(this.handlers.greeting()));
    socket.onmessage = (event) => {
      if (socket !== this.socket) return;
      clearTimeout(this.watchdog);
      this.watchdog = 0;
      if (event.data === PONG) return;
      this.attempts = 0;
      this.handlers.onStatus("online");
      this.handlers.onMessage(JSON.parse(event.data));
    };
    socket.onclose = (event) => {
      if (socket !== this.socket) return;
      if (event.code === CLOSE_UNAUTHORIZED || event.code === CLOSE_EXPIRED) {
        this.stop();
        this.handlers.onStatus("gone");
      } else {
        this.reconnect();
      }
    };
  }

  private reconnect(): void {
    clearTimeout(this.watchdog);
    this.watchdog = 0;
    const dead = this.socket;
    this.socket = null;
    dead?.close();
    if (this.stopped) return;
    this.handlers.onStatus("offline");
    const delay = RETRY_DELAYS_MS[Math.min(this.attempts++, RETRY_DELAYS_MS.length - 1)];
    this.retryTimer = window.setTimeout(() => this.connect(), delay * (0.8 + Math.random() * 0.4));
  }

  /** Un réseau mobile peut mourir sans prévenir : sans réponse, on se reconnecte. */
  private ping(): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(PING);
    this.watch(PONG_TIMEOUT_MS);
  }

  private watch(delay: number): void {
    if (this.watchdog) return;
    this.watchdog = window.setTimeout(() => {
      this.watchdog = 0;
      this.reconnect();
    }, delay);
  }

  private wake = (): void => {
    if (document.visibilityState === "hidden") return;
    if (this.socket) this.ping();
    else {
      this.attempts = 0;
      this.connect();
    }
  };
}
