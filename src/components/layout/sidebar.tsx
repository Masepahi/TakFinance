"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  visibleNavGroups,
  type NavItem,
  type NavViewer,
} from "@/lib/navigation";
import { BrandMark } from "./brand";

/** آیا مسیر جاری با آدرس آیتم منو مطابقت دارد؟ */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const active = isActivePath(pathname, item.href);

  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
          active
            ? "bg-primary-soft font-semibold text-primary"
            : "text-muted hover:bg-neutral-100 hover:text-foreground"
        }`}
      >
        <Icon aria-hidden className="h-4 w-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </Link>
    </li>
  );
}

/**
 * منوی کناری دسکتاپ (از `lg` به بالا).
 *
 * `footer` یک کامپوننت سمت سرور است که از layout داده می‌شود؛
 * کامپوننت‌های کلاینت نمی‌توانند مستقیماً کامپوننت سمت سرور وارد کنند.
 */
export function Sidebar({
  footer,
  role,
}: {
  footer?: ReactNode;
  role: NavViewer;
}) {
  const pathname = usePathname();
  const groups = visibleNavGroups(role);

  return (
    <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e border-border bg-surface lg:flex">
      <div className="flex h-16 shrink-0 items-center border-b border-border px-4">
        <BrandMark />
      </div>

      <nav aria-label="منوی اصلی" className="flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.title}>
              <h2 className="mb-1.5 px-3 text-xs font-semibold text-muted">
                {group.title}
              </h2>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <SidebarLink key={item.href} item={item} pathname={pathname} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <div className="shrink-0 border-t border-border px-4 py-3">{footer}</div>
    </aside>
  );
}
