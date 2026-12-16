import { Suspense } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { recordWasteAction } from "./actions";

export const metadata = { title: "ضایعات و اصلاح موجودی" };

const CATS: Array<{ code: string; label: string }> = [
  { code: "spoiled", label: "فاسد" }, { code: "expired", label: "منقضی" }, { code: "mistake", label: "اشتباه تهیه" },
  { code: "spilled", label: "ریختن" }, { code: "staff", label: "مصرف پرسنل" }, { code: "testing", label: "تست" }, { code: "other", label: "سایر" },
];
const CAT_LABEL: Record<string, string> = Object.fromEntries(CATS.map((c) => [c.code, c.label]));
const UNIT: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

export default function WastePage({ searchParams }: PageProps<"/waste">) {
  return (
    <>
      <PageHeader title="ضایعات و اصلاح موجودی" description="ثبت ضایعات با کسر خودکار موجودی، هزینه تخمینی و گزارش پرت" badge={<Badge tone="brand">مرحله M5</Badge>} />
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
  const [ingRes, wasteRes] = await Promise.all([
    db.from("ingredients").select("id, name, unit, average_cost").eq("is_active", true).order("name"),
    db.from("waste_records").select("id, ingredient_id, category, quantity, unit_cost, estimated_cost, reason, occurred_at").order("occurred_at", { ascending: false }).limit(80),
  ]);
  const ingredients = (ingRes.data ?? []) as Array<{ id: string; name: string; unit: string; average_cost: number }>;
  const waste = (wasteRes.data ?? []) as Array<{ id: string; ingredient_id: string; category: string; quantity: number; unit_cost: number; estimated_cost: number; reason: string; occurred_at: string }>;
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const totalCost = waste.reduce((s, w) => s + Number(w.estimated_cost ?? 0), 0);
  const byCat = CATS.map((c) => ({ ...c, total: waste.filter((w) => w.category === c.code).reduce((s, w) => s + Number(w.estimated_cost ?? 0), 0) })).filter((c) => c.total > 0);

  return (
    <div className="space-y-4">
      {ok ? <div className="rounded-lg border border-success/20 bg-success-soft px-3 py-2.5 text-sm text-success">ضایعات ثبت شد و از موجودی کسر گردید.</div> : null}
      {errorMsg ? <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-sm text-danger">{errorMsg}</div> : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ثبت ضایعات" description="با ثبت، موجودی ماده کسر و هزینه تخمینی بر اساس میانگین بها محاسبه می‌شود." actions={<Trash2 className="h-4 w-4 text-muted" />} />
          <CardBody>
            <form action={recordWasteAction} className="space-y-2.5">
              <select name="ingredientId" required className={inputCls}>{ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({UNIT[i.unit] ?? i.unit})</option>)}</select>
              <div className="grid grid-cols-2 gap-2">
                <select name="category" className={inputCls}>{CATS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select>
                <input name="quantity" required dir="ltr" inputMode="decimal" placeholder="مقدار (واحد پایه)" className={inputCls} />
              </div>
              <input name="reason" required placeholder="دلیل / توضیح (الزامی)" className={inputCls} />
              <button className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover">ثبت ضایعات</button>
            </form>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="جمع هزینه ضایعات" description="بر اساس ۸۰ رکورد اخیر" />
          <CardBody className="space-y-2 text-sm">
            <p className="text-lg font-bold">{formatToman(totalCost)}</p>
            {byCat.length === 0 ? <p className="text-xs text-muted">ضایعاتی ثبت نشده است.</p> : (
              <ul className="space-y-1 text-xs">{byCat.map((c) => <li key={c.code} className="flex justify-between rounded border border-border bg-background px-2 py-1.5"><span>{c.label}</span><span>{formatToman(c.total)}</span></li>)}</ul>
            )}
            <p className="text-[11px] text-muted">مقایسه مصرف نظری و واقعی در صفحه «گزارش‌ها و تحلیل فروش» نمایش داده می‌شود.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="راهنما" description="پرکاربردترین دسته‌ها" />
          <CardBody className="text-xs leading-6 text-muted">
            <p>• فاسد/منقضی: مواد از دست‌رفته به دلیل نگهداری یا تاریخ مصرف.</p>
            <p>• اشتباه تهیه/ریختن: خطای باریستا در تهیه نوشیدنی.</p>
            <p>• مصرف پرسنل/تست: مصرف داخلی که باید در هزینه لحاظ شود.</p>
            <p>• برگشت موجودی لغو سفارش به‌صورت خودکار ثبت می‌شود.</p>
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title={`تاریخچه ضایعات (${formatNumber(waste.length)})`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2.5 text-start font-medium">زمان</th><th className="px-3 py-2.5 text-start font-medium">ماده</th><th className="px-3 py-2.5 text-start font-medium">دسته</th><th className="px-3 py-2.5 text-start font-medium">مقدار</th><th className="px-3 py-2.5 text-start font-medium">هزینه</th><th className="px-3 py-2.5 text-start font-medium">دلیل</th></tr></thead>
            <tbody>
              {waste.length === 0 ? <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">ضایعاتی ثبت نشده است.</td></tr> : null}
              {waste.map((w) => (
                <tr key={w.id} className="border-b border-border last:border-0">
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(w.occurred_at, { style: "short" })}</td>
                  <td className="px-3 py-2.5">{ingMap.get(w.ingredient_id)?.name ?? "—"}</td>
                  <td className="px-3 py-2.5 text-xs">{CAT_LABEL[w.category] ?? w.category}</td>
                  <td className="px-3 py-2.5">{formatNumber(w.quantity, { fractionDigits: 3 })} {UNIT[ingMap.get(w.ingredient_id)?.unit ?? "unit"]}</td>
                  <td className="px-3 py-2.5">{formatToman(w.estimated_cost)}</td>
                  <td className="px-3 py-2.5 text-xs text-muted">{w.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
