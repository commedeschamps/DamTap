import Favorites from "@/features/account/Favorites";
import { AccountHeading } from "@/features/account/ui";

export default function Page() {
  return (
    <div className="grid gap-6 sm:gap-8">
      <AccountHeading title="Избранное" />
      <Favorites />
    </div>
  );
}
