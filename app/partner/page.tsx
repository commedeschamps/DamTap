import type { Metadata } from "next";
import { labels } from "@/features/admin/model";
import Link from "next/link";
import { buttonClass } from "@/components/ui/actions";
import CloseoutWorkspace from "@/features/partner/CloseoutWorkspace";
import { ApiError, queryString } from "@/shared/api/client";
import {
  closeout,
  daily,
  location,
  member,
  offer,
  operationalReport,
  pageOf,
  paymentRevision,
  priceHistoryEntry,
  rankedLocation,
  rankedOffer,
  reservation,
  restaurant,
  summary,
  type Location,
  type Restaurant,
} from "@/features/partner/contract";
import {
  Empty,
  Frame,
  Panel,
  Problem,
  Standalone,
} from "@/features/partner/Dashboard";
import {
  defaultPeriod,
  href,
  pageSize,
  periodQuery,
  tradingDay,
  readScope,
  uuid,
  type Scope,
  type Search,
} from "@/features/partner/model";
import {
  Offers,
  Reservations,
  RestaurantSettings,
} from "@/features/partner/Operations";
import {
  Chart,
  KPIs,
  OperationalResults,
  PickupQueue,
  Range,
  Ranking,
  Rates,
} from "@/features/partner/Reports";
import {
  getApplicantStatus,
  getPartner,
  selector,
} from "@/features/partner/server";

