"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { usePathname } from "next/navigation";

import { iconButton } from "@/components/ui/actions";
import { useCustomerData } from "./CustomerData";

export default function InboxLink() {
  const { unread } = useCustomerData();
  const pathname = usePathname();
  return (
    <Link
      href="/account/notifications"
      prefetch={false}
      className={iconButton + " notification-link relative"}
      aria-current={pathname === "/account/notifications" ? "page" : undefined}
      aria-label={
        unread ? `Уведомления. Непрочитанных: ${unread}` : "Уведомления"
      }
    >
      <Bell
        size={21}
        aria-hidden="true"
      />
      {!!unread && (
        <span
          className="absolute top-0 right-0 min-w-4.5 rounded-pill bg-primary px-1 text-center text-caption text-white tabular-nums"
          aria-hidden="true"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
