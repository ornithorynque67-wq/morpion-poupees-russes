interface Env {
  GAME_ROOM: DurableObjectNamespace<import("./gameRoom.ts").GameRoom>;
  FRIEND_GROUP: DurableObjectNamespace<import("./friendGroup.ts").FriendGroup>;
  GLOBAL_RANKING: DurableObjectNamespace<import("./globalRanking.ts").GlobalRanking>;
  INSIGHTS: DurableObjectNamespace<import("./insights.ts").Insights>;
  /** Secret choisi par le créateur dans Cloudflare ; absent tant qu'il ne l'a pas fait. */
  ADMIN_PASSWORD?: string;
}

declare namespace Cloudflare {
  interface Env {
    GAME_ROOM: DurableObjectNamespace<import("./gameRoom.ts").GameRoom>;
  FRIEND_GROUP: DurableObjectNamespace<import("./friendGroup.ts").FriendGroup>;
  GLOBAL_RANKING: DurableObjectNamespace<import("./globalRanking.ts").GlobalRanking>;
  INSIGHTS: DurableObjectNamespace<import("./insights.ts").Insights>;
  /** Secret choisi par le créateur dans Cloudflare ; absent tant qu'il ne l'a pas fait. */
  ADMIN_PASSWORD?: string;
  }
  interface GlobalProps {
    mainModule: typeof import("./index.ts");
  }
}
