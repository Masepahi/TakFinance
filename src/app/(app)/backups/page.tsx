import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, Database, Download, FileJson, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatBytes } from "@/lib/data/csv";
import { formatJalaliDateTime } from "@/lib/date/jalali";
import { formatNumber } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { createBackupAction, deleteBackupAction, verifyBackupAction } from "./actions";

export const metadata = { title: "پشتیبان‌گیری و بایگانی" };

interface BackupRow {
  id: string; file_path: string; format: string; size_bytes: number; row_counts: Record<string, number> | null;
  status: string; checksum: string | null; app_version: string | null; note: string | null; created_at: string;
}
const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  ok: { label: "سالم", tone: "success" },
  corrupt: { label: "خراب / ناسالم", tone: "danger" },
  failed: { label: "ناموفق", tone: "danger" },
};
const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  created: { ok: true, text: "پشتیبان جدید ساخته شد و در فضای ذخیره‌سازی قرار گرفت." },
  verified: { ok: true, text: "اعتبارسنجی فایل پشتیبان موفق بود." },
  corrupt: { ok: false, text: "فایل پشتیبان معتبر نیست یا با چک‌سام مطابقت ندارد." },
  deleted: { ok: true, text: "پشتیبان حذف شد." },
};

export default function BackupsPage({ searchParams }: PageProps<"/backups">) {
  return (
    <>
      <PageHeader title="پشتیبان‌گیری و بایگانی" description="تهیه نسخه پشتیبان از اطلاعات کافه، دانلود، بررسی سلامت و مشاهده گزارش‌های گذشته" />
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری…</div>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const errorMsg = typeof params.error === "string" ? params.error : "";
  const statusKey = typeof params.status === "string" ? params.status : "";
  const msg = errorMsg ? { ok: false, text: errorMsg } : MESSAGES[statusKey] ?? null;
  const db = getAdminClient();
  const { data, error } = await db.from("backups").select("id, file_path, format, size_bytes, row_counts, status, checksum, app_version, note, created_at").order("created_at", { ascending: false });
  const backups = (data ?? []) as BackupRow[];
  const okCount = backups.filter((b) => b.status === "ok").length;
  const totalBytes = backups.reduce((s, b) => s + Number(b.size_bytes ?? 0), 0);
  const latest = backups[0];

  return (
    <div className="space-y-4">
      {msg ? <div className={`rounded-lg border px-3 py-2.5 text-sm ${msg.ok ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>{msg.text}</div> : null}
      {error ? <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-sm text-danger">خواندن پشتیبان‌ها ناموفق بود.</div> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ساخت پشتیبان جدید" description="نسخه‌ای کامل از تمام اطلاعات کافه ساخته و به‌صورت امن نگهداری می‌شود." actions={<Database className="h-4 w-4 text-muted" />} />
          <CardBody className="space-y-3">
            <form action={createBackupAction}>
              <SubmitButton pendingText="در حال ساخت…" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover"><FileJson className="h-4 w-4" /> ساخت پشتیبان کامل</SubmitButton>
            </form>
            <p className="text-xs leading-5 text-muted">حتماً نسخه‌ای از پشتیبان را روی رایانه خود دانلود و نگهداری کنید تا در صورت بروز مشکل، اطلاعات در دسترس باشد.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="وضعیت ذخیره‌سازی" />
          <CardBody className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted">تعداد پشتیبان‌ها</span><span className="font-semibold">{formatNumber(backups.length)}</span></div>
            <div className="flex justify-between"><span className="text-muted">پشتیبان‌های سالم</span><span className="font-semibold text-success">{formatNumber(okCount)}</span></div>
            <div className="flex justify-between"><span className="text-muted">حجم کل فایل‌ها</span><span className="font-semibold">{formatBytes(totalBytes)}</span></div>
            <div className="flex justify-between"><span className="text-muted">آخرین پشتیبان</span><span className="text-xs">{latest ? formatJalaliDateTime(latest.created_at, "fa") : "—"}</span></div>
            {okCount === 0 ? <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning">هنوز پشتیبان سالمی ندارید؛ همین حالا یک پشتیبان بسازید.</p> : null}
            <p className="text-[11px] leading-5 text-muted">حذف آخرین پشتیبان سالم توسط برنامه مسدود شده است؛ پیش از حذف، پشتیبان جدید بسازید.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="راهنمای نگهداری و بازیابی" />
          <CardBody className="space-y-2 text-xs leading-5 text-muted">
            <p>• پشتیبان‌گیری خودکار سرویس به‌صورت روزانه انجام می‌شود و چند روز نگهداری می‌شود.</p>
            <p>• پیش از تغییرات مهم، یک پشتیبان دستی بسازید و فایل آن را روی رایانه خود ذخیره کنید.</p>
            <p>• برای بازیابی، راهنمای موجود در مستندات پشتیبان‌گیری را دنبال کنید یا با پشتیبان فنی تماس بگیرید.</p>
            <p>• صفحه بایگانی هر پشتیبان، گزارش‌ها و نمودارهای همان تاریخ را بدون تغییر در اطلاعات فعلی نمایش می‌دهد.</p>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={`فهرست پشتیبان‌ها (${formatNumber(backups.length)})`} description="دانلود فایل کامل، خروجی اکسل هر بخش، بررسی سلامت و حذف" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2.5 text-start font-medium">تاریخ ساخت</th><th className="px-3 py-2.5 text-start font-medium">وضعیت</th><th className="px-3 py-2.5 text-start font-medium">حجم</th><th className="px-3 py-2.5 text-start font-medium">عملیات</th></tr></thead>
            <tbody>
              {backups.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-center text-muted">هنوز پشتیبانی ساخته نشده است.</td></tr> : null}
              {backups.map((b) => {
                const meta = STATUS_META[b.status] ?? { label: b.status, tone: "neutral" as BadgeTone };
                return (
                  <tr key={b.id} className="border-b border-border align-top last:border-0">
                    <td className="px-3 py-3 text-xs">{formatJalaliDateTime(b.created_at, "fa")}</td>
                    <td className="px-3 py-3"><Badge tone={meta.tone}>{meta.label}</Badge></td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs">{formatBytes(Number(b.size_bytes))}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <a href={`/api/backups/${b.id}?format=json`} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-muted hover:text-foreground"><Download className="h-3.5 w-3.5" /> دانلود JSON</a>
                        <Link href={`/backups/${b.id}`} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-muted hover:text-foreground"><CheckCircle2 className="h-3.5 w-3.5" /> مشاهده بایگانی</Link>
                        <form action={verifyBackupAction}>
                          <input type="hidden" name="id" value={b.id} />
                          <SubmitButton pendingText="در حال بررسی…" className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-muted hover:text-foreground"><ShieldCheck className="h-3.5 w-3.5" /> اعتبارسنجی</SubmitButton>
                        </form>
                        <form action={deleteBackupAction}>
                          <input type="hidden" name="id" value={b.id} />
                          <SubmitButton pendingText="در حال حذف…" className="inline-flex items-center gap-1 rounded-md border border-danger/30 bg-surface px-2 py-1 text-danger" title="حذف با تأیید؛ آخرین پشتیبان سالم حذف نمی‌شود"><Trash2 className="h-3.5 w-3.5" /> حذف</SubmitButton>
                        </form>
                      </div>
                      {b.row_counts ? <p className="mt-1.5 text-[11px] text-muted">جدول‌های کلیدی: سفارش {formatNumber(b.row_counts.orders ?? 0)} · اقلام {formatNumber(b.row_counts.order_items ?? 0)} · محصولات {formatNumber(b.row_counts.products ?? 0)} · مواد {formatNumber(b.row_counts.ingredients ?? 0)}</p> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-[11px] text-muted">خروجی سازگار با اکسل هر بخش از صفحه «مشاهده بایگانی» در دسترس است.</p>
    </div>
  );
}
