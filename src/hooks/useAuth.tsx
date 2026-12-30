import { useState, useEffect, useRef, createContext, useContext, ReactNode, type Context } from "react";
import { supabase } from "@/integrations/supabase/client";
import { User, Session } from "@supabase/supabase-js";
import { logAudit } from "@/lib/audit";
import { clearOfflineCache } from "@/lib/offlineCache";
import { logoutWelcomeUrl } from "@/lib/loginBranding";
import { toast } from "sonner";
import {
  ACTIVITY_KEY, BROWSER_SESSION_KEY, HEARTBEAT_KEY, TAB_HEARTBEAT_MS,
  browserWasClosed, idleState, offlineSessionAllowed, startBrowserSession, anotherTabAlive, answerTabPings,
} from "@/lib/sessionGuard";

const readNum = (k: string): number | null => {
  try { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; }
};
const writeNum = (k: string, v: number) => { try { localStorage.setItem(k, String(v)); } catch { /* ignore */ } };

/**
 * Without network an expired access token cannot be refreshed, so the auth client
 * reports no session. Keep the last signed-in user on screen (cached data + device
 * queue only); every server call still needs a valid token once back online.
 */
const storedOfflineUser = (): User | null => {
  if (typeof navigator === "undefined" || navigator.onLine) return null;
  try {
    // Never trust a saved sign-in after the browser was closed or the session went idle.
    if (!offlineSessionAllowed(sessionStorage.getItem(BROWSER_SESSION_KEY) === "1", readNum(ACTIVITY_KEY), Date.now())) return null;
    const ref = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    const raw = localStorage.getItem(`sb-${ref}-auth-token`);
    return raw ? (JSON.parse(raw)?.user ?? null) : null;
  } catch {
    return null;
  }
};

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string, captchaToken?: string | null) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

// Kept on globalThis so a hot reload of this file reuses the same context
// instead of orphaning consumers from the already-mounted provider.
const authContextStore = globalThis as typeof globalThis & { __lumatekAuthContext?: Context<AuthContextType | undefined> };
const AuthContext = (authContextStore.__lumatekAuthContext ??= createContext<AuthContextType | undefined>(undefined));

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const explicitLogin = useRef(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        // SIGNED_IN fires before signInWithPassword resolves. Initialize here,
        // before the guard sees the user, and never reset a restored session.
        if (event === "SIGNED_IN" && session && explicitLogin.current) {
          startBrowserSession(Date.now());
          explicitLogin.current = false;
        }
        setSession(session);
        setUser(session?.user ?? (event === "SIGNED_OUT" ? null : storedOfflineUser()));
        setLoading(false);
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? storedOfflineUser());
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string, captchaToken?: string | null) => {
    await clearOfflineCache();
    explicitLogin.current = true;
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
        options: captchaToken ? { captchaToken } : undefined,
      });
      if (!error) void logAudit("login", "authentification");
      return { error: error ? new Error(error.message) : null };
    } finally {
      explicitLogin.current = false;
    }
  };

  const signOut = async () => {
    // Capture before SIGNED_OUT clears the active workspace and its URL.
    const welcomeUrl = logoutWelcomeUrl(new URLSearchParams(window.location.search).get("tenant"));
    try {
      await logAudit("logout", "authentification");
      await supabase.auth.signOut();
    } catch (error) {
      // Even if signOut fails (e.g. session already expired), clear local state
      console.warn("Sign out error (clearing local state):", error);
    }
    await clearOfflineCache();
    try {
      localStorage.removeItem("lumatek-demo-role");
      // Offline, the auth client keeps the saved sign-in when the server is unreachable: drop it here.
      localStorage.removeItem(`sb-${import.meta.env.VITE_SUPABASE_PROJECT_ID}-auth-token`);
      sessionStorage.removeItem(BROWSER_SESSION_KEY);
    } catch { /* ignore */ }
    // Force clear local state regardless of API response
    setSession(null);
    setUser(null);
    // Keep only the public workspace identity; no session or country is retained.
    window.location.replace(welcomeUrl);
  };

  // Session guard: closed browser on startup, then 60 min of inactivity.
  useEffect(() => {
    if (!user) return;
    const now = Date.now();
    let hasMarker = false;
    try { hasMarker = sessionStorage.getItem(BROWSER_SESSION_KEY) === "1"; } catch { /* ignore */ }
    const last = readNum(ACTIVITY_KEY);
    if (last && idleState(last, now) === "expired") { void signOut(); return; }
    let cancelled = false;
    if (browserWasClosed(hasMarker, readNum(HEARTBEAT_KEY), now)) {
      // Heartbeat may be stale because other tabs are throttled: ask them directly before signing out.
      void anotherTabAlive().then((alive) => {
        if (cancelled) return;
        if (!alive) { void signOut(); return; }
        try { sessionStorage.setItem(BROWSER_SESSION_KEY, "1"); } catch { /* ignore */ }
        writeNum(HEARTBEAT_KEY, Date.now());
      });
    }
    const stopPings = answerTabPings();
    if (!browserWasClosed(hasMarker, readNum(HEARTBEAT_KEY), now)) {
      // Only mark this browser session as live once it is not a reopened browser.
      try { sessionStorage.setItem(BROWSER_SESSION_KEY, "1"); } catch { /* ignore */ }
      writeNum(HEARTBEAT_KEY, now);
    }
    writeNum(ACTIVITY_KEY, now);

    let lastWrite = now;
    let warned = false;
    const onActivity = () => {
      const t = Date.now();
      if (t - lastWrite > 10_000) { lastWrite = t; writeNum(ACTIVITY_KEY, t); }
      if (warned) { warned = false; toast.dismiss("idle-warning"); }
    };
    const check = () => {
      const t = Date.now();
      writeNum(HEARTBEAT_KEY, t);
      const state = idleState(readNum(ACTIVITY_KEY) ?? t, t);
      if (state === "expired") {
        toast.dismiss("idle-warning");
        void signOut();
      } else if (state === "warning" && !warned) {
        warned = true;
        toast.warning("Vous serez déconnecté dans 2 minutes pour inactivité.", {
          id: "idle-warning",
          duration: Infinity,
          action: { label: "Rester connecté", onClick: () => { writeNum(ACTIVITY_KEY, Date.now()); lastWrite = Date.now(); warned = false; } },
        });
      } else if (state === "active" && warned) {
        warned = false;
        toast.dismiss("idle-warning");
      }
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(check, TAB_HEARTBEAT_MS);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
      stopPings();
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  return (
    <AuthContext.Provider value={{ user, session, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
