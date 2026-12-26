interface Env {
  GAME_ROOM: DurableObjectNamespace<import("./gameRoom.ts").GameRoom>;
  FRIEND_GROUP: DurableObjectNamespace<import("./friendGroup.ts").FriendGroup>;
  GLOBAL_RANKING: DurableObjectNamespace<import("./globalRanking.ts").GlobalRanking>;
}

declare namespace Cloudflare {
  interface Env {
    GAME_ROOM: DurableObjectNamespace<import("./gameRoom.ts").GameRoom>;
  FRIEND_GROUP: DurableObjectNamespace<import("./friendGroup.ts").FriendGroup>;
  GLOBAL_RANKING: DurableObjectNamespace<import("./globalRanking.ts").GlobalRanking>;
  }
  interface GlobalProps {
    mainModule: typeof import("./index.ts");
  }
}
