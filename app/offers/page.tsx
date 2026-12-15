import { loadingPage } from "@/components/ui/Status";
import { buttonClass } from "@/components/ui/actions";
import OffersLoading from "@/components/OffersLoading";
import Link from "next/link";
import { Suspense } from "react";
import Catalogue from "@/components/Catalogue";
import ApiUnavailable from "@/components/ApiUnavailable";
import { getCatalogue } from "@/features/offers/api/server";
import { catalogueQuery } from "@/features/catalogue/api/query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { createLoader } from "nuqs/server";
import { catalogueParsers } from "@/lib/search-params";

export const dynamic = "force-dynamic";
export const metadata = { title: "Предложения рядом — DamTap" };

const load = createLoader(catalogueParsers);

async function CatalogueData({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = await load(searchParams);

  if (["soups", "sushi", "salads"].includes(filters.category)) {
    return (
      <main
        id="main"
        className={loadingPage}
      >
        <h1>Эта категория пока недоступна</h1>
        <p>Сервер пока поддерживает только основные категории.</p>
        <Link
          className={buttonClass()}
          href="/offers"
        >
          Смотреть предложения
        </Link>
      </main>
    );
  }

  const query = catalogueQuery({
    ...filters,
    nearby: false,
    sort: filters.sort === "distance" ? "recommended" : filters.sort,
  });
  const page = await getCatalogue(query).catch(() => null);
  if (!page) return <ApiUnavailable />;

  return (
    <Suspense
      fallback={
        <main
          id="main"
          className={loadingPage}
          aria-busy="true"
        >
          Загружаем предложения…
        </main>
      }
    >
      <NuqsAdapter>
        <Catalogue
          initialPage={page}
          initialQuery={query}
          initialNow={page.initialNow}
        />
      </NuqsAdapter>
    </Suspense>
  );
}

export default function OffersPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<OffersLoading />}>
      <CatalogueData {...props} />
    </Suspense>
  );
}
