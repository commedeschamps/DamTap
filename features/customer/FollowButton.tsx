"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { buttonClass } from "@/components/ui/actions";
import { useSession } from "@/features/auth/Session";
import { authPath } from "@/features/auth/model";
import { ApiError } from "@/shared/api/client";
import { broadcastCustomerChange, customerRequest } from "./api";
import { readFollowState } from "./contract";
import useCustomerRead from "./useCustomerRead";

export default function FollowButton({
  restaurant,
  returnTo,
  initial,
  onChange,
  compact = false,
}: {
  restaurant: string;
  returnTo: string;
  initial?: boolean;
  onChange?: () => void;
  compact?: boolean;
}) {
  const { user, loading, unavailable, enabled, expire } = useSession();
  const path = "following/" + restaurant;
  const { data, failed, reload, setData } = useCustomerRead(
    enabled && initial === undefined ? path : null,
    readFollowState,
  );
  const [optimistic, setOptimistic] = useState<{
    subject: string;
    selected: boolean;
  }>();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const known = initial ?? data;
  const following =
    user && optimistic?.subject === user.id ? optimistic.selected : known;

  async function change() {
    if (!user || busy.current || following === undefined) return;
    const previous = optimistic;
    const selected = !following;
    busy.current = true;
    setSaving(true);
    setOptimistic({ subject: user.id, selected });
    try {
      await customerRequest(user.id, path, readFollowState, {
        body: { selected },
      });
      if (initial === undefined) {
        setData(selected);
        setOptimistic(undefined);
      }
      broadcastCustomerChange();
      onChange?.();
    } catch (error) {
      setOptimistic(previous);
      if (error instanceof ApiError && error.status === 401) expire();
      else toast.error("Не удалось изменить подписку. Попробуйте ещё раз.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const style = compact
    ? buttonClass("outline", "px-3.5 py-2 text-meta")
    : buttonClass(following ? "outline" : "primary");
  if (!enabled) {
    if (compact) return null;
    return (
      <button
        className={style}
        disabled
      >
        Вход недоступен
      </button>
    );
  }
  if (loading || unavailable)
    return (
      <button
        className={style}
        disabled
      >
        {unavailable ? "Вход недоступен" : "Проверяем вход…"}
      </button>
    );
  if (!user)
    return (
      <Link
        className={style}
        href={authPath("login", returnTo)}
      >
        Войти и подписаться
      </Link>
    );
  if (failed && following === undefined)
    return (
      <button
        className={style}
        onClick={reload}
      >
        Повторить загрузку подписки
      </button>
    );

  return (
    <button
      className={style}
      aria-pressed={following}
      disabled={saving || following === undefined}
      onClick={() => void change()}
    >
      {following === undefined
        ? "Загружаем подписку…"
        : following
          ? "Отписаться"
          : "Подписаться"}
    </button>
  );
}
