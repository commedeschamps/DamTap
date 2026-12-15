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
  return (
    <>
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
