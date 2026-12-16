import { Suspense } from "react";
import { Loader2, Plus, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { tehranMonthStartKey, tehranTodayKey } from "@/lib/date/range";
import { formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { createExpenseAction } from "./actions";

export const metadata = { title: "هزینه‌ها و امور مالی" };

const EXPENSE_LABELS: Record<string, string> = { rent: "اجاره", salary: "حقوق", utilities: "قبوض", internet: "اینترنت", repair: "تعمیرات", other: "سایر" };
const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

export default function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  return (
    <>
      <PageHeader title="هزینه‌ها و امور مالی" description="هزینه‌های ثابت و متغیر، محاسبه سود خالص و جریان خروجی نقدی" badge={<Badge tone="brand">مرحله M5</Badge>} />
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
  const ok = params.status === "created";
  const db = getAdminClient();
  const monthStart = tehranMonthStartKey();
  const today = tehranTodayKey();
  const [catsRes, expsRes] = await Promise.all([
    db.from("expense_categories").select("id, name, code, kind, is_active").eq("is_active", true).order("name"),
    db.from("expenses").select("id, category_id, amount, incurred_date, is_recurring, recurrence, description, created_at").gte("incurred_date", monthStart).lte("incurred_date", today).order("incurred_date", { ascending: false }),
  ]);
  const cats = (catsRes.data ?? []) as Array<{ id: string; name: string; code: string; kind: string }>;
  const exps = (expsRes.data ?? []) as Array<{ id: string; category_id: string; amount: number; incurred_date: string; is_recurring: boolean; description: string | null; created_at: string }>;
  const catMap = new Map(cats.map((c) => [c.id, c]));
  const total = exps.reduce((s, e) => s + Number(e.amount), 0);
  const fixed = exps.filter((e) => catMap.get(e.category_id)?.kind === "fixed").reduce((s, e) => s + Number(e.amount), 0);
  const variable = total - fixed;

  return (
    <div className="space-y-4">
      {ok ? <div className="rounded-lg border border-success/20 bg-success-soft px-3 py-2.5 text-sm text-success">هزینه ثبت شد.</div> : null}
      {errorMsg ? <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-sm text-danger">{errorMsg}</div> : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ثبت هزینه جدید" actions={<Wallet className="h-4 w-4 text-muted" />} />
          <CardBody>
            <form action={createExpenseAction} className="space-y-2.5">
              <select name="categoryId" required className={inputCls}>{cats.map((c) => <option key={c.id} value={c.id}>{EXPENSE_LABELS[c.code] ?? c.name} ({c.kind === "fixed" ? "ثابت" : "متغیر"})</option>)}</select>
              <div className="grid grid-cols-2 gap-2">
                <input name="amount" required dir="ltr" inputMode="decimal" placeholder="مبلغ (تومان)" className={inputCls} />
                <input name="incurredDate" type="date" defaultValue={today} className={inputCls} />
              </div>
              <input name="description" placeholder="توضیح (اختیاری)" className={inputCls} />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="isRecurring" className="accent-[var(--color-primary)]" /> هزینه ماهانه تکرارشونده است</label>
              <button className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover"><Plus className="h-4 w-4" /> ثبت هزینه</button>
            </form>
          </CardBody>
        </Card>
        <div className="grid gap-3 sm:grid-cols-3 lg:col-span-2">
          <Card><CardBody><p className="text-xs text-muted">جمع هزینه‌های ماه جاری</p><p className="mt-1 text-lg font-bold">{formatToman(total)}</p></CardBody></Card>
          <Card><CardBody><p className="text-xs text-muted">هزینه ثابت</p><p className="mt-1 text-lg font-bold">{formatToman(fixed)}</p></CardBody></Card>
          <Card><CardBody><p className="text-xs text-muted">هزینه متغیر</p><p className="mt-1 text-lg font-bold">{formatToman(variable)}</p></CardBody></Card>
          <Card className="sm:col-span-3">
            <CardHeader title="هزینه‌های ماه جاری" description="بر اساس تاریخ تحقق هزینه" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2.5 text-start font-medium">تاریخ</th><th className="px-3 py-2.5 text-start font-medium">دسته</th><th className="px-3 py-2.5 text-start font-medium">مبلغ</th><th className="px-3 py-2.5 text-start font-medium">توضیح</th><th className="px-3 py-2.5 text-start font-medium">تکرار</th></tr></thead>
                <tbody>
                  {exps.length === 0 ? <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">هزینه‌ای در این ماه ثبت نشده است.</td></tr> : null}
                  {exps.map((e) => (
                    <tr key={e.id} className="border-b border-border last:border-0">
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(`${e.incurred_date}T12:00:00Z`, { style: "short" })}</td>
                      <td className="px-3 py-2.5">{EXPENSE_LABELS[catMap.get(e.category_id)?.code ?? "other"] ?? catMap.get(e.category_id)?.name ?? "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">{formatToman(e.amount)}</td>
                      <td className="px-3 py-2.5 text-xs text-muted">{e.description ?? "—"}</td>
                      <td className="px-3 py-2.5 text-xs">{e.is_recurring ? "ماهانه" : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
