import { Suspense } from "react";
import { Scale } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { KpiCard } from "@/components/ui/kpi-card";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { requireAdminPage } from "@/lib/auth/guards";
import { defaultRangeKeys, loadSalesReport } from "@/lib/data/reports";
import { isValidDayKey, tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { io } from "next/cache";

export const metadata = { title: "تحلیل سر به سر" };

export default function BreakEvenPage({ searchParams }: PageProps<"/break-even">) {
  return (
    <>
      <PageHeader title="تحلیل سر به سر" description="نقطه سودآوری با روش حاشیه مشارکت و لحاظ آمیخته فروش" />
      <Suspense fallback={<SuspenseLoader text="در حال محاسبه…" />}>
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
          {/* فرم فیلتر GET است تا بازه (?from/to) در آدرس بماند و قابل اشتراک باشد */}
          <form method="get" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <JalaliDateInput name="from" defaultValue={monthFrom} label="از تاریخ" />
            <JalaliDateInput name="to" defaultValue={toKey} label="تا تاریخ" />
            <div className="flex items-end">
              <SubmitButton size="sm">محاسبه</SubmitButton>
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="فروش خالص بازه" value={formatToman(be.revenue)} />
        <KpiCard label="بهای مواد (هزینه متغیر)" value={formatToman(be.cogs)} />
        <KpiCard label="حاشیه مشارکت" value={formatToman(be.contribution)} />
        <KpiCard label="هزینه‌های ثابت بازه" value={formatToman(r.fixedExpenses)} />
        <KpiCard label="نسبت حاشیه مشارکت وزنی" value={be.weightedCmRatio === null ? "—" : `${formatNumber(be.weightedCmRatio * 100, { fractionDigits: 2 })}٪`} />
        <KpiCard label="میانگین موزون حاشیه هر قلم" value={be.weightedUnitContribution === null ? "—" : formatToman(be.weightedUnitContribution)} />
        <KpiCard label="درآمد سر به سر" value={be.breakEvenRevenue === null ? "غیرقابل محاسبه" : formatToman(be.breakEvenRevenue)} tone={be.breakEvenRevenue !== null && be.revenue >= be.breakEvenRevenue ? "success" : "warning"} />
        <KpiCard label="تعداد اقلام سر به سر" value={be.breakEvenItems === null ? "غیرقابل محاسبه" : formatNumber(Math.ceil(be.breakEvenItems))} />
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
        <SortableTable
          tableClassName="w-full min-w-[560px] text-sm"
          emptyMessage="فروشی در این بازه ثبت نشده است."
          columns={[
            { key: "name", label: "محصول" },
            { key: "qty", label: "تعداد" },
            { key: "unitMargin", label: "حاشیه هر قلم" },
            { key: "share", label: "سهم از درآمد" },
            { key: "ratio", label: "نسبت حاشیه" },
          ]}
          rows={r.products.map((p) => {
            const unitPrice = p.quantity > 0 ? p.revenue / p.quantity : 0;
            const unitCost = p.quantity > 0 ? p.cost / p.quantity : 0;
            const share = be.revenue > 0 ? (p.revenue / be.revenue) * 100 : 0;
            const ratio = unitPrice > 0 ? ((unitPrice - unitCost) / unitPrice) * 100 : null;
            return {
              key: p.productId ?? p.name,
              sort: {
                name: p.name,
                qty: p.quantity,
                unitMargin: unitPrice - unitCost,
                share,
                ratio,
              },
              cells: [
                <td key="name" className="px-3 py-2">{p.name}</td>,
                <td key="qty" className="px-3 py-2">{formatNumber(p.quantity)}</td>,
                <td key="unitMargin" className="px-3 py-2">{formatToman(unitPrice - unitCost)}</td>,
                <td key="share" className="px-3 py-2">{formatNumber(share, { fractionDigits: 1 })}٪</td>,
                <td key="ratio" className="px-3 py-2">{ratio !== null ? `${formatNumber(ratio, { fractionDigits: 1 })}٪` : "—"}</td>,
              ],
            };
          })}
        />
      </Card>
    </div>
  );
}

