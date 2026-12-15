"use client";
import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Header from "./Header";
import Footer from "./Footer";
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
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Suspense>
        <Navigation />
      </Suspense>
      {children}
      <Footer />
    </>
  );
}
