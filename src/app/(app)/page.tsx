import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { io } from "next/cache";
import { ArrowLeft, CircleCheck, Database, Info, Loader2, TriangleAlert } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SalesTrendChart } from "@/components/charts/charts";
import { getCurrentUser } from "@/lib/auth/session";
import { loadDashboardReports } from "@/lib/data/reports";
import { tehranTodayKey } from "@/lib/date/range";
import { isSupabaseConfigured } from "@/lib/env";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { moduleNavItems } from "@/lib/navigation";

export const metadata = { title: "داشبورد" };

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری داشبورد…</div>}>
      <DashboardGate />
    </Suspense>
  );
}

async function DashboardGate() {
  if (isSupabaseConfigured) {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (user.role !== "admin") redirect("/orders");
  }
  return <DashboardContent />;
}

async function DashboardContent() {
  await io();
  const today = tehranTodayKey();
  // سه گزارش (امروز/ماه/۱۴ روز) از یک بار خواندن مشترک — به جای ۳ بار کوئری کامل
  const { today: todayReport, month: monthReport, trend: trendReport } = await loadDashboardReports();
  const topProducts = monthReport.products.slice(0, 5);
  const purchasesToday = monthReport.purchasesByDay[today] ?? 0;
  const lowStockItems = monthReport.lowStockItems;

  return (
    <>
      <PageHeader title="داشبورد" description="نمای کلی فروش، خرید، سود و کمبودهای انبار کافه" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi label="فروش امروز (خالص)" value={formatToman(todayReport.netSales)} sub={`${formatNumber(todayReport.ordersCount)} سفارش`} />
        <Kpi label="خرید امروز" value={formatToman(purchasesToday)} sub="جریان نقدی خرید مواد" />
        <Kpi label="سود ناخالص امروز" value={formatToman(todayReport.grossProfit)} tone={todayReport.grossProfit < 0 ? "danger" : "success"} />
        <Kpi label="فروش ماه جاری" value={formatToman(monthReport.netSales)} sub={`${formatNumber(monthReport.ordersCount)} سفارش`} />
        <Kpi label="سود خالص ماه جاری" value={formatToman(monthReport.netProfit)} tone={monthReport.netProfit < 0 ? "danger" : "success"} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="روند ۱۴ روز اخیر" description="فروش خالص و سود ناخالص روزانه" />
          <CardBody><SalesTrendChart data={trendReport.daily} /></CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="کمبودهای انبار" description="مواد زیر حد هشدار (کم‌موجودی‌ترین اول)" actions={<TriangleAlert className="h-4 w-4 text-muted" />} />
            <CardBody className="space-y-1.5">
              {lowStockItems.length === 0 ? (
                <p className="flex items-center gap-1.5 text-xs text-success"><CircleCheck className="h-4 w-4" /> موجودی همهٔ مواد بالای حد هشدار است.</p>
              ) : (
                <>
                  <ul className="space-y-1.5 text-xs">
                    {lowStockItems.slice(0, 8).map((it) => (
                      <li key={it.name} className="flex items-center justify-between gap-2 rounded border border-border bg-background px-2 py-1.5">
                        <span className="truncate">{it.name}</span>
                        <span className="shrink-0 font-semibold text-warning">
                          {formatNumber(it.quantity, { fractionDigits: 3 })} از {formatNumber(it.threshold)} {UNIT_LABELS[it.unit] ?? it.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {lowStockItems.length > 8 ? (
                    <p className="text-[11px] text-muted">و {formatNumber(lowStockItems.length - 8)} مورد دیگر…</p>
                  ) : null}
                  <Link href="/inventory" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                    مشاهده و اصلاح در انبار <ArrowLeft className="h-3 w-3" />
                  </Link>
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="هشدارها" />
            <CardBody className="space-y-2.5 text-xs">
              <AlertRow ok={monthReport.lowStockCount === 0} text={monthReport.lowStockCount === 0 ? "موجودی انبار زیر حد هشدار نیست." : `${formatNumber(monthReport.lowStockCount)} ماده اولیه زیر حد هشدار است.`} href="/inventory" />
              <AlertRow ok={monthReport.lowMargin.length === 0} text={monthReport.lowMargin.length === 0 ? "محصول کم‌حاشیه‌ای (زیر ۳۰٪) وجود ندارد." : `${formatNumber(monthReport.lowMargin.length)} محصول کم‌حاشیه: ${monthReport.lowMargin.slice(0, 3).map((p) => p.name).join("، ")}`} href="/products" />
              <AlertRow ok={todayReport.ordersCount > 0} text={todayReport.ordersCount > 0 ? "امروز سفارش پرداخت‌شده ثبت شده است." : "امروز هنوز سفارش پرداخت‌شده‌ای ثبت نشده است."} href="/orders" />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="پرفروش‌ترین محصولات ماه" />
            <CardBody>
              {topProducts.length === 0 ? <p className="text-xs text-muted">در ماه جاری فروشی ثبت نشده است.</p> : (
                <ul className="space-y-1.5 text-xs">
                  {topProducts.map((p) => (
                    <li key={p.productId ?? p.name} className="flex justify-between gap-2 rounded border border-border bg-background px-2 py-1.5"><span>{p.name} × {formatNumber(p.quantity)}</span><span>{formatNumber(p.revenue)} تومان</span></li>
                  ))}
                </ul>
              )}
              <Link href="/analytics" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">گزارش کامل <ArrowLeft className="h-3 w-3" /></Link>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="دسترسی سریع به ماژول‌ها" />
          <CardBody>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {moduleNavItems.filter((item) => item.href !== "/").map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link href={item.href} className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground hover:border-border-strong">
                      <Icon className="h-4 w-4 shrink-0 text-primary" /><span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="وضعیت سیستم" />
          <CardBody className="space-y-2.5 text-xs text-muted">
            <p className="flex items-start gap-2"><Database className="mt-0.5 h-4 w-4 shrink-0" /> موجودی انبار: {formatToman(monthReport.inventoryValue)}</p>
            <p className="flex items-start gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0" /> نقطه سر به سر ماه: {monthReport.breakEven.breakEvenRevenue === null ? "غیرقابل محاسبه" : formatToman(monthReport.breakEven.breakEvenRevenue)}</p>
            <p className="flex items-start gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0" /> خرید موجودی ماه: {formatToman(monthReport.purchasesCash)} (جریان نقدی، نه هزینه دوره)</p>
            <Link href="/health" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">سلامت سیستم <ArrowLeft className="h-3 w-3" /></Link>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "success" | "danger" }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-2 text-lg font-bold ${tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-foreground"}`}>{value}</p>
      {sub ? <p className="mt-1 text-[11px] text-muted">{sub}</p> : null}
    </Card>
  );
}

function AlertRow({ ok, text, href }: { ok: boolean; text: string; href: string }) {
  return (
    <Link href={href} className="flex items-start gap-2 rounded-lg border border-border bg-background px-2.5 py-2 hover:border-border-strong">
      {ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />}
      <span>{text}</span>
    </Link>
  );
}
