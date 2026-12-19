import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, PieChart, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { loadSalesReport, type SalesReport } from "@/lib/data/reports";
import { buildStatement } from "@/lib/finance/statement";
import { getAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "درآمد و گزارش مالی" };

interface PurchaseRow {
  id: string; purchase_date: string; invoice_no: string | null; grand_total: number; paid_amount: number;
  purchase_items: Array<{ quantity: number; unit_price: number; returned_quantity: number; ingredients: EmbeddedIngredient }>;
}
/** embed رابط many-to-one ممکن است آبجکت یا آرایه برگرداند — عادی‌سازی می‌شود */
type EmbeddedIngredient = { name: string } | Array<{ name: string }> | null;
function ingredientName(embedded: EmbeddedIngredient): string | null {
  if (!embedded) return null;
  return Array.isArray(embedded) ? (embedded[0]?.name ?? null) : embedded.name;
}

/** بازه ماه جاری یا ماه قبل (کلیدهای میلادی؛ نمایش شمسی) */
function periodRange(period: string): { fromKey: string; toKey: string; label: string } {
  const today = tehranTodayKey();
  if (period === "prev") {
    const first = new Date(`${today.slice(0, 8)}01T12:00:00Z`);
    const prevLast = new Date(first.getTime());
    prevLast.setUTCDate(0); // آخرین روز ماه قبل
    const prevFirst = new Date(prevLast.getTime());
    prevFirst.setUTCDate(1);
    return {
      fromKey: prevFirst.toISOString().slice(0, 10),
      toKey: prevLast.toISOString().slice(0, 10),
      label: "ماه قبل",
    };
  }
  return { fromKey: `${today.slice(0, 8)}01`, toKey: today, label: "ماه جاری" };
}

