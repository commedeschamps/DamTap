"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import * as Popover from "@radix-ui/react-popover";
import { navigationSpring } from "@/lib/motion";

import { Heart, Info, MapPin, Menu, Search, Utensils, X } from "lucide-react";
import Logo from "./Logo";

type Props = { onFavorites: () => void; favoritesOnly: boolean; favoriteCount: number };

export default function Header({ onFavorites, favoritesOnly, favoriteCount }: Props) {
  const pathname = usePathname();
  const isCatalogue = pathname === "/offers" || pathname.startsWith("/offers/");
  const [menuOpen, setMenuOpen] = useState(false);
  const mobileActive = isCatalogue ? (favoritesOnly ? "favorites" : "offers") : "home";

  return (
    <>
      <a className="skip-link" href="#main">Перейти к содержимому</a>
      <header className="site-header">
        <div className="header-inner">
          <Link href="/" className="brand" aria-label="DamTap — на главную"><Logo priority /></Link>
          <nav className="desktop-menu" aria-label="Основная навигация">
            <Link href="/offers" aria-current={isCatalogue && !favoritesOnly ? "page" : undefined}>Предложения</Link><Link href="/#how-it-works">Как это работает</Link>
            <Link href="/#business">Для заведений</Link><Link href="/#about">О DamTap</Link>
          </nav>
          <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <Popover.Trigger className="tablet-menu-trigger icon-button" aria-label="Меню навигации">{menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}</Popover.Trigger>
            <Popover.Portal><Popover.Content className="tablet-menu-panel" sideOffset={12} align="end" collisionPadding={16}>
              <nav aria-label="Навигация на планшете"><Link href="/offers" aria-current={isCatalogue && !favoritesOnly ? "page" : undefined} onClick={() => setMenuOpen(false)}>Предложения</Link><Link href="/#how-it-works" onClick={() => setMenuOpen(false)}>Как это работает</Link><Link href="/#business" onClick={() => setMenuOpen(false)}>Для заведений</Link><Link href="/#about" onClick={() => setMenuOpen(false)}>О DamTap</Link></nav>
            </Popover.Content></Popover.Portal>
          </Popover.Root>
          <span className="header-city"><MapPin size={18} aria-hidden="true" />Астана</span>
          <div className="header-actions">
            <Link className="icon-button search-link" href={favoritesOnly && favoriteCount === 0 ? "/offers#catalogue-search" : pathname === "/offers" ? "#catalogue-search" : isCatalogue ? "/offers#catalogue-search" : "#food-search"} onClick={event => {
              if (favoritesOnly && favoriteCount === 0) return;
              if (pathname !== "/offers" && pathname !== "/") return;
              const input = document.querySelector<HTMLInputElement>(pathname === "/" ? "#food-search" : "#catalogue-search input");
              if (input) { event.preventDefault(); input.focus(); input.scrollIntoView({ block: "center" }); }
            }} aria-label="Поиск продуктов"><Search aria-hidden="true" /></Link>
            <button className="icon-button favorites-control" onClick={onFavorites} aria-label={`Избранное: ${favoriteCount}`} aria-pressed={favoritesOnly}><Heart aria-hidden="true" fill={favoritesOnly ? "currentColor" : "none"} />{favoriteCount > 0 && <span className="favorite-count">{favoriteCount}</span>}</button>
          </div>
        </div>
      </header>
      <nav className="mobile-nav" aria-label="Мобильная навигация">
        <Link href="/" aria-label="Главная" aria-current={pathname === "/" ? "page" : undefined}>{mobileActive === "home" && <motion.span className="mobile-nav-indicator" layoutId="mobile-nav-indicator" transition={navigationSpring} />}<Logo symbolOnly /><span>Главная</span></Link>
        <Link href="/offers" aria-current={isCatalogue && !favoritesOnly ? "page" : undefined}>{mobileActive === "offers" && <motion.span className="mobile-nav-indicator" layoutId="mobile-nav-indicator" transition={navigationSpring} />}<Utensils size={23} aria-hidden="true" /><span>Каталог</span></Link>
        <button onClick={onFavorites} aria-label={`Избранное: ${favoriteCount}`} aria-pressed={favoritesOnly} aria-current={isCatalogue && favoritesOnly ? "location" : undefined}>{mobileActive === "favorites" && <motion.span className="mobile-nav-indicator" layoutId="mobile-nav-indicator" transition={navigationSpring} />}<Heart size={23} aria-hidden="true" fill={favoritesOnly ? "currentColor" : "none"} /><span>Избранное</span>{favoriteCount > 0 && <span className="mobile-favorite-count" aria-hidden="true">{favoriteCount}</span>}</button>
        <Link href="/#about"><Info size={23} aria-hidden="true" /><span>О DamTap</span></Link>
      </nav>
    </>
  );
}
