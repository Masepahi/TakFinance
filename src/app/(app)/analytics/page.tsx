import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { BusyHoursChart, PaymentPieChart, SalesTrendChart, SimpleBarChart } from "@/components/charts/charts";
import { requireAdminPage } from "@/lib/auth/guards";
import { defaultRangeKeys } from "@/lib/data/reports";
import { loadSalesReport } from "@/lib/data/reports";
import { isValidDayKey } from "@/lib/date/range";
import { formatJalali } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { io } from "next/cache";

export const metadata = { title: "گزارش‌ها و تحلیل فروش" };

const inputCls = "rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

export default function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  return (
    <>
      <PageHeader title="گزارش‌ها و تحلیل فروش" description="فروش، سود، محصولات، روش‌های پرداخت، ساعت‌های شلوغ، ضایعات و مصرف نظری/واقعی" badge={<Badge tone="brand">مرحله M6</Badge>} />
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال محاسبه گزارش…</div>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  await io();
  const params = await searchParams;
  const def = defaultRangeKeys();
  const fromKey = typeof params.from === "string" && isValidDayKey(params.from) ? params.from : def.fromKey;
  const toKey = typeof params.to === "string" && isValidDayKey(params.to) ? params.to : def.toKey;
  const safeTo = toKey < fromKey ? fromKey : toKey;
  const r = await loadSalesReport(fromKey, safeTo);
  const top = r.products.slice(0, 8);
  const least = [...r.products].sort((a, b) => a.revenue - b.revenue).slice(0, 5);

  return (
    <div className="space-y-4">
      <Card>
        <CardBody>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <label className="text-xs"><span className="mb-1 block font-medium">از تاریخ (شمسی: {formatJalali(`${fromKey}T12:00:00Z`, { style: "short" })})</span><input type="date" name="from" defaultValue={fromKey} className={inputCls} /></label>
            <label className="text-xs"><span className="mb-1 block font-medium">تا تاریخ (شمسی: {formatJalali(`${safeTo}T12:00:00Z`, { style: "short" })})</span><input type="date" name="to" defaultValue={safeTo} className={inputCls} /></label>
            <button className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover">اعمال بازه</button>
            <span className="text-[11px] text-muted">تاریخ‌ها میلادی وارد می‌شوند و در رابط به شمسی نمایش داده می‌شوند.</span>
          </form>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="فروش ناخالص" value={formatToman(r.grossSales)} />
        <Kpi label="تخفیف‌ها" value={formatToman(r.discounts)} />
        <Kpi label="فروش خالص" value={formatToman(r.netSales)} />
        <Kpi label="تعداد سفارش پرداخت‌شده" value={formatNumber(r.ordersCount)} />
        <Kpi label="بهای مواد مصرفی (COGS)" value={formatToman(r.cogs)} />
        <Kpi label="هزینه ضایعات" value={formatToman(r.wasteCost)} tone={r.wastePercent > 5 ? "warning" : undefined} />
        <Kpi label="سود ناخالص" value={formatToman(r.grossProfit)} tone={r.grossProfit < 0 ? "danger" : "success"} />
        <Kpi label="هزینه‌های عملیاتی" value={formatToman(r.operatingExpenses)} />
        <Kpi label="سود خالص" value={formatToman(r.netProfit)} tone={r.netProfit < 0 ? "danger" : "success"} />
        <Kpi label="خرید موجودی (خروج نقدی)" value={formatToman(r.purchasesCash)} />
        <Kpi label="ارزش فعلی انبار" value={formatToman(r.inventoryValue)} />
        <Kpi label="پرت از مصرف + ضایعات" value={`${formatNumber(r.wastePercent, { fractionDigits: 1 })}٪`} />
      </div>

      {r.lowStockCount > 0 || r.lowMargin.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {r.lowStockCount > 0 ? <div className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs text-warning">{formatNumber(r.lowStockCount)} ماده اولیه زیر حد هشدار موجودی است.</div> : null}
          {r.lowMargin.length > 0 ? <div className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs text-warning">محصولات کم‌حاشیه (زیر ۳۰٪): {r.lowMargin.map((p) => `${p.name} (${p.margin === null ? "—" : formatNumber(Number(p.margin), { fractionDigits: 1 }) + "٪"})`).join("، ")}</div> : null}
        </div>
      ) : null}

      <Card>
        <CardHeader title="روند فروش و سود روزانه" description="فروش خالص و سود ناخالص (فروش منهای بهای مواد و ضایعات) به تفکیک روز" />
        <CardBody><SalesTrendChart data={r.daily} /></CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="پرفروش‌ترین محصولات بر اساس درآمد" /><CardBody>{top.length === 0 ? <Empty /> : <SimpleBarChart data={top.map((p) => ({ label: p.name, value: Math.round(p.revenue) }))} />}</CardBody></Card>
        <Card><CardHeader title="نمودار روش‌های پرداخت" /><CardBody><PaymentPieChart data={r.byPayment} /></CardBody></Card>
        <Card><CardHeader title="ساعت‌های شلوغ (تعداد سفارش)" /><CardBody><BusyHoursChart data={r.byHour} /></CardBody></Card>
        <Card><CardHeader title="عملکرد دسته‌بندی‌ها" /><CardBody>{r.byCategory.length === 0 ? <Empty /> : <SimpleBarChart data={r.byCategory.map((c) => ({ label: c.name, value: Math.round(c.revenue) }))} />}</CardBody></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="عملکرد محصولات" description="فروش، بهای تمام‌شده، سود و حاشیه سود" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2 text-start font-medium">محصول</th><th className="px-3 py-2 text-start font-medium">تعداد</th><th className="px-3 py-2 text-start font-medium">درآمد</th><th className="px-3 py-2 text-start font-medium">سود</th><th className="px-3 py-2 text-start font-medium">حاشیه</th></tr></thead>
              <tbody>
                {r.products.length === 0 ? <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">فروشی در این بازه ثبت نشده است.</td></tr> : null}
                {r.products.map((p) => (
                  <tr key={p.productId ?? p.name} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">{p.name}<span className="block text-[11px] text-muted">{p.category}</span></td>
                    <td className="px-3 py-2">{formatNumber(p.quantity)}</td>
                    <td className="whitespace-nowrap px-3 py-2">{formatToman(p.revenue)}</td>
                    <td className="whitespace-nowrap px-3 py-2">{formatToman(p.revenue - p.cost)}</td>
                    <td className="px-3 py-2 text-xs">{p.marginPercent === null ? "—" : `${formatNumber(p.marginPercent, { fractionDigits: 1 })}٪`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="کم‌فروش‌ترین محصولات" description="کمترین درآمد در بازه" />
            <CardBody>
              {least.length === 0 ? <Empty /> : (
                <ul className="space-y-1 text-xs">{least.map((p) => <li key={p.productId ?? p.name} className="flex justify-between rounded border border-border bg-background px-2 py-1.5"><span>{p.name}</span><span>{formatToman(p.revenue)}</span></li>)}</ul>
              )}
              {r.products.length === 0 ? <p className="mt-2 text-[11px] text-muted">در این بازه هیچ محصولی فروش نداشته است.</p> : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="هزینه‌ها و ضایعات به تفکیک دسته" />
            <CardBody className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-semibold text-muted">هزینه‌ها</p>
                {r.expensesByCategory.length === 0 ? <Empty /> : <ul className="space-y-1 text-xs">{r.expensesByCategory.map((e) => <li key={e.name} className="flex justify-between gap-2 rounded border border-border bg-background px-2 py-1.5"><span>{e.name} ({e.kind === "fixed" ? "ثابت" : "متغیر"})</span><span>{formatToman(e.amount)}</span></li>)}</ul>}
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold text-muted">ضایعات</p>
                {r.wasteByCategory.length === 0 ? <Empty /> : <ul className="space-y-1 text-xs">{r.wasteByCategory.map((w) => <li key={w.name} className="flex justify-between gap-2 rounded border border-border bg-background px-2 py-1.5"><span>{w.name}</span><span>{formatToman(w.amount)}</span></li>)}</ul>}
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title="مصرف نظری در برابر مصرف واقعی" description="نظری: از روی دستور پخت فعلی و اقلام فروش‌رفته · واقعی: حرکت‌های مصرف و ضایعات ثبت‌شده در انبار" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2 text-start font-medium">ماده</th><th className="px-3 py-2 text-start font-medium">مصرف نظری</th><th className="px-3 py-2 text-start font-medium">مصرف واقعی (مصرف + ضایعات)</th><th className="px-3 py-2 text-start font-medium">اختلاف</th></tr></thead>
            <tbody>
              {r.consumption.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-center text-muted">در این بازه مصرفی ثبت نشده است.</td></tr> : null}
              {r.consumption.map((c) => {
                const diff = c.actual - c.theoretical;
                return (
                  <tr key={c.name} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">{c.name}</td>
                    <td className="px-3 py-2">{formatNumber(c.theoretical, { fractionDigits: 3 })}</td>
                    <td className="px-3 py-2">{formatNumber(c.actual, { fractionDigits: 3 })}</td>
                    <td className={`px-3 py-2 ${diff > 0 ? "text-warning" : "text-success"}`}>{diff > 0 ? "+" : ""}{formatNumber(diff, { fractionDigits: 3 })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "success" | "danger" | "warning" }) {
  const color = tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : "text-foreground";
  return <Card><CardBody><p className="text-[11px] text-muted">{label}</p><p className={`mt-1 text-base font-bold ${color}`}>{value}</p></CardBody></Card>;
}
function Empty() { return <p className="py-4 text-center text-xs text-muted">داده‌ای برای نمایش نیست.</p>; }
