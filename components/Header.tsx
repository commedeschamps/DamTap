"use client";

import styles from "./Header.module.css";
import { iconButton } from "@/components/ui/actions";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import * as Popover from "@radix-ui/react-popover";
import { navigationSpring } from "@/lib/motion";

import { Heart, Info, MapPin, Menu, Search, Utensils, X } from "lucide-react";
import Logo from "./Logo";

type Props = {
  onFavorites: () => void;
  favoritesOnly: boolean;
  favoriteCount: number;
};

const mobileItem = [
  "relative isolate flex min-h-12 min-w-0 flex-1 flex-col items-center",
  "justify-center gap-1 bg-transparent",
  "p-1 text-caption leading-tight font-semibold text-muted-readable",
  "aria-[current]:text-primary-dark",
  "focus-visible:outline-offset-[-3px]",
].join(" ");
const indicator =
  "mobile-nav-indicator absolute inset-0 -z-1 rounded-small bg-green-soft";

export default function Header({
  onFavorites,
  favoritesOnly,
  favoriteCount,
}: Props) {
  const pathname = usePathname();
  const isCatalogue = pathname === "/offers" || pathname.startsWith("/offers/");
  const [menuOpen, setMenuOpen] = useState(false);
  const mobileActive = isCatalogue
    ? favoritesOnly
      ? "favorites"
      : "offers"
    : "home";

  return (
    <>
      <a
        className="fixed -top-24 left-4 z-100 rounded-button bg-white p-3 focus:top-3"
        href="#main"
      >
        Перейти к содержимому
      </a>
      <header className="site-header sticky top-0 z-30 border-b border-border bg-white">
        <div className="header-inner page-container flex min-h-(--header-height) items-center gap-5 phone:gap-3 narrow:gap-2">
          <Link
            href="/"
            className="brand mr-5 inline-flex shrink-0 compact:mr-auto"
            aria-label="DamTap — на главную"
          >
            <Logo priority />
          </Link>
          <nav
            className={`desktop-menu flex items-center gap-1 text-label font-semibold compact:hidden ${styles.desktopMenu}`}
            aria-label="Основная навигация"
          >
            <Link
              href="/offers"
              aria-current={isCatalogue && !favoritesOnly ? "page" : undefined}
            >
              Предложения
            </Link>
            <Link href="/#how-it-works">Как это работает</Link>
            <Link href="/#business">Для заведений</Link>
            <Link href="/#about">О DamTap</Link>
          </nav>
          <Popover.Root
            open={menuOpen}
            onOpenChange={setMenuOpen}
          >
            <Popover.Trigger
              className={`tablet-menu-trigger ${styles.tabletMenuTrigger} ${iconButton}`}
              aria-label="Меню навигации"
            >
              {menuOpen ? (
                <X aria-hidden="true" />
              ) : (
                <Menu aria-hidden="true" />
              )}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                className={`tablet-menu-panel z-45 w-65 rounded-card bg-white p-2 shadow-dialog ${styles.tabletMenuPanel}`}
                sideOffset={12}
                align="end"
                collisionPadding={16}
              >
                <nav aria-label="Навигация на планшете">
                  <Link
                    href="/offers"
                    aria-current={
                      isCatalogue && !favoritesOnly ? "page" : undefined
                    }
                    onClick={() => setMenuOpen(false)}
                  >
                    Предложения
                  </Link>
                  <Link
                    href="/#how-it-works"
                    onClick={() => setMenuOpen(false)}
                  >
                    Как это работает
                  </Link>
                  <Link
                    href="/#business"
                    onClick={() => setMenuOpen(false)}
                  >
                    Для заведений
                  </Link>
                  <Link
                    href="/#about"
                    onClick={() => setMenuOpen(false)}
                  >
                    О DamTap
                  </Link>
                </nav>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <span
            className={[
              "header-city ml-auto inline-flex items-center gap-2",
              "text-label font-semibold whitespace-nowrap text-primary-dark",
              "compact:ml-0 phone:gap-1 phone:text-meta",
            ].join(" ")}
          >
            <MapPin
              size={18}
              aria-hidden="true"
            />
            Астана
          </span>
          <div className={`header-actions flex gap-1 ${styles.headerActions}`}>
            <Link
              className={`${iconButton} search-link`}
              href={
                favoritesOnly && favoriteCount === 0
                  ? "/offers#catalogue-search"
                  : pathname === "/offers"
                    ? "#catalogue-search"
                    : isCatalogue
                      ? "/offers#catalogue-search"
                      : "#food-search"
              }
              onClick={(event) => {
                if (favoritesOnly && favoriteCount === 0) return;
                if (pathname !== "/offers" && pathname !== "/") return;
                const input = document.querySelector<HTMLInputElement>(
                  pathname === "/" ? "#food-search" : "#catalogue-search input",
                );
                if (input) {
                  event.preventDefault();
                  input.focus();
                  input.scrollIntoView({ block: "center" });
                }
              }}
              aria-label="Поиск продуктов"
            >
              <Search aria-hidden="true" />
            </Link>
            <button
              className={`${iconButton} favorites-control relative`}
              onClick={onFavorites}
              aria-label={`Избранное: ${favoriteCount}`}
              aria-pressed={favoritesOnly}
            >
              <Heart
                aria-hidden="true"
                fill={favoritesOnly ? "currentColor" : "none"}
              />
              {favoriteCount > 0 && (
                <span className="favorite-count absolute top-0 right-0 rounded-pill bg-primary px-1 text-caption text-white">
                  {favoriteCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>
      <nav
        className={[
          "mobile-nav fixed inset-x-0 bottom-0 z-30 hidden",
          "min-h-(--navigation-height)",
          "border-t border-border bg-white",
          "p-2 pb-[calc(var(--space-2)+env(safe-area-inset-bottom))]",
          "phone:flex",
          styles.mobileNav,
        ].join(" ")}
        aria-label="Мобильная навигация"
      >
        <Link
          className={mobileItem}
          href="/"
          aria-label="Главная"
          aria-current={pathname === "/" ? "page" : undefined}
        >
          {mobileActive === "home" && (
            <motion.span
              className={indicator}
              layoutId="mobile-nav-indicator"
              transition={navigationSpring}
            />
          )}
          <Logo symbolOnly />
          <span>Главная</span>
        </Link>
        <Link
          className={mobileItem}
          href="/offers"
          aria-current={isCatalogue && !favoritesOnly ? "page" : undefined}
        >
          {mobileActive === "offers" && (
            <motion.span
              className={indicator}
              layoutId="mobile-nav-indicator"
              transition={navigationSpring}
            />
          )}
          <Utensils
            size={23}
            aria-hidden="true"
          />
          <span>Каталог</span>
        </Link>
        <button
          className={mobileItem}
          onClick={onFavorites}
          aria-label={`Избранное: ${favoriteCount}`}
          aria-pressed={favoritesOnly}
          aria-current={isCatalogue && favoritesOnly ? "location" : undefined}
        >
          {mobileActive === "favorites" && (
            <motion.span
              className={indicator}
              layoutId="mobile-nav-indicator"
              transition={navigationSpring}
            />
          )}
          <Heart
            size={23}
            aria-hidden="true"
            fill={favoritesOnly ? "currentColor" : "none"}
          />
          <span>Избранное</span>
          {favoriteCount > 0 && (
            <span
              className={[
                "mobile-favorite-count absolute top-0",
                "left-[calc(50%+var(--space-1))] min-w-4.5",
                "rounded-pill bg-primary",
                "px-1 text-caption text-white",
                "tabular-nums",
              ].join(" ")}
              aria-hidden="true"
            >
              {favoriteCount}
            </span>
          )}
        </button>
        <Link
          className={mobileItem}
          href="/#about"
        >
          <Info
            size={23}
            aria-hidden="true"
          />
          <span>О DamTap</span>
        </Link>
      </nav>
    </>
  );
}
