import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import Logo from "@/components/Logo";
import { textLink } from "@/components/ui/actions";
import AuthForm from "@/features/auth/AuthForm";
import { isMode, returnPath, screens } from "@/features/auth/model";
import styles from "@/features/auth/Layout.module.css";
import bakeryArt from "@/public/images/auth-bakery.webp";
import promenadeArt from "@/public/images/auth-promenade.webp";

type Props = {
  params: Promise<{ mode: string }>;
  searchParams: Promise<{ next?: string; error?: string }>;
};

const problems: Readonly<Record<string, string>> = {
  expired: "Время ожидания входа истекло. Попробуйте снова.",
  cancelled: "Вы отменили вход. Попробуйте снова, когда будете готовы.",
  provider: "Не удалось завершить вход. Попробуйте снова позже.",
  session: "Сессия истекла. Войдите снова, чтобы продолжить.",
};

export async function generateMetadata({ params }: Props) {
  const { mode } = await params;
  return {
    title: isMode(mode) ? screens[mode][0] + " — DamTap" : "DamTap",
    robots: { index: false },
  };
}

export default async function AuthPage({ params, searchParams }: Props) {
  const { mode } = await params;
  if (!isMode(mode)) notFound();
  const { error, next } = await searchParams;
  const register = mode === "register";
  return (
    <main
      id="main"
      className={[
        styles.page,
        "grid min-h-dvh content-center bg-home",
        "px-6 pt-6 pb-[calc(var(--space-6)+env(safe-area-inset-bottom))]",
        "phone:content-start phone:px-4",
        "phone:pt-[calc(var(--space-4)+env(safe-area-inset-top))]",
      ].join(" ")}
    >
      <div className="mx-auto w-full max-w-6xl phone:max-w-lg">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-x-3 phone:mb-3">
          <Link
            href="/"
            aria-label="DamTap — на главную"
          >
            <Logo priority />
          </Link>
          <Link
            className={textLink}
            href="/offers"
          >
            <ArrowLeft
              aria-hidden
              size={17}
            />
            К предложениям
          </Link>
        </header>

        <div
          className={[
            "grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]",
            "overflow-hidden rounded-hero border border-border bg-white",
            "phone:grid-cols-1 phone:rounded-section",
          ].join(" ")}
        >
          <section
            aria-labelledby="auth-heading"
            className={[
              "col-start-2 row-start-1 grid min-w-0 content-center",
              "min-h-[34rem] gap-6 px-10 py-12 laptop:px-8",
              "phone:col-start-1 phone:min-h-0 phone:gap-5 phone:px-5 phone:py-6",
            ].join(" ")}
          >
            <div>
              <h1
                id="auth-heading"
                className={[
                  "text-page leading-(--leading-heading) font-extrabold",
                  "tracking-[-.04em] text-balance phone:text-page-compact",
                ].join(" ")}
              >
                {screens[mode][0]}
              </h1>
              <p className="mt-3 max-w-[36ch] text-body leading-normal text-pretty text-muted-readable">
                {screens[mode][1]}
              </p>
            </div>
            <AuthForm
              mode={mode}
              key={mode}
              returnTo={
                next === "reservations"
                  ? "/account/reservations"
                  : returnPath(next)
              }
              initialProblem={
                typeof error === "string" && Object.hasOwn(problems, error)
                  ? problems[error]
                  : ""
              }
            />
          </section>

          <div
            className={[
              "relative isolate col-start-1 row-start-1 grid content-end overflow-hidden bg-sage",
              "phone:row-start-2 phone:min-h-44",
            ].join(" ")}
          >
            <Image
              alt=""
              fill
              className="object-cover object-[center_45%] phone:object-[center_22%]"
              src={register ? bakeryArt : promenadeArt}
              sizes={
                "(max-width: 540px) calc(100vw - 2rem), " +
                "(max-width: 767px) 32rem, (max-width: 1199px) 53vw, 38rem"
              }
            />
            <p
              className={[
                styles.caption,
                "relative p-9 text-page leading-(--leading-heading)",
                "font-extrabold tracking-[-.035em] text-balance text-white",
                "tablet:p-6 tablet:text-section-compact phone:hidden",
              ].join(" ")}
            >
              {register
                ? "Откройте вкус Астаны"
                : "Вкусная еда по разумной цене"}
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
