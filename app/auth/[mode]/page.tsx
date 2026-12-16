import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import Logo from "@/components/Logo";
import { textLink } from "@/components/ui/actions";
import AuthForm from "@/features/auth/AuthForm";
import { isMode, screens } from "@/features/auth/model";
import styles from "@/features/auth/Layout.module.css";

type Props = { params: Promise<{ mode: string }> };
export async function generateMetadata({ params }: Props) {
  const { mode } = await params;
  return {
    title: isMode(mode) ? screens[mode][0] + " — DamTap" : "DamTap",
    robots: { index: false },
  };
}

export default async function AuthPage({ params }: Props) {
  const { mode } = await params;
  if (!isMode(mode)) notFound();
  const register = mode === "register";
  return (
    <main
      id="main"
      className={
        styles.page +
        " grid min-h-dvh place-items-center bg-home px-6 py-8 phone:block phone:bg-white phone:px-5 phone:pt-[calc(var(--space-5)+env(safe-area-inset-top))]"
      }
    >
      <div className="mx-auto w-full max-w-5xl phone:max-w-105">
        <Link
          className={textLink + " mb-3 phone:mb-5"}
          href="/offers"
        >
          <ArrowLeft size={17} />
          Вернуться к предложениям
        </Link>
        <div
          className={[
            "grid grid-cols-[45%_55%] overflow-hidden",
            "rounded-hero border border-border bg-white shadow-search",
            "phone:block phone:overflow-visible phone:border-0 phone:shadow-none",
          ].join(" ")}
        >
          <aside className="relative flex min-h-156 flex-col overflow-hidden bg-cream tablet:min-h-140 phone:hidden">
            <div
              className="absolute -top-20 -right-12 h-40 w-48 -rotate-12 rounded-pill bg-sage"
              aria-hidden
            />
            <div className="relative px-10 pt-9 tablet:px-6">
              <Link
                href="/"
                aria-label="DamTap — на главную"
              >
                <Logo priority />
              </Link>
              <p className="mt-5 text-page leading-(--leading-heading) font-extrabold tracking-[-.035em] text-balance tablet:text-section-compact">
                {register
                  ? "Откройте вкус Астаны"
                  : "Вкусная еда по разумной цене"}
              </p>
              <p className="mt-3 max-w-80 text-body leading-normal text-muted-readable tablet:text-label">
                {register
                  ? "Находите блюда рядом и помогайте кафе и пекарням сокращать отходы."
                  : "Заходите за любимыми блюдами из кафе и пекарен Астаны."}
              </p>
            </div>
            <div className={styles.art + " relative min-h-80 flex-1"}>
              <Image
                alt=""
                fill
                unoptimized
                className="object-cover object-top"
                src={
                  register
                    ? "/images/auth-bakery.webp"
                    : "/images/auth-promenade.webp"
                }
                loading="lazy"
              />
            </div>
          </aside>
          <section className="mx-auto grid w-full max-w-105 min-w-0 content-center gap-5 py-8 compact:px-6 phone:gap-5 phone:p-0">
            <Link
              href="/"
              aria-label="DamTap — на главную"
              className="hidden phone:inline-flex"
            >
              <Logo />
            </Link>
            <div>
              <h1 className="text-page-compact leading-(--leading-heading) font-extrabold tracking-[-.03em] phone:text-section-compact">
                {screens[mode][0]}
              </h1>
              <p className="mt-2 text-label text-muted-readable">
                {screens[mode][1]}
              </p>
            </div>
            <AuthForm
              mode={mode}
              key={mode}
            />
          </section>
        </div>
      </div>
    </main>
  );
}
