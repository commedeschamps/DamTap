import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";

import ApiUnavailable from "@/components/ApiUnavailable";
import OfferImage from "@/components/OfferImage";
import { buttonClass, textLink } from "@/components/ui/actions";
import CustomerOfferList from "@/features/customer/CustomerOfferList";
import FollowButton from "@/features/customer/FollowButton";
import { readPublicRestaurant } from "@/features/customer/contract";
import { uuid } from "@/features/partner/model";
import { ApiError, queryString } from "@/shared/api/client";
import { serverApi } from "@/shared/api/server";

export const dynamic = "force-dynamic";

const days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    page?: string | string[];
    locations?: string | string[];
  }>;
};

function pageNumber(value?: string | string[]) {
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return 0;
  return Math.min(100000, Number(value));
}

function Pagination({
  title,
  page,
  size,
  total,
  href,
}: {
  title: string;
  page: number;
  size: number;
  total: number;
  href: (page: number) => string;
}) {
  if (page === 0 && total <= size) return null;
  return (
    <nav
      aria-label={title}
      className="flex flex-wrap items-center gap-3"
    >
      {page > 0 && (
        <Link
          href={href(page - 1)}
          className={buttonClass("outline")}
        >
          Назад
        </Link>
      )}
      <span className="text-label text-muted-readable">
        Страница {page + 1}
      </span>
      {(page + 1) * size < total && page < 100000 && (
        <Link
          href={href(page + 1)}
          className={buttonClass("outline")}
        >
          Дальше
        </Link>
      )}
    </nav>
  );
}

async function getPublicRestaurant(
  id: string,
  page: number,
  locationPage: number,
) {
  const restaurant = await serverApi(
    "restaurants/" + id + "?" + queryString({ page, locationPage }),
    readPublicRestaurant,
  );
  return { ...restaurant, initialNow: Date.now() };
}

export default async function RestaurantPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const search = await searchParams;
  const page = pageNumber(search.page);
  const locationPage = pageNumber(search.locations);
  const path = "/restaurants/" + id;
  const result = await getPublicRestaurant(id, page, locationPage).then(
    (restaurant) => ({ restaurant, error: null }),
    (error: unknown) => ({ restaurant: null, error }),
  );
  if (result.error instanceof ApiError && result.error.status === 404)
    notFound();
  if (!result.restaurant) return <ApiUnavailable />;
  const { name, locations, offers, photos, initialNow } = result.restaurant;

  function href(offersPage: number, locationsPage: number, section: string) {
    const query = queryString({
      page: offersPage || undefined,
      locations: locationsPage || undefined,
    });
    return path + (query ? "?" + query : "") + "#" + section;
  }

  return (
    <main
      id="main"
      className="bg-home"
    >
      <div className="page-container grid gap-8 py-5 sm:gap-12 sm:py-9">
        <header className="grid gap-3">
          <Link
            href="/offers"
            className={textLink + " justify-self-start"}
          >
            <ArrowLeft
              size={17}
              aria-hidden="true"
            />{" "}
            К предложениям
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
            <h1 className="min-w-0 text-page leading-tight font-extrabold tracking-tight wrap-anywhere">
              {name}
            </h1>
            <FollowButton
              restaurant={id}
              returnTo={path}
            />
          </div>
        </header>

        <section
          id="restaurant-offers"
          className="grid scroll-mt-28 gap-4"
          aria-labelledby="restaurant-offers-title"
        >
          <h2
            id="restaurant-offers-title"
            className="text-dialog leading-tight font-extrabold tracking-tight"
          >
            Текущие предложения
          </h2>
          {offers.items.length > 0 ? (
            <CustomerOfferList
              offers={offers.items}
              now={initialNow}
              pickupInstructions
            />
          ) : (
            <p
              role="status"
              className="border-y border-border py-6 text-muted-readable"
            >
              {page > 0
                ? "На этой странице больше нет предложений."
                : "У заведения пока нет доступных предложений."}
            </p>
          )}
          <Pagination
            title="Страницы предложений"
            {...offers}
            href={(next) => href(next, locationPage, "restaurant-offers")}
          />
        </section>

        <section
          id="restaurant-locations"
          className="grid scroll-mt-28 gap-4"
          aria-labelledby="restaurant-locations-title"
        >
          <h2
            id="restaurant-locations-title"
            className="text-dialog leading-tight font-extrabold tracking-tight"
          >
            Адреса и часы работы
          </h2>
          {locations.items.length ? (
            <ul className="divide-y divide-border border-y border-border">
              {locations.items.map((item) => (
                <li
                  key={item.id}
                  className="grid gap-3 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6"
                >
                  <div className="flex items-start gap-2">
                    <MapPin
                      size={19}
                      className="mt-0.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <h3 className="font-extrabold wrap-anywhere">
                        {item.name}
                      </h3>
                      <address className="text-label wrap-anywhere text-muted-readable not-italic">
                        {item.address}, Астана
                      </address>
                    </div>
                  </div>
                  {item.hours.length ? (
                    <dl className="grid max-w-64 grid-cols-[2rem_1fr] gap-x-3 gap-y-1 pl-7 text-label tabular-nums sm:pl-0">
                      {[...item.hours]
                        .sort((a, b) => a.day - b.day)
                        .map((slot) => (
                          <div
                            key={slot.day}
                            className="contents"
                          >
                            <dt className="text-muted-readable">
                              {days[slot.day - 1]}
                            </dt>
                            <dd>
                              {slot.opensAt.slice(0, 5)}–
                              {slot.closesAt.slice(0, 5)}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  ) : (
                    <p className="text-label text-muted-readable">
                      Часы работы пока не указаны.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-readable">
              Адреса на этой странице не указаны.
            </p>
          )}
          <Pagination
            title="Страницы адресов"
            {...locations}
            href={(next) => href(page, next, "restaurant-locations")}
          />
        </section>

        {photos.length > 0 && (
          <section
            className="grid gap-4"
            aria-labelledby="restaurant-photos"
          >
            <h2
              id="restaurant-photos"
              className="text-dialog leading-tight font-extrabold tracking-tight"
            >
              Фото от заведения
            </h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo, index) => (
                <li
                  key={photo}
                  className="relative aspect-4/3 overflow-hidden rounded-card bg-surface-subtle"
                >
                  <OfferImage
                    path={photo}
                    alt={`Фото ${index + 1} от «${name}»`}
                    fill
                    sizes="(max-width: 640px) 45vw, (max-width: 1280px) 30vw, 380px"
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