export const metadata: Metadata = {
  title: "Кабинет партнёра — DamTap",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

async function readTab(
  scope: Scope,
  active: Restaurant,
  locations: Location[],
) {
  const path = "/" + active.id;
  const locationId = scope.location;
  const page = { page: scope.page ?? 0, size: pageSize };
  if (scope.tab === "offers") {
    const data = await getPartner(path + "/offers", pageOf(offer), {
      ...page,
      locationId,
    });
    const historyOffer =
      scope.op === "history" && scope.id && uuid.test(scope.id)
        ? data.items.find((item) => item.id === scope.id)
        : undefined;
    const priceHistory = historyOffer
      ? await getPartner(
          path + "/offers/" + historyOffer.id + "/price-history",
          pageOf(priceHistoryEntry),
          { size: 20 },
        )
      : undefined;
    return (
      <Offers
        scope={scope}
        data={data}
        locations={locations}
        priceHistory={priceHistory}
      />
    );
  }
  const now = new Date();
  if (scope.tab === "closeout") {
    const day = scope.day ?? tradingDay(now);
    const data = await getPartner(path + "/closeouts/" + day, closeout);
    return (
      <CloseoutWorkspace
        scope={{ ...scope, day }}
        data={data}
        locations={locations}
        role={active.role}
      />
    );
  }
  if (scope.tab === "reservations") {
    const data = await getPartner(path + "/reservations", pageOf(reservation), {
      ...page,
      locationId,
      status: scope.status,
    });
    const paymentOrder =
      scope.op === "payment" && scope.id && uuid.test(scope.id)
        ? data.items.find(
            (item) => item.id === scope.id && item.status === "PICKED_UP",
          )
        : undefined;
    const paymentHistory = paymentOrder
      ? await getPartner(
          path + "/reservations/" + paymentOrder.id + "/payment",
          pageOf(paymentRevision),
          { size: 10 },
        )
      : undefined;
    return (
      <Reservations
        scope={scope}
        data={data}
        now={now.getTime()}
        locations={locations}
        paymentHistory={paymentHistory}
      />
    );
  }
  if (scope.tab === "settings") {
    const people =
      active.role === "OWNER"
        ? await getPartner(path + "/members", pageOf(member), page)
        : undefined;
    return (
      <RestaurantSettings
        scope={scope}
        restaurant={active}
        locations={locations}
        people={people}
      />
    );
  }

  const initial = defaultPeriod(now);
  const from = scope.from ?? initial.from;
  const through = scope.through ?? initial.through;
  const range = (
    <Range
      key={from + through}
      scope={scope}
      from={from}
      through={through}
    />
  );
  const period = periodQuery(from, through);
  if (!period) {
    return (
      <>
        {range}
        <p
          role="alert"
          className="text-label font-bold text-error"
        >
          Выберите период от 1 до 366 дней. Конечная дата должна быть не раньше
          начальной.
        </p>
      </>
    );
  }
  const filter = { ...period, locationId };
  const base = path + "/analytics";
  if (scope.tab === "overview") {
    const [metrics, days, pickups] = await Promise.all([
      getPartner(base + "/summary", summary, filter),
      getPartner(base + "/daily", daily, filter),
      getPartner(path + "/reservations", pageOf(reservation), {
        locationId,
        status: "ACTIVE",
        pickupOrder: true,
        size: 5,
      }),
    ]);
    return (
      <>
        {range}
        <KPIs metrics={metrics} />
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <PickupQueue
            scope={scope}
            reservations={pickups.items}
            locations={locations}
          />
          <Chart days={days} />
        </div>
      </>
    );
  }

  const [metrics, days, offers, byLocation, operations] = await Promise.all([
    getPartner(base + "/summary", summary, filter),
    getPartner(base + "/daily", daily, filter),
    getPartner(base + "/offers", pageOf(rankedOffer), { ...filter, ...page }),
    getPartner(base + "/locations", pageOf(rankedLocation), {
      ...filter,
      page: scope.locationsPage ?? 0,
      size: pageSize,
    }),
    getPartner(base + "/operations", operationalReport, filter).then(
      (report) => ({ report }),
      (error: unknown) => ({ error }),
    ),
  ]);
  return (
    <>
      {range}
      {"report" in operations ? (
        <OperationalResults
          report={operations.report}
          exportHref={
            "/api/auth/partner/restaurants/" +
            active.id +
            "/analytics/operations/export?" +
            queryString(filter)
          }
        />
      ) : (
        <Problem
          error={operations.error}
          retry={href(scope)}
        />
      )}
      <KPIs metrics={metrics} />
      <Rates metrics={metrics} />
      <Chart days={days} />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Ranking
          scope={scope}
          data={offers}
          locations={locations}
        />
        <Ranking
          scope={scope}
          data={byLocation}
          locations={locations}
          byLocation
        />
      </div>
    </>
  );
}

export default async function PartnerPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const query = await searchParams;
  const selection = readScope(query);
  let memberships: Restaurant[];
  try {
    memberships = await selector("", restaurant);
  } catch (error) {
    return (
      <Standalone>
        <Problem
          error={error}
          retry={href(selection)}
        />
      </Standalone>
    );
  }
  if (!memberships.length) {
    let application;
    try {
      application = await getApplicantStatus();
    } catch (error) {
      return (
        <Standalone>
          <Problem
            error={error}
            retry="/partner"
          />
        </Standalone>
      );
    }
    if (application) {
      return (
        <Standalone>
          <Panel title="Заявка партнёра">
            <div className="grid gap-2 p-4">
              <p className="font-bold">{application.venue}</p>
              <p role="status">
                {labels[application.status] ?? application.status}
              </p>
              {application.reason && (
                <p className="wrap-anywhere">{application.reason}</p>
              )}
            </div>
          </Panel>
        </Standalone>
      );
    }
    return (
      <Standalone>
        <Panel title="У аккаунта нет доступа к заведению">
          <Empty>
            Войдите под аккаунтом владельца или попросите владельца заведения
            выдать вам доступ.
          </Empty>
          <div className="px-4 pb-4">
            <Link
              href="/account"
              className={buttonClass("outline")}
            >
              Открыть профиль
            </Link>
          </div>
        </Panel>
      </Standalone>
    );
  }

  const active = selection.restaurant
    ? memberships.find(({ id }) => id === selection.restaurant)
    : memberships[0];
  if (!active) {
    return (
      <Standalone>
        <Problem
          error={new ApiError("http", 404)}
          retry="/partner"
        />
      </Standalone>
    );
  }

  const scope: Scope = {
    ...selection,
    restaurant: active.id,
    location:
      selection.tab === "closeout"
        ? undefined
        : selection.location || undefined,
  };
  let locations: Location[] = [];
  let content;
  try {
    locations = await selector("/" + active.id + "/locations", location);
    if (scope.location && !locations.some(({ id }) => id === scope.location)) {
      if (scope.tab !== "settings") throw new ApiError("http", 404);
      scope.location = undefined;
    }
    content = await readTab(scope, active, locations);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    content = (
      <Problem
        error={error}
        retry={href(
          scope,
          status === 403 || status === 404
            ? { location: undefined, restaurant: undefined, tab: "overview" }
            : {},
        )}
      />
    );
  }
  return (
    <Frame
      scope={scope}
      active={active}
      restaurants={memberships}
      locations={locations}
    >
      {query.saved === "1" && (
        <p
          role="status"
          className="rounded-small bg-green-soft px-4 py-2.5 text-label font-bold text-success"
        >
          Изменения сохранены.
        </p>
      )}
      {content}
    </Frame>
  );
}
