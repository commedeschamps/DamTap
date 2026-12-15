import { Suspense } from "react";
import OffersLoading from "@/components/OffersLoading";
import HomeExperience from "@/components/HomeExperience";
import ApiUnavailable from "@/components/ApiUnavailable";
import { loadHomeCatalogue } from "@/features/offers/api/home";
import { getHomePage } from "@/features/offers/api/server";

export const dynamic = "force-dynamic";
async function HomeData() {
  const page = await loadHomeCatalogue(getHomePage).catch(() => null);
  if (!page) return <ApiUnavailable />;
  return (
    <HomeExperience
      initialPage={page}
      initialNow={page.initialNow}
    />
  );
}

export default function Home() {
  return (
    <Suspense fallback={<OffersLoading />}>
      <HomeData />
    </Suspense>
  );
}
