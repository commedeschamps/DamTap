import {
  StatusTitle,
  statusDescription,
  statusPage,
} from "@/components/ui/Status";

const line = "loading-line mx-5 mt-5 h-4 rounded-small bg-border";
const shortLine = `${line} loading-line-short w-[45%]`;

export function OfferSkeleton() {
  return (
    <div
      className="loading-offer overflow-hidden rounded-card bg-white pb-6"
      aria-hidden="true"
    >
      <div
        className={[
          "loading-photo aspect-[5/2]",
          "bg-green-soft",
          "motion-safe:animate-[loading-breathe_1.6s_ease-in-out_infinite_alternate]",
          "single-column:aspect-[2/1]",
        ].join(" ")}
      />
      <div className="loading-copy min-h-40">
        <div className={line} />
        <div className={shortLine} />
        <div className={line} />
        <div className={line} />
        <div className={shortLine} />
      </div>
    </div>
  );
}

export default function LoadingOffers() {
  return (
    <main
      id="main"
      className={`${statusPage} catalogue-loading`}
      aria-busy="true"
      aria-labelledby="loading-title"
    >
      <StatusTitle id="loading-title">Загружаем предложения</StatusTitle>
      <p
        className={statusDescription}
        role="status"
      >
        Собираем блюда и условия самовывоза…
      </p>
      <div
        className="loading-offer-grid mt-8 grid grid-cols-3 gap-(--content-gap) phone:grid-cols-1"
        aria-hidden="true"
      >
        {[0, 1, 2].map((item) => (
          <OfferSkeleton key={item} />
        ))}
      </div>
    </main>
  );
}
