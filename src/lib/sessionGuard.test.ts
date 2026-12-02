import { describe, it, expect } from "vitest";
import { idleState, browserWasClosed, IDLE_LIMIT_MS, IDLE_WARNING_MS } from "./sessionGuard";

describe("sessionGuard", () => {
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
    expect(browserWasClosed(false, 10_000, 100_000)).toBe(true);
  });
});
