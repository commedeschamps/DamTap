import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock3,
  MapPin,
  Search,
  ShoppingBag,
} from "lucide-react";

import { DiscountBadge } from "@/components/OfferLabels";
import { textLink } from "@/components/ui/actions";
import bakery from "@/public/images/steps-bakery.webp";
import pickup from "@/public/images/steps-pickup.webp";
import DeferredScene from "./DeferredScene";
import styles from "./HowItWorks.module.css";

const bookingEnabled = process.env.NEXT_PUBLIC_AUTH_ENABLED === "true";
const photoSizes = [
  "(max-width: 511px) calc(100vw - 32px)",
  "(max-width: 767px) 480px",
  "(max-width: 1359px) 36vw",
  "440px",
].join(", ");

function StepNumber({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className={styles.number}
    >
      {children}
    </span>
  );
}

function JourneyArrow({ curve = false }: { curve?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={styles.arrow}
      viewBox="0 0 100 60"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {curve ? (
        <path d="M3 17c17 28 51 37 60 19 6-14-16-20-17-6-2 22 34 16 48-16M79 16l16-4 2 15" />
      ) : (
        <path d="M4 46C34 47 65 34 92 13M71 13l23-2-5 21" />
      )}
    </svg>
  );
}

function ReservationTicket() {
  return (
    <div className={styles.ticket}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-caption font-bold text-muted-readable">
          {bookingEnabled ? "Пример брони" : "Пример предложения"}
        </p>
        {bookingEnabled && (
          <Check
            aria-hidden="true"
            size={22}
            className="shrink-0 rounded-pill border border-primary p-0.5 text-primary"
          />
        )}
      </div>
      <div className="my-3 flex flex-wrap justify-between gap-x-3 border-y border-dashed border-control-border py-2">
        <span className="text-label">1 × круассан</span>
        <strong className="text-body">990 ₸</strong>
      </div>
      {bookingEnabled && (
        <p className="mb-1 text-meta font-extrabold text-primary-dark">
          Бронь подтверждена
        </p>
      )}
      <p className="flex items-center gap-2 text-meta font-semibold">
        <Clock3
          aria-hidden="true"
          className="size-4 shrink-0 text-primary-dark"
        />
        <span>
          Выдача <span className="whitespace-nowrap">18:30–19:30</span>
        </span>
      </p>
    </div>
  );
}

export default function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="bg-home py-(--section-space)"
      aria-labelledby="how-title"
    >
      <div className="page-container">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6">
          <h2
            id="how-title"
            tabIndex={-1}
          >
            Как работает DamTap?
          </h2>
          <Link
            href="/offers"
            prefetch={false}
            className={`${textLink} font-bold`}
          >
            Смотреть предложения{" "}
            <ArrowRight
              aria-hidden="true"
              size={17}
            />
          </Link>
        </div>

        <ol
          role="list"
          className={`mt-6 grid list-none items-start phone:mt-3 ${styles.collage}`}
        >
          <li className={`relative min-w-0 ${styles.discover}`}>
            <div className={styles.bakery}>
              <div className={styles.photo}>
                <DeferredScene className="absolute inset-0">
                  <Image
                    src={bakery}
                    alt="Круассаны на витрине пекарни"
                    fill
                    sizes={photoSizes}
                    className="object-cover"
                  />
                </DeferredScene>
              </div>
              <DiscountBadge discount={50} />
              <div className={styles.location}>
                <MapPin
                  aria-hidden="true"
                  size={15}
                />
                Астана · Рядом со мной
                <Search
                  aria-hidden="true"
                  size={15}
                />
              </div>
            </div>
            <div className={`${styles.paper} ${styles.discoverNote}`}>
              <StepNumber>01</StepNumber>
              <h3 className={styles.stepTitle}>Найдите предложение</h3>
              <p className={styles.description}>
                Выберите блюда из кафе и пекарен рядом с вами.
              </p>
            </div>
            <JourneyArrow />
          </li>
          <li className={`relative min-w-0 ${styles.reserve}`}>
            <ReservationTicket />
            <div className={`${styles.paper} ${styles.reserveNote}`}>
              <StepNumber>02</StepNumber>
              <h3 className={styles.stepTitle}>
                {bookingEnabled ? "Забронируйте" : "Проверьте детали"}
              </h3>
              <p className={styles.description}>
                {bookingEnabled
                  ? "Выберите количество порций и подтвердите бронь по актуальной цене."
                  : "Проверьте цену, сколько порций осталось и когда их можно забрать."}
              </p>
            </div>
            <JourneyArrow curve />
          </li>
          <li className={`relative min-w-0 ${styles.collect}`}>
            <div className={styles.pickup}>
              <div className={styles.photo}>
                <DeferredScene className="absolute inset-0">
                  <Image
                    src={pickup}
                    alt="Бумажный пакет DamTap на стойке пекарни"
                    fill
                    sizes={photoSizes}
                    className={styles.pickupPhoto}
                  />
                  <Image
                    className={styles.mark}
                    src="/brand/damtap-symbol-64.png"
                    alt=""
                    width={64}
                    height={64}
                  />
                </DeferredScene>
              </div>
              <div className={styles.pickupLabel}>
                <ShoppingBag
                  aria-hidden="true"
                  size={14}
                />
                Стойка выдачи
              </div>
            </div>
            <div className={`${styles.paper} ${styles.collectNote}`}>
              <StepNumber>03</StepNumber>
              <h3 className={styles.stepTitle}>Заберите еду</h3>
              <p className={styles.description}>
                {bookingEnabled
                  ? "Приходите в заведение в часы выдачи и покажите код, чтобы забрать заказ."
                  : "Адрес и условия самовывоза указаны в карточке предложения."}
              </p>
            </div>
          </li>
        </ol>
      </div>
    </section>
  );
}
