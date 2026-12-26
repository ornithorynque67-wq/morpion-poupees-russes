interface Env {
  GAME_ROOM: DurableObjectNamespace<import("./gameRoom.ts").GameRoom>;
  FRIEND_GROUP: DurableObjectNamespace<import("./friendGroup.ts").FriendGroup>;
}

declare namespace Cloudflare {
  interface Env {
    GAME_ROOM: DurableObjectNamespace<import("./gameRoom.ts").GameRoom>;
  FRIEND_GROUP: DurableObjectNamespace<import("./friendGroup.ts").FriendGroup>;
  }
  interface GlobalProps {
    mainModule: typeof import("./index.ts");
  }
}
