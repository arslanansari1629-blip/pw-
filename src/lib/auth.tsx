import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type AuthMethod = "google" | "guest";

export interface SessionUser {
  name: string;
  email?: string;
  method: AuthMethod;
  avatar?: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  ready: boolean;
  signInWithGoogle: () => Promise<void>;
  guestAccess: () => void;
  signOut: () => void;
}

const STORAGE_KEY = "eduvibe.session";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setUser(JSON.parse(raw) as SessionUser);
    } catch {
      /* ignore corrupt storage */
    }
    setReady(true);
  }, []);

  const persist = useCallback((next: SessionUser | null) => {
    setUser(next);
    try {
      if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    // Mock OAuth — replace with a real provider (e.g. Firebase/Auth0) when wiring auth.
    await new Promise((r) => setTimeout(r, 700));
    persist({
      name: "Physics Wallah Student",
      email: "student@eduvibe.cc",
      method: "google",
    });
  }, [persist]);

  const guestAccess = useCallback(() => {
    persist({ name: "Guest Learner", method: "guest" });
  }, [persist]);

  const signOut = useCallback(() => persist(null), [persist]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, ready, signInWithGoogle, guestAccess, signOut }),
    [user, ready, signInWithGoogle, guestAccess, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
