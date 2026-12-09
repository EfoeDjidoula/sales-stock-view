import { describe, it, expect } from "vitest";
import { idleState, browserWasClosed, startBrowserSession, ACTIVITY_KEY, HEARTBEAT_KEY, BROWSER_SESSION_KEY, IDLE_LIMIT_MS, IDLE_WARNING_MS } from "./sessionGuard";

describe("sessionGuard", () => {
  it("initializes a fresh login even after the previous hour expired", () => {
    localStorage.setItem(ACTIVITY_KEY, "1");
    sessionStorage.removeItem(BROWSER_SESSION_KEY);
    startBrowserSession(7_200_000);
    expect(sessionStorage.getItem(BROWSER_SESSION_KEY)).toBe("1");
    expect(browserWasClosed(true, Number(localStorage.getItem(HEARTBEAT_KEY)), 7_200_000)).toBe(false);
    expect(idleState(Number(localStorage.getItem(ACTIVITY_KEY)), 7_200_000)).toBe("active");
    expect(idleState(Number(localStorage.getItem(ACTIVITY_KEY)), 10_800_000)).toBe("expired");
  });
  it("expires after one hour of inactivity", () => {
    expect(idleState(0, IDLE_LIMIT_MS)).toBe("expired");
    expect(idleState(0, IDLE_LIMIT_MS - 1)).toBe("warning");
  });
  it("warns two minutes before expiry", () => {
    expect(idleState(0, IDLE_LIMIT_MS - IDLE_WARNING_MS)).toBe("warning");
    expect(idleState(0, IDLE_LIMIT_MS - IDLE_WARNING_MS - 1)).toBe("active");
  });
  it("detects a closed browser but keeps reloads and new tabs", () => {
    expect(browserWasClosed(true, null, 100_000)).toBe(false);
    expect(browserWasClosed(false, 95_000, 100_000)).toBe(false);
    expect(browserWasClosed(false, null, 100_000)).toBe(true);
    expect(browserWasClosed(false, 5_000, 100_000)).toBe(true);
    expect(browserWasClosed(false, 40_000, 100_000)).toBe(false); // throttled background tab (~1/min) still counts as open
  });
});
