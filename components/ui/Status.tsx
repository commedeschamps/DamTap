import type { ReactNode } from "react";

export const loadingPage =
  "page-container route-loading grid min-h-[60vh] place-items-center";
export const statusPage = "page-container min-h-[65dvh] py-(--section-space)";
export const statusDescription = "mt-4 max-w-[60ch] text-muted-readable";

export function StatusTitle({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <h1
      id={id}
      className="text-page leading-(--leading-heading) tracking-tight"
    >
      {children}
    </h1>
  );
}

const base = [
  "catalogue-empty flex flex-col items-center justify-center",
  "rounded-card text-center",
  "[&>p]:max-w-[42ch] [&>p]:text-muted-readable [&>svg]:text-primary",
  "[&>h3]:max-w-[32ch] [&_.button]:whitespace-normal",
].join(" ");

export function emptyState(archive = false) {
  const size = archive
    ? "catalogue-empty-with-archive gap-3 p-6 [&>h3]:text-title"
    : "min-h-90 gap-4 px-6 py-10 small-phone:px-3 [&>h3]:text-dialog";
  return `${base} ${size}`;
}
