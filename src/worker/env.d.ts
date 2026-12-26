interface Env {
  GAME_ROOM: DurableObjectNamespace<import("./gameRoom.ts").GameRoom>;
}

declare namespace Cloudflare {
  interface Env {
    GAME_ROOM: DurableObjectNamespace<import("./gameRoom.ts").GameRoom>;
  }
  interface GlobalProps {
    mainModule: typeof import("./index.ts");
  }
}
