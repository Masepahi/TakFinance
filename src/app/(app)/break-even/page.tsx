import { Suspense } from "react";
import { Loader2, Scale } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { defaultRangeKeys, loadSalesReport } from "@/lib/data/reports";
import { isValidDayKey, tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { io } from "next/cache";

export const metadata = { title: "تحلیل سر به سر" };
const inputCls = "rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

export default function BreakEvenPage({ searchParams }: PageProps<"/break-even">) {
  return (
    <>
      <PageHeader title="تحلیل سر به سر" description="نقطه سودآوری با روش حاشیه مشارکت و لحاظ آمیخته فروش" badge={<Badge tone="brand">مرحله M6</Badge>} />
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال محاسبه…</div>}>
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
  const toKeyRaw = typeof params.to === "string" && isValidDayKey(params.to) ? params.to : def.toKey;
  const toKey = toKeyRaw < fromKey ? fromKey : toKeyRaw;
  // پیش‌فرض بازه: ماه جاری تا امروز
  const monthFrom = typeof params.from === "string" && isValidDayKey(params.from) ? params.from : `${tehranTodayKey().slice(0, 8)}01`;
  const r = await loadSalesReport(monthFrom, toKey);
  const be = r.breakEven;
  const avgDailyFixed = r.daily.length > 0 ? r.fixedExpenses / r.daily.length : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardBody>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <label className="text-xs"><span className="mb-1 block font-medium">از تاریخ</span><input type="date" name="from" defaultValue={monthFrom} className={inputCls} /></label>
            <label className="text-xs"><span className="mb-1 block font-medium">تا تاریخ</span><input type="date" name="to" defaultValue={toKey} className={inputCls} /></label>
            <button className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover">محاسبه</button>
          </form>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="فروش خالص بازه" value={formatToman(be.revenue)} />
        <Kpi label="بهای مواد (هزینه متغیر)" value={formatToman(be.cogs)} />
        <Kpi label="حاشیه مشارکت" value={formatToman(be.contribution)} />
        <Kpi label="هزینه‌های ثابت بازه" value={formatToman(r.fixedExpenses)} />
        <Kpi label="نسبت حاشیه مشارکت وزنی" value={be.weightedCmRatio === null ? "—" : `${formatNumber(be.weightedCmRatio * 100, { fractionDigits: 2 })}٪`} />
        <Kpi label="میانگین موزون حاشیه هر قلم" value={be.weightedUnitContribution === null ? "—" : formatToman(be.weightedUnitContribution)} />
        <Kpi label="درآمد سر به سر" value={be.breakEvenRevenue === null ? "غیرقابل محاسبه" : formatToman(be.breakEvenRevenue)} tone={be.breakEvenRevenue !== null && be.revenue >= be.breakEvenRevenue ? "success" : "warning"} />
        <Kpi label="تعداد اقلام سر به سر" value={be.breakEvenItems === null ? "غیرقابل محاسبه" : formatNumber(Math.ceil(be.breakEvenItems))} />
      </div>

      <Card>
        <CardHeader title="توضیح روش محاسبه" actions={<Scale className="h-4 w-4 text-muted" />} />
        <CardBody className="space-y-2 text-sm text-muted">
          <p>هر محصول با سهم واقعی خودش از فروش (آمیخته فروش) وزن داده می‌شود؛ نه میانگین ساده حاشیه‌ها:</p>
          <ul className="list-inside list-disc space-y-1 text-xs leading-6">
            <li>نسبت حاشیه مشارکت وزنی = Σ (سهم درآمد هر محصول × نسبت حاشیه مشارکت همان محصول)</li>
            <li>میانگین موزون حاشیه هر قلم = Σ (سهم تعداد فروش هر محصول × حاشیه مشارکت هر قلم)</li>
            <li>درآمد سر به سر = هزینه‌های ثابت ÷ نسبت حاشیه مشارکت وزنی</li>
            <li>تعداد اقلام سر به سر = هزینه‌های ثابت ÷ میانگین موزون حاشیه هر قلم</li>
          </ul>
          <p className="text-xs">
            {be.achievable
              ? be.marginOfSafetyPercent !== null && be.marginOfSafetyPercent >= 0
                ? `فروش فعلی ${formatNumber(be.marginOfSafetyPercent, { fractionDigits: 1 })}٪ بالاتر از نقطه سر به سر است.`
                : `فروش فعلی هنوز به نقطه سر به سر نرسیده است (کسری ${be.breakEvenRevenue !== null ? formatToman(be.breakEvenRevenue - be.revenue) : "—"}).`
              : "با آمیخته فروش فعلی، حاشیه مشارکت مثبت نیست و نقطه سر به سر قابل محاسبه نیست."}
          </p>
          <p className="text-[11px] text-muted">میانگین هزینه ثابت روزانه در این بازه: {formatToman(avgDailyFixed)} · خریدهای موجودی جزو هزینه‌های دوره نیستند؛ فقط بهای مواد مصرف‌شده (COGS) کسر می‌شود.</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="حاشیه مشارکت محصولات" description="قیمت فروش میانگین، بهای تمام‌شده میانگین و حاشیه هر قلم" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2 text-start font-medium">محصول</th><th className="px-3 py-2 text-start font-medium">تعداد</th><th className="px-3 py-2 text-start font-medium">حاشیه هر قلم</th><th className="px-3 py-2 text-start font-medium">سهم از درآمد</th><th className="px-3 py-2 text-start font-medium">نسبت حاشیه</th></tr></thead>
            <tbody>
              {r.products.length === 0 ? <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">فروشی در این بازه ثبت نشده است.</td></tr> : null}
              {r.products.map((p) => {
                const unitPrice = p.quantity > 0 ? p.revenue / p.quantity : 0;
                const unitCost = p.quantity > 0 ? p.cost / p.quantity : 0;
                const share = be.revenue > 0 ? (p.revenue / be.revenue) * 100 : 0;
                return (
                  <tr key={p.productId ?? p.name} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">{p.name}</td>
                    <td className="px-3 py-2">{formatNumber(p.quantity)}</td>
                    <td className="px-3 py-2">{formatToman(unitPrice - unitCost)}</td>
                    <td className="px-3 py-2">{formatNumber(share, { fractionDigits: 1 })}٪</td>
                    <td className="px-3 py-2">{unitPrice > 0 ? `${formatNumber(((unitPrice - unitCost) / unitPrice) * 100, { fractionDigits: 1 })}٪` : "—"}</td>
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

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "success" | "warning" }) {
  return <Card><CardBody><p className="text-[11px] text-muted">{label}</p><p className={`mt-1 text-base font-bold ${tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : ""}`}>{value}</p></CardBody></Card>;
}
