import type { Activity } from "../shared/insights.ts";
import { session } from "./session.ts";

const sent = new Set<string>();

const post = (body: object) => fetch("/api/activity", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true,
});

/** Signale un usage, au plus une fois par jour. Un échec est sans conséquence. */
export function track(activity: Activity): void {
  if (!session.trackingAllowed()) return;
  const key = `${new Date().toDateString()} ${activity}`;
  if (sent.has(key)) return;
  sent.add(key);
  post({ visitor: session.visitor(), activity }).catch(() => sent.delete(key));
}

export function startTracking(): void {
  const visit = () => { if (document.visibilityState === "visible" && location.pathname !== "/createur") track("visit"); };
  visit();
  document.addEventListener("visibilitychange", visit);
}

/** Refuser efface aussi du serveur ce qui était lié à cet appareil. */
export async function setTracking(allowed: boolean): Promise<void> {
  if (!allowed) {
    const response = await post({ visitor: session.visitor(), forget: true });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }
  session.allowTracking(allowed);
  sent.clear();
  if (allowed) track("visit");
}
