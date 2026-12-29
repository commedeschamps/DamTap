import Favorites from "@/features/account/Favorites";
export default function Page() {
  return (
    <div className="grid gap-6">
      <h1 className="text-page font-extrabold tracking-tight">Избранное</h1>
      <Favorites />
    </div>
  );
}
