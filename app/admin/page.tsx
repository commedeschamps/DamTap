import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
} from "lucide-react";
import Logo from "@/components/Logo";
import { buttonClass, textLink } from "@/components/ui/actions";
import ApproveButton from "@/features/admin/ApproveButton";
import { getAdminApplications } from "@/features/admin/server";
import { authPath } from "@/features/auth/model";
import { Empty, panel, Table } from "@/features/partner/Dashboard";
import styles from "@/features/partner/Dashboard.module.css";
import { maxPage, pickupDate } from "@/features/partner/model";
import { ApiError } from "@/shared/api/client";

export const metadata: Metadata = {
  title: "Администрирование — DamTap",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const pageSize = 20;

function readPage(raw: string | string[] | undefined) {
  if (typeof raw !== "string" || !/^\d{1,6}$/.test(raw)) return 0;
  return Math.min(Number(raw), maxPage);
}

function pageHref(page: number) {
  return page > 0 ? "/admin?page=" + page : "/admin";
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main
      id="main"
      className={
        styles.shell + " min-h-dvh bg-surface-subtle px-4 py-6 sm:px-8"
      }
    >
      <div className="mx-auto grid max-w-5xl gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="DamTap, главная"
          >
            <Logo />
          </Link>
          <Link
            href="/offers"
            className={textLink}
          >
            <ArrowLeft
              size={17}
              aria-hidden
            />{" "}
            Маркетплейс
          </Link>
        </header>
        <h1
          className={
            styles.title +
            " text-section-compact font-semibold text-primary-dark"
          }
        >
          Администрирование
        </h1>
        {children}
      </div>
    </main>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const page = readPage((await searchParams).page);
  let data;
  try {
    data = await getAdminApplications(page, pageSize);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    if (status === 401) {
      return (
        <Shell>
          <section className={panel + " grid max-w-2xl gap-3 p-5"}>
            <h2 className="text-title font-extrabold">
              Войдите в аккаунт администратора
            </h2>
            <p className="text-label text-muted-readable">
              Просмотр и одобрение заявок партнёров доступны только
              администратору DamTap.
            </p>
            <div>
              <Link
                href={authPath("login", "/admin")}
                className={buttonClass()}
              >
                Войти
              </Link>
            </div>
          </section>
        </Shell>
      );
    }
    if (status === 403) {
      return (
        <Shell>
          <section
            role="alert"
            className={panel + " grid max-w-2xl gap-3 p-5"}
          >
            <CircleAlert
              aria-hidden
              size={21}
              className="text-error"
            />
            <h2 className="text-title font-extrabold">
              У аккаунта нет прав администратора
            </h2>
            <p className="text-label text-muted-readable">
              Проверьте, что вы вошли под учётной записью из списка
              администраторов площадки.
            </p>
            <div>
              <Link
                href="/offers"
                className={buttonClass()}
              >
                К предложениям
              </Link>
            </div>
          </section>
        </Shell>
      );
    }
    return (
      <Shell>
        <section
          role="alert"
          className={panel + " grid max-w-2xl gap-3 p-5"}
        >
          <CircleAlert
            aria-hidden
            size={21}
            className="text-error"
          />
          <h2 className="text-title font-extrabold">
            Не удалось загрузить заявки
          </h2>
          <p className="text-label text-muted-readable">
            Попробуйте ещё раз. Если ошибка повторится, проверьте доступность
            бэкенда.
          </p>
          <div>
            <Link
              href={pageHref(page)}
              className={buttonClass()}
            >
              Повторить
            </Link>
          </div>
        </section>
      </Shell>
    );
  }

  const last = Math.max(
    0,
    Math.min(maxPage, Math.ceil(data.total / data.size) - 1),
  );

  return (
    <Shell>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-5">
          <div>
            <h2 className="text-title font-extrabold">Заявки партнёров</h2>
            <p className="text-meta text-muted-readable">
              Всего заявок: {data.total}
            </p>
          </div>
        </div>
        {data.items.length ? (
          <Table
            name="Заявки партнёров"
            columns={["Заведение", "Контакт", "Дата заявки", "Действие"]}
          >
            {data.items.map((item) => (
              <tr key={item.id}>
                <td className="font-bold">{item.venue}</td>
                <td className="break-all">{item.email}</td>
                <td className="whitespace-nowrap">
                  <time dateTime={item.createdAt}>
                    {pickupDate(item.createdAt)}
                  </time>
                </td>
                <td>
                  <ApproveButton id={item.id} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Входящих заявок пока нет.</Empty>
        )}
        {(last > 0 || page > 0) && (
          <nav
            aria-label="Страницы заявок"
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2"
          >
            <span className="text-meta text-muted-readable">
              Страница {page + 1} из {last + 1}
            </span>
            <span className="flex items-center gap-4">
              {page > 0 && (
                <Link
                  href={pageHref(Math.min(last, page - 1))}
                  className={textLink}
                >
                  <ChevronLeft
                    size={17}
                    aria-hidden
                  />{" "}
                  Назад
                </Link>
              )}
              {page < last && (
                <Link
                  href={pageHref(page + 1)}
                  className={textLink}
                >
                  Далее{" "}
                  <ChevronRight
                    size={17}
                    aria-hidden
                  />
                </Link>
              )}
            </span>
          </nav>
        )}
      </section>
    </Shell>
  );
}
