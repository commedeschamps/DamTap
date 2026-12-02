"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";

export default function RefreshDemoButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <button className="button button-primary" disabled={pending} onClick={() => startTransition(() => router.refresh())}><RefreshCw size={18} aria-hidden="true" />{pending ? "Обновляем каталог…" : "Обновить демо-каталог"}</button>;
}
