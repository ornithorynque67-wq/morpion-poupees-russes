import { DurableObject } from "cloudflare:workers";
import {
  GROUP_MAX_MEMBERS, rankMembers, type GroupLookup, type JoinResult,
} from "../shared/protocol.ts";

export const GROUP_LIFETIME_MS = 365 * 24 * 60 * 60 * 1000;
const COUNTED_LIMIT = 200;

interface Member {
  /** Identifiant secret de l'appareil du joueur : ne sort jamais d'ici. */
  readonly profile: string;
  readonly name: string;
  readonly wins: number;
  readonly losses: number;
  readonly draws: number;
}

interface Group {
  readonly code: string;
  readonly name: string;
  readonly members: readonly Member[];
  /** Parties déjà comptées : un second envoi est sans effet. */
  readonly counted: readonly string[];
}

const newMember = (profile: string, name: string): Member => ({ profile, name, wins: 0, losses: 0, draws: 0 });

/** Un groupe d'amis et son classement, alimenté uniquement par les parties arbitrées par `GameRoom`. */
export class FriendGroup extends DurableObject<Env> {
  /** Renvoie false si ce code est déjà pris. */
  create(code: string, groupName: string, profile: string, name: string): boolean {
    if (this.load()) return false;
    this.save({ code, name: groupName, members: [newMember(profile, name)], counted: [] });
    return true;
  }

  lookup(profile: string): GroupLookup {
    const group = this.load();
    if (!group) return { status: "missing" };
    if (!group.members.some((m) => m.profile === profile)) {
      return group.members.length >= GROUP_MAX_MEMBERS
        ? { status: "full" }
        : { status: "open", name: group.name, size: group.members.length };
    }
    const members = group.members.map(({ profile: owner, ...visible }) => ({ ...visible, you: owner === profile }));
    return { status: "member", name: group.name, members: rankMembers(members) };
  }

  /** Rejoindre de nouveau ne fait que changer le pseudo. */
  join(profile: string, name: string): JoinResult {
    const group = this.load();
    if (!group) return "missing";
    const known = group.members.some((m) => m.profile === profile);
    if (!known && group.members.length >= GROUP_MAX_MEMBERS) return "full";
    const members = known
      ? group.members.map((m) => (m.profile === profile ? { ...m, name } : m))
      : [...group.members, newMember(profile, name)];
    this.save({ ...group, members });
    return "joined";
  }

  async leave(profile: string): Promise<void> {
    const group = this.load();
    if (!group) return;
    const members = group.members.filter((m) => m.profile !== profile);
    if (members.length === 0) await this.ctx.storage.deleteAll();
    else this.save({ ...group, members });
  }

  /** `winner` : place du gagnant dans `profiles`, ou null pour un nul. */
  record(gameKey: string, profiles: readonly [string, string], winner: 0 | 1 | null, _names?: readonly [string, string]): void {
    const group = this.load();
    if (!group || group.counted.includes(gameKey) || profiles[0] === profiles[1]) return;
    if (!profiles.every((p) => group.members.some((m) => m.profile === p))) return;
    const members = group.members.map((m) => {
      const seat = profiles.indexOf(m.profile);
      if (seat === -1) return m;
      if (winner === null) return { ...m, draws: m.draws + 1 };
      return seat === winner ? { ...m, wins: m.wins + 1 } : { ...m, losses: m.losses + 1 };
    });
    this.save({ ...group, members, counted: [...group.counted, gameKey].slice(-COUNTED_LIMIT) });
  }

  /** Personne n'a joué ni changé quoi que ce soit depuis un an. */
  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }

  private load(): Group | null {
    return this.ctx.storage.kv.get<Group>("group") ?? null;
  }

  private save(group: Group): void {
    this.ctx.storage.kv.put("group", group);
    void this.ctx.storage.setAlarm(Date.now() + GROUP_LIFETIME_MS);
  }
}
