import { Workspace } from "@/features/admin/Workspace";

export default function AdminLoading() {
  return (
    <Workspace section="overview">
      <div
        role="status"
        className="grid gap-4"
      >
        <p className="text-label text-muted-readable">Загружаем кабинет…</p>
        <div
          aria-hidden
          className="h-24 rounded-card border border-border bg-surface"
        />
        <div
          aria-hidden
          className="h-40 rounded-card border border-border bg-surface"
        />
      </div>
    </Workspace>
  );
}
