import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Download, FileJson } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { KpiCard } from "@/components/ui/kpi-card";
import { MiniRow } from "@/components/ui/key-value-row";
import { PageHeader } from "@/components/ui/page-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { SalesTrendChart } from "@/components/charts/charts";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireAdminPage } from "@/lib/auth/guards";
import { BACKUP_TABLES, isBackupTable } from "@/lib/data/csv";
import { parseBackupJson, summarizeBackup } from "@/lib/data/backup";
import { formatJalaliDateTime } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "مشاهده بایگانی پشتیبان" };

export default function BackupArchivePage({ params }: PageProps<"/backups/[id]">) {
  return (
    <>
      <PageHeader title="مشاهده بایگانی" description="گزارش‌ها و نمودارهای این پشتیبان بدون بازیابی یا تغییر داده زنده" badge={<Badge tone="brand">بایگانی</Badge>} />
      <Suspense fallback={<SuspenseLoader text="در حال خواندن فایل بایگانی…" />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const db = getAdminClient();
  const { data: row } = await db.from("backups").select("id, file_path, status, created_at, checksum, app_version").eq("id", id).maybeSingle();
  if (!row) return <Card><CardBody className="text-sm text-danger">پشتیبان یافت نشد.</CardBody></Card>;
  const downloaded = await db.storage.from("backups").download(row.file_path);
  const text = downloaded.data ? await downloaded.data.text() : "";
  const payload = parseBackupJson(text);
  if (!payload) return <Card><CardBody className="text-sm text-danger">فایل این پشتیبان معتبر نیست یا قابل خواندن نیست.</CardBody></Card>;
  const summary = summarizeBackup(payload);
  const tableNames = Object.keys(payload.data).filter(isBackupTable).sort((a, b) => BACKUP_TABLES.indexOf(a as never) - BACKUP_TABLES.indexOf(b as never));

  return (
    <div className="space-y-4">
      <Link href="/backups" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><ArrowLeft className="h-3.5 w-3.5 rotate-180" /> بازگشت به فهرست پشتیبان‌ها</Link>
      <Card>
        <CardHeader
          title={`اطلاعات بایگانی — ${formatJalaliDateTime(payload.meta.createdAt, "fa")}`}
          description={`نسخه برنامه: ${payload.meta.appVersion} · وضعیت: ${row.status === "ok" ? "سالم" : row.status}`}
          actions={
            <Button asChild variant="outline" size="xs">
              <a href={`/api/backups/${id}?format=json`}><Download aria-hidden /> دانلود JSON کامل</a>
            </Button>
          }
        />
        <CardBody className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="سفارش‌های پرداخت‌شده" value={formatNumber(summary.ordersCount)} />
            <KpiCard label="فروش خالص" value={formatToman(summary.netSales)} />
            <KpiCard label="بهای مواد (COGS)" value={formatToman(summary.cogs)} />
            <KpiCard label="هزینه ضایعات" value={formatToman(summary.wasteCost)} />
            <KpiCard label="سود ناخالص" value={formatToman(summary.grossProfit)} />
            <KpiCard label="هزینه‌های ثبت‌شده" value={formatToman(summary.expenses)} />
            <KpiCard label="سود خالص" value={formatToman(summary.netProfit)} />
            <KpiCard label="تعداد جدول‌ها" value={formatNumber(tableNames.length)} />
          </div>
          {summary.daily.length > 0 ? (
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="mb-2 text-xs font-semibold text-muted">روند فروش و سود ثبت‌شده در این بایگانی</p>
              <SalesTrendChart data={summary.daily} />
            </div>
          ) : <p className="text-xs text-muted">در این بایگانی سفارش پرداخت‌شده‌ای ثبت نشده است.</p>}
          {summary.topProducts.length > 0 ? (
            <div>
              <p className="mb-1 text-xs font-semibold text-muted">پرفروش‌ترین محصولات بایگانی</p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {summary.topProducts.map((p) => (
                  <li key={p.name}>
                    <MiniRow left={`${p.name} × ${formatNumber(p.quantity)}`} right={formatToman(p.revenue)} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="بخش‌های موجود در بایگانی" description="تعداد رکوردهای هر بخش و امکان دانلود خروجی سازگار با اکسل" actions={<FileJson className="h-4 w-4 text-muted" />} />
        <SortableTable
          tableClassName="w-full min-w-[520px] text-sm"
          emptyMessage="جدولی در این بایگانی وجود ندارد."
          columns={[
            { key: "table", label: "جدول" },
            { key: "count", label: "تعداد ردیف" },
            { key: "csv", label: "خروجی CSV", noSort: true },
          ]}
          rows={tableNames.map((t) => ({
            key: t,
            sort: { table: t, count: (payload.data[t] ?? []).length },
            cells: [
              <td key="table" className="px-3 py-2 font-mono text-xs" dir="ltr">{t}</td>,
              <td key="count" className="px-3 py-2 text-xs">{formatNumber((payload.data[t] ?? []).length)}</td>,
              <td key="csv" className="px-3 py-2">
                <Button asChild variant="link" size="xs">
                  <a href={`/api/backups/${id}?format=csv&table=${t}`}><Download aria-hidden /> دانلود CSV</a>
                </Button>
              </td>,
            ],
          }))}
        />
      </Card>
      <p className="text-[11px] text-muted">این صفحه فقط فایل بایگانی را می‌خواند و هیچ داده‌ای را به پایگاه داده زنده برنمی‌گرداند. قابلیت‌های بازگردانی در BACKUP_AND_RECOVERY.md توضیح داده شده است.</p>
    </div>
  );
}
