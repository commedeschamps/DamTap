"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { endSession, failure, session, type Customer } from "./api";

type State = {
  user: Customer | null;
  loading: boolean;
  unavailable: boolean;
  unavailableMessage: string;
  expired: boolean;
  expire: () => void;
  enabled: boolean;
  refresh: () => Promise<Customer | null>;
  logout: () => Promise<void>;
};
const Context = createContext<State | null>(null);
const subscribeHydration = () => () => {};
const clientHydration = () => true;
const serverHydration = () => false;

export function useSession() {
  const state = useContext(Context);
  // A fast session response can precede hydration of a Suspense boundary.
  // Its first render must still match the anonymous server snapshot.
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    clientHydration,
    serverHydration,
  );
  if (!state) throw new Error("SessionProvider missing");
  return hydrated
    ? state
    : {
        ...state,
        user: null,
        loading: state.enabled,
        unavailable: false,
        unavailableMessage: "",
        expired: false,
      };
}

export function SessionProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const [user, setUser] = useState<Customer | null>(null);
  const [refreshAt, setRefreshAt] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const [unavailableMessage, setUnavailableMessage] = useState("");
  const [expired, setExpired] = useState(false);
  const hadSession = useRef(false);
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
      if (current) setExpired(false);
      else if (hadSession.current) setExpired(true);
      hadSession.current = !!current;
      setUser(current?.customer ?? null);
      setRefreshAt(current ? Date.now() + 1000 * current.expiresIn : 0);
      return current?.customer ?? null;
    } catch (error) {
      if (!controller.signal.aborted) {
        setUnavailable(true);
        setUnavailableMessage(failure(error));
        setUser(null);
        setRefreshAt(0);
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
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) sync();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      active.current?.abort();
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", restore);
    };
  }, [enabled, refresh]);
  useEffect(() => {
    if (!refreshAt) return;
    const timer = setTimeout(
      () => {
        void refresh().catch(() => undefined);
      },
      Math.max(0, refreshAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [refreshAt, refresh]);
  const clear = useCallback((sessionExpired: boolean) => {
    active.current?.abort();
    hadSession.current = false;
    setUser(null);
    setRefreshAt(0);
    setUnavailable(false);
    setLoading(false);
    setExpired(sessionExpired);
  }, []);
  const expire = useCallback(() => clear(true), [clear]);

  async function logout() {
    await endSession();
    clear(false);
  }
  return (
    <Context.Provider
      value={{
        user,
        loading,
        enabled,
        unavailable,
        unavailableMessage,
        expired,
        expire,
        refresh,
        logout,
      }}
    >
      {children}
    </Context.Provider>
  );
}
