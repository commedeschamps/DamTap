import { Suspense } from "react";
import OffersLoading from "@/components/OffersLoading";
import HomeExperience from "@/components/HomeExperience";
import ApiUnavailable from "@/components/ApiUnavailable";
import { getCatalogue } from "@/features/offers/api/server";
export const dynamic = "force-dynamic";
async function HomeData() {
  const page = await getCatalogue("page=0&size=6").catch(() => null);
  if (!page) return <ApiUnavailable />;
  return <HomeExperience initialPage={page} initialNow={page.initialNow} />;
}

export default function Home() { return <Suspense fallback={<OffersLoading />}><HomeData /></Suspense>; }
