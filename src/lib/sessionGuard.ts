/**
 * Session guard: sign out after inactivity and when the browser was closed.
 * Presentation/session hygiene only; the server still validates every token.
 */
export const IDLE_LIMIT_MS = 60 * 60 * 1000;
export const IDLE_WARNING_MS = 2 * 60 * 1000;
export const TAB_HEARTBEAT_MS = 5_000;
// Hidden tabs throttle timers to ~1/min, so allow 90 s before assuming no tab is open.
export const TAB_ALIVE_MS = 90_000;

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

/**
 * Without network the saved sign-in cannot be checked by the server. Keep showing it only
 * in a tab whose session was opened by a real login in this browser session and is not idle.
 */
export function offlineSessionAllowed(hasTabMarker: boolean, lastActivity: number | null, now: number): boolean {
  return hasTabMarker && lastActivity !== null && idleState(lastActivity, now) !== "expired";
}

export const TAB_CHANNEL = "lumatek.tabs";

/** Ask other open tabs of the app whether they are alive (messages are not throttled like timers). */
export function anotherTabAlive(timeoutMs = 500): Promise<boolean> {
  if (typeof BroadcastChannel === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const ch = new BroadcastChannel(TAB_CHANNEL);
    const done = (v: boolean) => { clearTimeout(timer); ch.close(); resolve(v); };
    const timer = setTimeout(() => done(false), timeoutMs);
    ch.onmessage = (e) => { if (e.data === "alive") done(true); };
    ch.postMessage("ping");
  });
}

/** Answer pings from new tabs while this tab holds a live session. */
export function answerTabPings(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const ch = new BroadcastChannel(TAB_CHANNEL);
  ch.onmessage = (e) => { if (e.data === "ping") ch.postMessage("alive"); };
  return () => ch.close();
}
