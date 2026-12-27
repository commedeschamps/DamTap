import BusinessDialog from "./BusinessDialog";
import { buttonClass } from "@/components/ui/actions";
import DeferredScene from "./DeferredScene";
import Image from "next/image";
import panorama from "@/public/images/business-closing-time.webp";
import {
  ArrowRight,
  ChartNoAxesCombined,
  Leaf,
  UsersRound,
} from "lucide-react";
import s from "./BusinessBanner.module.css";

const benefits = [
  { Icon: UsersRound, label: "Новые покупатели" },
  { Icon: ChartNoAxesCombined, label: "Дополни\u00adтельная выручка" },
  { Icon: Leaf, label: "Меньше пищевых отходов" },
];

export default function BusinessBanner() {
  return (
    <section
      className="relative isolate page-container overflow-hidden rounded-hero bg-primary-dark text-white"
      id="business"
      aria-labelledby="business-title"
    >
      <div className={`relative isolate ${s.banner}`}>
        <div
          className={[
            "px-4 pt-7 min-[971px]:w-[45%] min-[971px]:py-5 min-[971px]:pr-0",
            "min-[971px]:pl-[3%] min-[1201px]:py-[2.8%] min-[1201px]:pl-[4%]",
            "md:max-[971px]:px-8 md:max-[971px]:pt-8",
          ].join(" ")}
        >
          <strong className="mb-3 block text-label text-green-soft">
            DamTap для заведений
          </strong>
          <h2
            id="business-title"
            className={s.title}
          >
            {"Закрывайте смену, "}
            <span className="block text-green-soft">а не возможности.</span>
          </h2>
          <p className="max-w-[42ch] pt-4 pb-5 text-pretty max-[1201px]:py-3 max-[1201px]:text-label">
            Предлагайте непроданные блюда новым покупателям вместо того, чтобы
            списывать их.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 xl:gap-x-5">
            <BusinessDialog>
              <button className={buttonClass("custom", s.connect)}>
                Условия подключения <ArrowRight size={17} />
              </button>
            </BusinessDialog>
            <a
              className="inline-flex min-h-control items-center text-label font-semibold underline underline-offset-4"
              href="#how-it-works"
            >
              Как это работает
            </a>
          </div>
          <small className="mt-2 block text-meta">
            Подайте заявку — подключение бесплатно.
          </small>
          <ul
            className={[
              "mt-6 grid grid-cols-3 text-center text-meta leading-(--leading-ui)",
              "font-semibold max-[1201px]:text-caption",
              "max-md:-mx-2 xl:mt-8",
            ].join(" ")}
          >
            {benefits.map(({ Icon, label }) => (
              <li
                key={label}
                className="flex flex-col items-center gap-2 px-1 text-balance wrap-anywhere first:text-pretty"
              >
                <Icon
                  size={28}
                  strokeWidth={1.8}
                  className="text-cream max-md:size-6"
                  aria-hidden="true"
                />
                <span className="max-w-[16ch]">{label}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={s.art}>
          <DeferredScene className={s.scene}>
            <Image
              src={panorama}
              fill
              sizes="(max-width: 970px) 100vw, (max-width: 1360px) 66vw, 845px"
              alt="Перед закрытием владелец пекарни в Астане размещает предложения в DamTap на планшете. На прилавке остались круассаны и тарталетки, рядом собраны заказы."
            />
            <Image
              className={s.mark}
              src="/brand/damtap-symbol-192.png"
              width={80}
              height={80}
              alt=""
            />
          </DeferredScene>
        </div>
      </div>
    </section>
  );
}
