import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/actions";
import {
  adminHref,
  readSearch,
  row,
  type Scope,
  type Search,
} from "@/features/admin/model";
import { getAdmin } from "@/features/admin/server";
import {
  DirectoryDetail,
  DirectoryList,
  Overview,
  Workspace,
} from "@/features/admin/Workspace";
import { authPath } from "@/features/auth/model";
import { panel } from "@/features/partner/Dashboard";
import { pageOf } from "@/features/partner/contract";
import { ApiError } from "@/shared/api/client";

export const metadata: Metadata = {
  title: "Администрирование — DamTap",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

function dateFilter(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value + "T00:00:00+05:00"
    : undefined;
}

async function load(scope: Scope) {
  const { section, id } = scope;
  try {
    if (section === "overview") {
      const data = await getAdmin("overview", row);
      return { kind: "overview", data } as const;
    }
    const path = "directory/" + section.toUpperCase();
    if (id) {
      const data = await getAdmin(path + "/" + id, row);
      return { kind: "detail", section, data } as const;
    }
    const data = await getAdmin(path, pageOf(row), {
      page: scope.page,
      q: scope.q,
      status: scope.status,
      restaurantId: scope.restaurantId,
      customerId: scope.customerId,
      from: dateFilter(scope.from),
      to: dateFilter(scope.to),
    });
    return { kind: "directory", section, data } as const;
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    return { kind: "problem", status } as const;
  }
}

function Problem({ scope, status }: { scope: Scope; status: number }) {
  let message = "Не удалось загрузить данные кабинета";
  let action = "Повторить";
  let href = adminHref(scope);
  if (status === 401) {
    message = "Войдите в аккаунт администратора";
    action = "Войти";
    href = authPath("login", "/admin");
  } else if (status === 403) {
    message = "У аккаунта нет прав администратора";
    action = "К предложениям";
    href = "/offers";
  } else if (status === 404) {
    message = "Запись не найдена";
    action = "К списку";
    href = adminHref({ section: scope.section });
  } else if (status === 400) {
    message = "Проверьте параметры поиска";
    action = "Сбросить фильтры";
    href = adminHref({ section: scope.section });
  }
  return (
    <section
      role="alert"
      className={panel + " grid justify-items-start gap-4 p-5"}
    >
      <h2 className="text-title font-extrabold">{message}</h2>
      <Link
        href={href}
        className={buttonClass()}
      >
        {action}
      </Link>
    </section>
  );
}

function Content({
  scope,
  result,
}: {
  scope: Scope;
  result: Awaited<ReturnType<typeof load>>;
}) {
  switch (result.kind) {
    case "overview":
      return <Overview data={result.data} />;
    case "detail":
      return (
        <DirectoryDetail
          section={result.section}
          scope={scope}
          item={result.data}
        />
      );
    case "directory":
      return (
        <DirectoryList
          section={result.section}
          scope={scope}
          data={result.data}
        />
      );
    case "problem":
      return (
        <Problem
          scope={scope}
          status={result.status}
        />
      );
  }
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const scope = readSearch(await searchParams);
  const result = await load(scope);

  return (
    <Workspace section={scope.section}>
      <Content
        scope={scope}
        result={result}
      />
    </Workspace>
  );
}
