import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Download, FileJson, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SalesTrendChart } from "@/components/charts/charts";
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
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال خواندن فایل بایگانی…</div>}>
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
        <CardHeader title={`اطلاعات بایگانی — ${formatJalaliDateTime(payload.meta.createdAt, "fa")}`} description={`نسخه برنامه: ${payload.meta.appVersion} · وضعیت: ${row.status === "ok" ? "سالم" : row.status}`} actions={<a href={`/api/backups/${id}?format=json`} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground"><Download className="h-3.5 w-3.5" /> دانلود JSON کامل</a>} />
        <CardBody className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="سفارش‌های پرداخت‌شده" value={formatNumber(summary.ordersCount)} />
            <Kpi label="فروش خالص" value={formatToman(summary.netSales)} />
            <Kpi label="بهای مواد (COGS)" value={formatToman(summary.cogs)} />
            <Kpi label="هزینه ضایعات" value={formatToman(summary.wasteCost)} />
            <Kpi label="سود ناخالص" value={formatToman(summary.grossProfit)} />
            <Kpi label="هزینه‌های ثبت‌شده" value={formatToman(summary.expenses)} />
            <Kpi label="سود خالص" value={formatToman(summary.netProfit)} />
            <Kpi label="تعداد جدول‌ها" value={formatNumber(tableNames.length)} />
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
              <ul className="grid gap-1 sm:grid-cols-2">{summary.topProducts.map((p) => <li key={p.name} className="flex justify-between rounded border border-border bg-background px-2 py-1.5 text-xs"><span>{p.name} × {formatNumber(p.quantity)}</span><span>{formatToman(p.revenue)}</span></li>)}</ul>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="جدول‌های موجود در بایگانی" description="تعداد ردیف‌های هر جدول و دانلود CSV سازگار با اکسل (UTF-8 با BOM)" actions={<FileJson className="h-4 w-4 text-muted" />} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2.5 text-start font-medium">جدول</th><th className="px-3 py-2.5 text-start font-medium">تعداد ردیف</th><th className="px-3 py-2.5 text-start font-medium">خروجی CSV</th></tr></thead>
            <tbody>
              {tableNames.map((t) => (
                <tr key={t} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 font-mono text-xs" dir="ltr">{t}</td>
                  <td className="px-3 py-2 text-xs">{formatNumber((payload.data[t] ?? []).length)}</td>
                  <td className="px-3 py-2"><a href={`/api/backups/${id}?format=csv&table=${t}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline"><Download className="h-3.5 w-3.5" /> دانلود CSV</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-[11px] text-muted">این صفحه فقط فایل بایگانی را می‌خواند و هیچ داده‌ای را به پایگاه داده زنده برنمی‌گرداند. قابلیت‌های بازگردانی در BACKUP_AND_RECOVERY.md توضیح داده شده است.</p>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-border bg-background px-3 py-2"><p className="text-[11px] text-muted">{label}</p><p className="mt-1 text-sm font-bold">{value}</p></div>;
}
