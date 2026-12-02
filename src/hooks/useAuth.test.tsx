import { act, renderHook, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ACTIVITY_KEY, BROWSER_SESSION_KEY, HEARTBEAT_KEY } from "@/lib/sessionGuard";

const auth = vi.hoisted(() => ({
  listener: null as null | ((event: string, session: unknown) => void),
  signInWithPassword: vi.fn(), signOut: vi.fn(), getSession: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {
  ...auth,
  onAuthStateChange: (listener: typeof auth.listener) => {
    auth.listener = listener;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  },
} } }));
vi.mock("@/lib/offlineCache", () => ({ clearOfflineCache: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn().mockResolvedValue(undefined) }));
import { AuthProvider, useAuth } from "./useAuth";

const session = { user: { id: "test-user" } };
const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear(); sessionStorage.clear();
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signOut.mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe("explicit login session guard", () => {
  it("keeps a new login signed in when SIGNED_IN fires before the password call resolves", async () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now() - 3_600_001));
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let complete: ((value: { error: null }) => void) | undefined;
    auth.signInWithPassword.mockImplementation(() => {
      auth.listener?.("SIGNED_IN", session);
      return new Promise((resolve) => { complete = resolve; });
    });
    let login: ReturnType<typeof result.current.signIn> | undefined;
    await act(async () => { login = result.current.signIn("test@example.test", "test-password"); });
    expect(result.current.user?.id).toBe("test-user");
    expect(sessionStorage.getItem(BROWSER_SESSION_KEY)).toBe("1");
    expect(Number(localStorage.getItem(ACTIVITY_KEY))).toBeGreaterThan(Date.now() - 1000);
    expect(auth.signOut).not.toHaveBeenCalled();
    await act(async () => { complete?.({ error: null }); await login; });
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("does not initialize a session for rejected credentials", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid credentials" } });
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { await result.current.signIn("test@example.test", "wrong-password"); });
    expect(sessionStorage.getItem(BROWSER_SESSION_KEY)).toBeNull();
    expect(localStorage.getItem(ACTIVITY_KEY)).toBeNull();
    expect(result.current.user).toBeNull();
  });
  it("still rejects a restored session after browser closure", async () => {
    auth.getSession.mockResolvedValue({ data: { session } });
    renderHook(useAuth, { wrapper });
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce());
    expect(sessionStorage.getItem(BROWSER_SESSION_KEY)).toBeNull();
    expect(localStorage.getItem(HEARTBEAT_KEY)).toBeNull();
  });
});