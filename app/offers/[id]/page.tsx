import { loadingPage } from "@/components/ui/Status";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getOffer } from "@/features/offers/api/server";
import { ApiError } from "@/shared/api/client";
import ApiUnavailable from "@/components/ApiUnavailable";
import OfferPage from "@/components/OfferPage";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props) {
  try {
    const offer = await getOffer((await params).id);
    return { title: `${offer.title} — DamTap` };
  } catch {
    return { title: "Предложение — DamTap" };
  }
}

export default async function DetailPage({ params }: Props) {
  const { id } = await params;
  const result = await getOffer(id).then(
    (offer) => ({ offer, error: null }),
    (error: unknown) => ({ offer: null, error }),
  );
  if (result.error instanceof ApiError && result.error.status === 404)
    notFound();
  if (!result.offer) return <ApiUnavailable />;
  return (
    <Suspense
      fallback={
        <main
          id="main"
          className={loadingPage}
          aria-busy="true"
        >
          Загружаем предложение…
        </main>
      }
    >
      <OfferPage
        offer={result.offer}
        initialNow={result.offer.initialNow}
      />
    </Suspense>
  );
}
