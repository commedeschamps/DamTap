"use client";

import { useMemo, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { useSession } from "@/features/auth/Session";
import { useCustomerData } from "@/features/customer/CustomerData";
import { readFavoriteIds } from "@/lib/favorites";
import type { Offer } from "@/features/offers/model/offer";
import {
  guestServerSnapshot,
  guestSnapshot,
  setGuestFavorite,
  subscribeGuest,
} from "./guest-store";

export default function useFavorites(
  offers: readonly Pick<Offer, "id" | "title">[],
): [string[], (id: string) => void] {
  const { user, loading, unavailable } = useSession();
  const account = useCustomerData();
  const raw = useSyncExternalStore(
    subscribeGuest,
    guestSnapshot,
    guestServerSnapshot,
  );
  const guest = useMemo(() => readFavoriteIds(raw), [raw]);
  const favorites = user ? account.favorites : guest;

  function toggle(id: string) {
    if (loading || unavailable) {
      toast.error("Подождите, пока DamTap проверит вход в аккаунт.");
      return;
    }
    if (user && !account.profile) {
      account.refresh();
      toast.error("Избранное загружается. Попробуйте ещё раз.");
      return;
    }
    const wasSelected = (
      user ? favorites : readFavoriteIds(guestSnapshot())
    ).includes(id);
    const title =
      offers.find((offer) => offer.id === id)?.title ?? "Предложение";

    async function save(selected: boolean, undo = false) {
      try {
        let persisted = true;
        if (user) await account.setFavorite(id, selected);
        else persisted = setGuestFavorite(id, selected);
        if (undo) return;
        toast.success(
          `${title}: ${selected ? "добавлено в избранное" : "убрано из избранного"}`,
          {
            id: `favorite-${id}`,
            description: persisted
              ? "Избранное обновлено."
              : "Изменение сохранится только до закрытия страницы.",
            action: {
              label: "Отменить",
              onClick: () => void save(!selected, true),
            },
          },
        );
      } catch {
        toast.error("Не удалось сохранить избранное. Попробуйте ещё раз.", {
          id: `favorite-${id}`,
        });
      }
    }
    void save(!wasSelected);
  }
  return [favorites, toggle];
}
