import { loadingPage } from "@/components/ui/Status";

export default function Loading() {
  return (
    <main
      id="main"
      className={loadingPage}
      aria-busy="true"
    >
      Загружаем заведение…
    </main>
  );
}
