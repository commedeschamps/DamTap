"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { useSession } from "@/features/auth/Session";
import { ApiError } from "@/shared/api/client";
import { withFavoriteMembership } from "@/lib/favorites";
import {
  claimGuestFavorites,
  finishGuestImport,
} from "@/features/favorites/guest-store";
import {
  broadcastCustomerChange,
  customerChanged,
  customerRequest,
} from "./api";
import {
  favoriteId,
  readFavorites,
  readPreferences,
  readProfile,
  readUnread,
  type Preferences,
  type Profile,
} from "./contract";

type Snapshot = {
  subject: string;
  profile?: Profile;
  failed?: boolean;
  unread?: number;
};

type Scope = {
  subject: string;
  signal: AbortSignal;
  queue: Promise<unknown>;
  revision: number;
  unreadRevision: number;
  refreshing: boolean;
};

type Pending = { selected: boolean; revision: number };
type State = {
  profile: Profile | undefined;
  favorites: string[];
  failed: boolean;
  unread: number | undefined;
  refresh: () => void;
  setFavorite: (id: string, selected: boolean) => Promise<void>;
  savePreferences: (preferences: Preferences) => Promise<void>;
  setUnread: (unread: number) => void;
};

const Context = createContext<State | null>(null);
const noPending = new Map<string, Pending>();

async function migrateGuest(scope: Scope, profile: Profile): Promise<Profile> {
  async function migrate() {
    let favorites = profile.favorites;
    scope.signal.throwIfAborted();
    const ids = claimGuestFavorites(scope.subject, favoriteId);
    for (let index = 0; index < ids.length; index += 50) {
      const batch = ids.slice(index, index + 50);
      try {
        favorites = await customerRequest(
          scope.subject,
          "favorites/import",
          readFavorites,
          {
            body: { ids: batch },
            signal: scope.signal,
          },
        );
        scope.signal.throwIfAborted();
      } catch {
        if (!scope.signal.aborted) {
          toast.error("Не удалось перенести избранное с этого устройства.", {
            id: "favorite-import",
          });
        }
        break;
      }
      finishGuestImport(scope.subject, ids.slice(index + batch.length));
    }
    return { ...profile, favorites };
  }
  if (navigator.locks) {
    return navigator.locks.request(
      "damtap-guest-favorites",
      { signal: scope.signal },
      migrate,
    );
  }
  return migrate();
}

export function CustomerDataProvider({ children }: { children: ReactNode }) {
  const { user, expire } = useSession();
  const subject = user?.id;
  const current = useRef<Scope | undefined>(undefined);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [overrides, setOverrides] = useState<{
    subject: string;
    items: Map<string, Pending>;
  }>();

  const update = useCallback(
    (scope: Scope, change: (previous: Snapshot) => Snapshot) => {
      if (scope.signal.aborted || current.current !== scope) return;
      setSnapshot((previous) =>
        change(
          previous?.subject === scope.subject
            ? previous
            : { subject: scope.subject },
        ),
      );
    },
    [],
  );

  const refresh = useCallback(() => {
    const scope = current.current;
    if (!scope || scope.refreshing || scope.signal.aborted) return;
    scope.refreshing = true;
    const revision = scope.revision;
    const unreadRevision = scope.unreadRevision;
    const { subject, signal } = scope;
    const profile = customerRequest(subject, "profile", readProfile, { signal })
      .then(async (data) => {
        if (scope.revision !== revision || signal.aborted) return;
        const migrated = await migrateGuest(scope, data).catch(() => data);
        if (scope.revision === revision)
          update(scope, (previous) => ({
            ...previous,
            profile: migrated,
            failed: false,
          }));
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) expire();
        else update(scope, (previous) => ({ ...previous, failed: true }));
      });
    const unread = customerRequest(
      subject,
      "notifications/unread",
      readUnread,
      { signal },
    )
      .then((unread) => {
        if (scope.unreadRevision === unreadRevision)
          update(scope, (previous) => ({ ...previous, unread }));
      })
      .catch(() => undefined);
    void Promise.all([profile, unread]).finally(() => {
      scope.refreshing = false;
    });
  }, [expire, update]);

  useEffect(() => {
    if (!subject) return;
    const controller = new AbortController();
    const scope: Scope = {
      subject,
      signal: controller.signal,
      queue: Promise.resolve(),
      revision: 0,
      unreadRevision: 0,
      refreshing: false,
    };
    current.current = scope;
    refresh();
    function sync(event: StorageEvent) {
      if (event.key === customerChanged) refresh();
    }
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", sync);
    return () => {
      controller.abort();
      if (current.current === scope) current.current = undefined;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", sync);
    };
  }, [refresh, subject]);

  const data = snapshot?.subject === subject ? snapshot : undefined;
  const pending =
    overrides?.subject === subject
      ? (overrides?.items ?? noPending)
      : noPending;
  let favorites = data?.profile?.favorites ?? [];
  for (const [id, { selected }] of pending) {
    favorites = withFavoriteMembership(favorites, id, selected);
  }

  function scopeForWrite() {
    const scope = current.current;
    if (!scope || scope.subject !== subject || !data?.profile) {
      refresh();
      throw new Error("Customer data still loading");
    }
    return scope;
  }

  async function setFavorite(id: string, selected: boolean) {
    const scope = scopeForWrite();
    const revision = ++scope.revision;
    setOverrides((previous) => ({
      subject: scope.subject,
      items: new Map(
        previous?.subject === scope.subject ? previous.items : [],
      ).set(id, { selected, revision }),
    }));
    const mutation = scope.queue.then(async () => {
      scope.signal.throwIfAborted();
      const favorites = await customerRequest(
        scope.subject,
        "favorites",
        readFavorites,
        {
          body: { id, selected },
          signal: scope.signal,
        },
      );
      scope.revision += 1;
      update(scope, (previous) =>
        previous.profile
          ? { ...previous, profile: { ...previous.profile, favorites } }
          : previous,
      );
      broadcastCustomerChange();
    });
    scope.queue = mutation.catch(() => undefined);
    try {
      await mutation;
    } finally {
      setOverrides((previous) => {
        if (
          previous?.subject !== scope.subject ||
          previous.items.get(id)?.revision !== revision
        )
          return previous;
        const items = new Map(previous.items);
        items.delete(id);
        return { ...previous, items };
      });
    }
  }

  async function savePreferences(preferences: Preferences) {
    const scope = scopeForWrite();
    scope.revision += 1;
    const saved = await customerRequest(
      scope.subject,
      "preferences",
      readPreferences,
      {
        body: preferences,
        signal: scope.signal,
      },
    );
    scope.revision += 1;
    update(scope, (previous) =>
      previous.profile
        ? { ...previous, profile: { ...previous.profile, preferences: saved } }
        : previous,
    );
    broadcastCustomerChange();
  }

  const setUnread = useCallback(
    (unread: number) => {
      const scope = current.current;
      if (scope && scope.subject === subject) {
        scope.unreadRevision += 1;
        update(scope, (previous) => ({ ...previous, unread }));
      }
    },
    [subject, update],
  );

  return (
    <Context.Provider
      value={{
        profile: data?.profile,
        favorites,
        failed: data?.failed === true,
        unread: data?.unread,
        refresh,
        setFavorite,
        savePreferences,
        setUnread,
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useCustomerData() {
  const state = useContext(Context);
  if (!state) throw new Error("CustomerDataProvider missing");
  return state;
}