export default function FinancePage({ searchParams }: PageProps<"/finance">) {
  return (
    <>
      <PageHeader
        title="درآمد و گزارش مالی"
        description="صورت درآمد و هزینه دوره + جریان نقدی خریدها؛ بدون دوباره‌شماری خرید به عنوان هزینه"
      />
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری…</div>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const period = params.period === "prev" ? "prev" : "current";
  const { fromKey, toKey, label } = periodRange(period);

  const [report, purchases] = await Promise.all([
    loadSalesReport(fromKey, toKey),
    loadPurchasesDetail(fromKey, toKey),
  ]);
  const statement = buildStatement({
    netSales: report.netSales,
    cogs: report.cogs,
    wasteCost: report.wasteCost,
    fixedExpenses: report.fixedExpenses,
    variableExpenses: report.variableExpenses,
    purchasesNet: report.purchasesCash,
    purchasesReturns: report.purchasesReturns,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">
          بازه: {label} ({formatJalali(`${fromKey}T12:00:00Z`, { style: "short" })} تا {formatJalali(`${toKey}T12:00:00Z`, { style: "short" })})
        </span>
        <Link href={`/finance?period=current`} className={`rounded-full border px-3 py-1 text-xs ${period === "current" ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted"}`}>ماه جاری</Link>
        <Link href={`/finance?period=prev`} className={`rounded-full border px-3 py-1 text-xs ${period === "prev" ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted"}`}>ماه قبل</Link>
      </div>

      {/* صورت درآمد و هزینه */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard label="درآمد خالص فروش" value={formatToman(report.netSales)} sub={`${formatNumber(report.ordersCount)} سفارش پرداخت‌شده · تخفیف‌ها: ${formatToman(report.discounts)}`} icon={<TrendingUp className="h-4 w-4 text-success" />} />
        <KpiCard label="بهای مواد مصرفی (COGS)" value={formatToman(report.cogs)} sub={`ضایعات: ${formatToman(report.wasteCost)}`} icon={<TrendingDown className="h-4 w-4 text-warning" />} />
        <KpiCard label="سود ناخالص" value={formatToman(statement.grossProfit)} tone={statement.grossProfit < 0 ? "danger" : "success"} />
        <KpiCard label="هزینه ثابت" value={formatToman(report.fixedExpenses)} />
        <KpiCard label="هزینه متغیر" value={formatToman(report.variableExpenses)} sub={`${formatNumber(report.expensesByCategory.length)} دسته`} />
        <KpiCard label="سود خالص دوره" value={formatToman(statement.netProfit)} tone={statement.netProfit < 0 ? "danger" : "success"} icon={<PieChart className="h-4 w-4" />} />
      </div>

      {/* جریان نقدی — جدا از سود */}
      <Card>
        <CardHeader title="جریان نقدی دوره (خروج نقدی)" description="خرید مواد اولیه و هزینه‌های عملیاتی؛ این اعداد جدا از «سود» محاسبه می‌شوند تا دوباره‌شماری نشود" />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-xs text-muted">خرید خالص مواد اولیه</p>
              <p className="mt-1 text-lg font-bold">{formatToman(report.purchasesCash)}</p>
              <p className="text-[11px] text-muted">پس از کسر مرجوعی</p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-xs text-muted">مرجوعی/برگشت خرید</p>
              <p className="mt-1 text-lg font-bold text-danger">{formatToman(report.purchasesReturns)}</p>
              <p className="text-[11px] text-muted">کسرشده از فاکتور خرید</p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-xs text-muted">هزینه‌های عملیاتی</p>
              <p className="mt-1 text-lg font-bold">{formatToman(statement.operatingExpenses)}</p>
              <p className="text-[11px] text-muted">ثابت + متغیر (جدول expenses)</p>
            </div>
            <div className="rounded-lg border border-border bg-primary-soft p-3">
              <p className="text-xs text-muted">کل خروجی نقدی دوره</p>
              <p className="mt-1 text-lg font-bold text-primary">{formatToman(statement.cashOutflow)}</p>
              <p className="text-[11px] text-muted">خرید خالص + هزینه‌های عملیاتی</p>
            </div>
          </div>
          <p className="mt-3 rounded-lg border border-border bg-background px-3 py-2 text-[11px] leading-5 text-muted">
            چرا دوباره‌شماری نمی‌شود؟ خرید مواد اولیه در این صفحه فقط در بخش «جریان نقدی» می‌آید؛ بهای مواد از مسیر فروش (COGS) در سود لحاظ شده و هزینه‌های عملیاتی فقط از جدول هزینه‌ها می‌آیند. اگر هزینه‌ای با دسته «مواد اولیه» ثبت کنید (مثلاً خرید فوری خارج از سیستم خرید)، فقط همان یک بار شمرده می‌شود.
          </p>
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={`خریدهای دوره (${formatNumber(purchases.length)})`}
            description="تاریخ، مبلغ و جزئیات اقلام هر فاکتور"
            actions={<Link href="/purchases" className="text-xs font-medium text-primary hover:underline">ثبت خرید جدید</Link>}
          />
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-border bg-background text-xs text-muted">
                  <th className="px-3 py-2.5 text-start font-medium">تاریخ</th>
                  <th className="px-3 py-2.5 text-start font-medium">فاکتور</th>
                  <th className="px-3 py-2.5 text-start font-medium">اقلام</th>
                  <th className="px-3 py-2.5 text-start font-medium">مبلغ</th>
                </tr>
              </thead>
              <tbody>
                {purchases.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-center text-muted">خریدی در این دوره ثبت نشده است.</td></tr> : null}
                {purchases.map((p) => (
                  <tr key={p.id} className="border-b border-border align-top last:border-0">
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" })}</td>
                    <td className="px-3 py-2.5 text-xs text-muted" dir="ltr">{p.invoice_no ?? "—"}</td>
                    <td className="px-3 py-2.5 text-xs">
                      <details>
                        <summary className="cursor-pointer text-primary">{formatNumber(p.purchase_items.length)} قلم</summary>
                        <ul className="mt-1 space-y-0.5 text-[11px] text-muted">
                          {p.purchase_items.map((it, idx) => (
                            <li key={idx} className="flex justify-between gap-2">
                              <span>{ingredientName(it.ingredients) ?? "ماده"} × {formatNumber(it.quantity, { fractionDigits: 3 })}</span>
                              <span>{formatToman(Number(it.quantity) * Number(it.unit_price))}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">{formatToman(p.grand_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="هزینه‌های عملیاتی بر اساس دسته"
            description="فقط جدول هزینه‌ها؛ خریدهای بالا جزو این بخش نیستند"
            actions={<Link href="/expenses" className="text-xs font-medium text-primary hover:underline">مدیریت هزینه‌ها</Link>}
          />
          <CardBody>
            {report.expensesByCategory.length === 0 ? <p className="text-xs text-muted">هزینه‌ای در این دوره ثبت نشده است.</p> : (
              <ul className="space-y-1.5">
                {report.expensesByCategory.map((row) => (
                  <li key={row.name} className="flex items-center justify-between rounded border border-border bg-background px-3 py-2 text-sm">
                    <span>
                      {row.name}
                      <span className="ms-2 text-[11px] text-muted">{row.kind === "fixed" ? "ثابت" : "متغیر"}</span>
                    </span>
                    <span className="font-semibold">{formatToman(row.amount)}</span>
                  </li>
                ))}
                <li className="flex items-center justify-between rounded border border-border-strong bg-surface px-3 py-2 text-sm font-bold">
                  <span>جمع</span>
                  <span>{formatToman(statement.operatingExpenses)}</span>
                </li>
              </ul>
            )}
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <Link href="/analytics" className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-foreground hover:border-border-strong">
                تحلیل فروش <ArrowRight className="h-3 w-3" />
              </Link>
              <Link href="/break-even" className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-foreground hover:border-border-strong">
                تحلیل سربه‌سر <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>

      <p className="text-[11px] text-muted">
        اعداد این صفحه از همان محاسبات گزارش‌ها (loadSalesReport) می‌آیند؛ تغییرات هزینه‌ها، خریدها و فروش‌ها بلافاصله در داشبورد، تحلیل فروش و سربه‌سر اعمال می‌شود.
      </p>
      <ReportFootnote report={report} />
    </div>
  );
}

function KpiCard({ label, value, sub, tone, icon }: { label: string; value: string; sub?: string; tone?: "success" | "danger"; icon?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">{label}</p>
        {icon}
      </div>
      <p className={`mt-2 text-lg font-bold ${tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-foreground"}`}>{value}</p>
      {sub ? <p className="mt-1 text-[11px] text-muted">{sub}</p> : null}
    </Card>
  );
}

function ReportFootnote({ report }: { report: SalesReport }) {
  return (
    <p className="text-[11px] text-muted">
      ارزش فعلی انبار: {formatToman(report.inventoryValue)} · تعداد محصولات کم‌حاشیه: {formatNumber(report.lowMargin.length)}
    </p>
  );
}

async function loadPurchasesDetail(fromKey: string, toKey: string): Promise<PurchaseRow[]> {
  const db = getAdminClient();
  const { data } = await db
    .from("purchases")
    .select("id, purchase_date, invoice_no, grand_total, paid_amount, purchase_items(quantity, unit_price, returned_quantity, ingredients(name))")
    .gte("purchase_date", fromKey)
    .lte("purchase_date", toKey)
    .order("purchase_date", { ascending: false })
    .limit(120);
  return (data ?? []) as PurchaseRow[];
}
