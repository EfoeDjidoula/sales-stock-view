/**
 * Session guard: sign out after inactivity and when the browser was closed.
 * Presentation/session hygiene only; the server still validates every token.
 */
export const IDLE_LIMIT_MS = 60 * 60 * 1000;
export const IDLE_WARNING_MS = 2 * 60 * 1000;
export const TAB_HEARTBEAT_MS = 5_000;
export const TAB_ALIVE_MS = 15_000;

export const ACTIVITY_KEY = "lumatek.lastActivity";
export const HEARTBEAT_KEY = "lumatek.tabHeartbeat";
export const BROWSER_SESSION_KEY = "lumatek.browserSession";

/** Call only for a successful explicit login, before exposing its user to React. */
export function startBrowserSession(now: number): void {
  try { sessionStorage.setItem(BROWSER_SESSION_KEY, "1"); } catch { /* storage unavailable */ }
  for (const key of [ACTIVITY_KEY, HEARTBEAT_KEY]) {
    try { localStorage.setItem(key, String(now)); } catch { /* storage unavailable */ }
  }
}

export type IdleState = "active" | "warning" | "expired";

export function idleState(lastActivity: number, now: number): IdleState {
  const idle = now - lastActivity;
  if (idle >= IDLE_LIMIT_MS) return "expired";
  if (idle >= IDLE_LIMIT_MS - IDLE_WARNING_MS) return "warning";
  return "active";
}

/**
 * A tab without the per-tab marker was opened after the browser closed unless
 * another tab of the app sent a heartbeat recently (new tab, same browser).
 */
export function browserWasClosed(hasTabMarker: boolean, lastHeartbeat: number | null, now: number): boolean {
  if (hasTabMarker) return false;
  return lastHeartbeat === null || now - lastHeartbeat > TAB_ALIVE_MS;
}
