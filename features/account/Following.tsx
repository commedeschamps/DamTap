"use client";

import { useState } from "react";
import Link from "next/link";
import { Store } from "lucide-react";

import { buttonClass, textLink } from "@/components/ui/actions";
import FollowButton from "@/features/customer/FollowButton";
import { readFollowing } from "@/features/customer/contract";
import useCustomerRead from "@/features/customer/useCustomerRead";
import { AccountHeading, AccountLoadError, AccountSkeleton } from "./ui";

export default function Following() {
  const [page, setPage] = useState(0);
  const { data, failed, reload } = useCustomerRead(
    "following?page=" + page,
    readFollowing,
  );

  return (
    <div className="grid gap-5 sm:gap-7">
      <AccountHeading title="Мои заведения" />
      {failed && (
        <AccountLoadError retry={reload}>
          Не удалось загрузить подписки.
        </AccountLoadError>
      )}
      {!data && !failed && <AccountSkeleton />}
      {data?.total === 0 && (
        <div className="border-y border-border py-7">
          <p className="max-w-prose text-muted-readable">
            Подпишитесь на заведение, чтобы найти его здесь. Уведомления о новых
            предложениях можно включить в настройках.
          </p>
          <Link
            href="/offers"
            className={textLink}
          >
            Перейти в каталог
          </Link>
        </div>
      )}
      {!!data?.items.length && (
        <ul className="divide-y divide-border border-y border-border">
          {data.items.map(({ id, name, available }) => (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Store
                  className="shrink-0 text-primary"
                  size={20}
                  aria-hidden="true"
                />
                {available ? (
                  <Link
                    href={"/restaurants/" + id}
                    className={
                      textLink +
                      " min-w-0 font-bold wrap-anywhere whitespace-normal"
                    }
                  >
                    {name}
                  </Link>
                ) : (
                  <div>
                    <p className="font-bold wrap-anywhere">{name}</p>
                    <p className="text-label text-muted-readable">
                      Временно недоступно
                    </p>
                  </div>
                )}
              </div>
              <FollowButton
                restaurant={id}
                returnTo="/account/following"
                initial
                onChange={reload}
              />
            </li>
          ))}
        </ul>
      )}
      {data && (page > 0 || data.total > data.size) && (
        <nav
          aria-label="Страницы подписок"
          className="flex flex-wrap items-center gap-3"
        >
          <button
            className={buttonClass("outline")}
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Назад
          </button>
          <span className="text-label text-muted-readable">
            Страница {page + 1}
          </span>
          <button
            className={buttonClass("outline")}
            disabled={(page + 1) * data.size >= data.total}
            onClick={() => setPage(page + 1)}
          >
            Дальше
          </button>
        </nav>
      )}
    </div>
  );
}
