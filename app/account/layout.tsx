import type { Metadata } from "next";
import { Suspense } from "react";
import AccountLayout from "@/features/account/AccountLayout";
import { AccountSkeleton } from "@/features/account/ui";

export const metadata: Metadata = {
  title: "Мой аккаунт — DamTap",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <AccountLayout>
      <Suspense fallback={<AccountSkeleton />}>{children}</Suspense>
    </AccountLayout>
  );
}
