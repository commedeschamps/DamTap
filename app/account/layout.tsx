import type { Metadata } from "next";
import { Suspense } from "react";
import AccountLayout from "@/features/account/AccountLayout";
import { AccountSkeleton } from "@/features/account/ui";
import { partnerAccess } from "@/features/account/server";

export const metadata: Metadata = {
  title: "Мой аккаунт — DamTap",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AccountLayout partner={await partnerAccess()}>
      <Suspense fallback={<AccountSkeleton />}>{children}</Suspense>
    </AccountLayout>
  );
}
