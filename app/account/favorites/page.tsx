import Favorites from "@/features/account/Favorites";
import { AccountHeading } from "@/features/account/ui";

export default function Page() {
  return (
    <div className="grid gap-6 sm:gap-8">
      <AccountHeading title="Избранное">
        <p className="text-label text-muted-readable">
          Сохраняется в этом браузере.
        </p>
      </AccountHeading>
      <Favorites />
    </div>
  );
}
