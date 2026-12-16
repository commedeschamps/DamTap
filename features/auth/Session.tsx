"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import { command, session, type Customer } from "./api";

type State = {
  user: Customer | null;
  loading: boolean;
  unavailable: boolean;
  enabled: boolean;
  refresh: () => Promise<Customer | null>;
  logout: () => Promise<void>;
};
const Context = createContext<State | null>(null);
export function useSession() {
  const state = useContext(Context);
  if (!state) throw new Error("SessionProvider missing");
  return state;
}

export function SessionProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const [user, setUser] = useState<Customer | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(enabled);
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    try {
      const current = await session(controller.signal);
      controller.signal.throwIfAborted();
      setUnavailable(false);
      setUser(current);
      return current;
    } catch (error) {
      if (!controller.signal.aborted) {
        setUnavailable(true);
        setUser(null);
      }
      throw error;
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      void refresh().catch(() => undefined);
    };
    sync();
    window.addEventListener("focus", sync);
    return () => {
      active.current?.abort();
      window.removeEventListener("focus", sync);
    };
  }, [enabled, refresh]);
  async function logout() {
    await command("logout", {});
    active.current?.abort();
    setUser(null);
    setUnavailable(false);
    setLoading(false);
  }
  return (
    <Context.Provider
      value={{ user, loading, enabled, unavailable, refresh, logout }}
    >
      {children}
    </Context.Provider>
  );
}
