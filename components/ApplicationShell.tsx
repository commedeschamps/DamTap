"use client";
import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Header from "./Header";
import useFavorites from "./useFavorites";

function Navigation() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [favorites] = useFavorites([]);
  const favoritesOnly =
    pathname === "/offers" && searchParams.get("favorites") === "true";
  function openFavorites() {
    const params = new URLSearchParams(
      pathname === "/offers" ? searchParams.toString() : "",
    );
    if (favoritesOnly) params.delete("favorites");
    else params.set("favorites", "true");
    params.delete("page");
    router.push(`/offers${params.size ? `?${params}` : ""}`);
  }
  return (
    <Header
      onFavorites={openFavorites}
      favoritesOnly={favoritesOnly}
      favoriteCount={favorites.length}
    />
  );
}

export default function ApplicationShell({
  children,
  footer,
}: {
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  if (
    pathname === "/admin" ||
    pathname === "/partner" ||
    pathname.startsWith("/auth/")
  ) {
    return children;
  }
  return (
    <>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-100 focus:rounded-button focus:bg-white focus:p-3"
        href="#main"
      >
        Перейти к содержимому
      </a>
      <Suspense
        fallback={
          <div
            className="box-content h-(--header-height) border-b border-border bg-white"
            aria-hidden="true"
          />
        }
      >
        <Navigation />
      </Suspense>
      {children}
      {footer}
    </>
  );
}
