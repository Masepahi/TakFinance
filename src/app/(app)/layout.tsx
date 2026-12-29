import type { ReactNode } from "react";
import { Suspense } from "react";
import { MobileHeader } from "@/components/layout/mobile-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { RecentOrdersSection } from "@/components/layout/recent-orders";
import { Sidebar } from "@/components/layout/sidebar";
import { TodayBadge } from "@/components/layout/today-badge";
import { UserBox, UserBoxSkeleton } from "@/components/layout/user-box";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import type { NavViewer } from "@/lib/navigation";

/** نقش بیننده منو را از نشست می‌خواند (در حالت بدون پیکربندی: همه‌چیز نمایش داده می‌شود). */
async function resolveNavViewer(): Promise<NavViewer> {
  if (!isSupabaseConfigured) return null;
  const user = await getCurrentUser();
  return user ? user.role : "guest";
}

async function SidebarForViewer({ footer, section }: { footer: ReactNode; section: ReactNode }) {
  const role = await resolveNavViewer();
  return <Sidebar footer={footer} section={section} role={role} />;
}

async function MobileNavForViewer({ footer, section }: { footer: ReactNode; section: ReactNode }) {
  const role = await resolveNavViewer();
  return <MobileNav footer={footer} section={section} role={role} />;
}

/**
 * پوسته اصلی برنامه: منوی کناری دسکتاپ، هدر و نوار پایین موبایل.
 * همه ماژول‌ها داخل این گروه مسیر قرار می‌گیرند تا چیدمان یکسان داشته باشند.
 *
 * منو و جعبه کاربر به نشست وابسته‌اند، پس داخل <Suspense> قرار می‌گیرند تا
 * پوسته استاتیک صفحه فوری نمایش داده شود (الگوی Cache Components در Next.js 16).
 * توجه: پنهان‌شدن آیتم‌های منو فقط برای راحتی کاربر است؛ کنترل واقعی دسترسی در
 * صفحه‌ها، Server Actions و سیاست‌های RLS پایگاه داده انجام می‌شود.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const userFooter = (
    <Suspense fallback={<UserBoxSkeleton />}>
      <UserBox />
    </Suspense>
  );

  const footer = (
    <div className="space-y-2.5">
      {userFooter}
      <div className="px-1">
        <TodayBadge />
      </div>
    </div>
  );

  // بخش «سفارش‌های اخیر»: سمت سرور، زیر منوی دسکتاپ و داخل کشوی موبایل
  const recentOrdersSection = (
    <Suspense fallback={null}>
      <RecentOrdersSection />
    </Suspense>
  );

  return (
    <>
      <Suspense fallback={<SidebarSkeleton />}>
        <SidebarForViewer footer={footer} section={recentOrdersSection} />
      </Suspense>

      <div className="flex min-h-screen flex-col lg-sidebar-offset">
        <MobileHeader badge={<TodayBadge />} />
        <main className="flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:pb-8">
          {children}
        </main>
      </div>

      <Suspense fallback={null}>
        <MobileNavForViewer footer={userFooter} section={recentOrdersSection} />
      </Suspense>
    </>
  );
}

function SidebarSkeleton() {
  return (
    <aside
      aria-hidden
      className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e border-border bg-surface lg:flex"
    >
      <div className="h-16 shrink-0 border-b border-border" />
      <div className="flex-1 animate-pulse bg-background/40" />
    </aside>
  );
}
