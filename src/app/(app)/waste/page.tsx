import { Suspense } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { SortableTable } from "@/components/ui/sortable-table";
import { getAdminClient } from "@/lib/supabase/admin";
import { WasteForm, type WasteIngredient } from "./waste-form";

export const metadata = { title: "ضایعات و اصلاح موجودی" };

const CATS: Array<{ code: string; label: string }> = [
  { code: "spoiled", label: "فاسد" }, { code: "expired", label: "منقضی" }, { code: "mistake", label: "اشتباه تهیه" },
  { code: "spilled", label: "ریختن" }, { code: "staff", label: "مصرف پرسنل" }, { code: "testing", label: "تست" }, { code: "other", label: "سایر" },
];
const CAT_LABEL: Record<string, string> = Object.fromEntries(CATS.map((c) => [c.code, c.label]));
const UNIT: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
const STATUS_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  created: { ok: true, text: "ضایعات ماده اولیه ثبت شد و از موجودی کسر گردید." },
  "created-product": { ok: true, text: "ضایعات محصول ثبت شد (هزینه بر اساس بهای تمام‌شده؛ بدون تغییر موجودی انبار)." },
};

export default function WastePage({ searchParams }: PageProps<"/waste">) {
  return (
    <>
      <PageHeader title="ضایعات و اصلاح موجودی" description="ثبت ضایعات با کسر خودکار موجودی، هزینه تخمینی و گزارش پرت" />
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
  const status = errorMsg
    ? { ok: false, text: errorMsg }
    : STATUS_MESSAGES[statusKey] ?? null;
  const db = getAdminClient();

  const [ingRes, prodRes] = await Promise.all([
    db.from("ingredients").select("id, name, unit, average_cost").eq("is_active", true).order("name"),
    db.from("products").select("id, name, cost_cache, is_active").eq("is_active", true).is("deleted_at", null).order("name"),
  ]);
  // تاریخچه: ستون product_id و نام محصول (با fallback برای محیطی که هنوز مهاجرت جدید را اجرا نکرده)
  let wasteRaw: unknown[] | null = null;
  const wasteFull = await db
    .from("waste_records")
    .select("id, ingredient_id, product_id, category, quantity, unit_cost, estimated_cost, reason, occurred_at, products(name)")
    .order("occurred_at", { ascending: false })
    .limit(80);
  if (!wasteFull.error) {
    wasteRaw = wasteFull.data;
  } else {
    const wasteFallback = await db
      .from("waste_records")
      .select("id, ingredient_id, category, quantity, unit_cost, estimated_cost, reason, occurred_at")
      .order("occurred_at", { ascending: false })
      .limit(80);
    wasteRaw = wasteFallback.data;
  }
  const ingredients = (ingRes.data ?? []) as WasteIngredient[];
  const products = ((prodRes.data ?? []) as Array<{ id: string; name: string; cost_cache: number | null }>)
    .map((p) => ({ id: p.id, name: p.name, cost: p.cost_cache === null ? null : Number(p.cost_cache) }));
  type WasteRow = {
    id: string; ingredient_id: string | null; product_id?: string | null; category: string;
    quantity: number; unit_cost: number; estimated_cost: number; reason: string; occurred_at: string;
    products?: Array<{ name: string }> | { name: string } | null;
  };
  const waste = (wasteRaw ?? []) as WasteRow[];
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const prodMap = new Map(products.map((p) => [p.id, p.name]));
  const targetName = (w: WasteRow): string => {
    if (w.product_id) {
      const embedded = w.products;
      const embeddedName = Array.isArray(embedded) ? embedded[0]?.name : embedded?.name;
      return embeddedName ?? prodMap.get(w.product_id) ?? "محصول";
    }
    return ingMap.get(w.ingredient_id ?? "")?.name ?? "ماده";
  };
  const targetUnit = (w: WasteRow) =>
    w.product_id ? "عدد" : UNIT[ingMap.get(w.ingredient_id ?? "")?.unit ?? "unit"];
  const totalCost = waste.reduce((s, w) => s + Number(w.estimated_cost ?? 0), 0);
  const byCat = CATS.map((c) => ({ ...c, total: waste.filter((w) => w.category === c.code).reduce((s, w) => s + Number(w.estimated_cost ?? 0), 0) })).filter((c) => c.total > 0);

  return (
    <div className="space-y-4">
      {status ? (
        <div className={`rounded-lg border px-3 py-2.5 text-sm ${status.ok ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>{status.text}</div>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ثبت ضایعات" description="مواد اولیه با کسر خودکار موجودی؛ محصولات فروشی فقط با ثبت هزینه." actions={<Trash2 className="h-4 w-4 text-muted" />} />
          <CardBody>
            <WasteForm ingredients={ingredients} products={products} />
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
            <p>• ضایعات «محصولات فروشی» (مثل غذا یا کیک باقی‌مانده) بدون کسر موجودی و با هزینه بهای تمام‌شده ثبت می‌شود.</p>
            <p>• برگشت موجودی لغو سفارش به‌صورت خودکار ثبت می‌شود.</p>
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title={`تاریخچه ضایعات (${formatNumber(waste.length)})`} />
        <SortableTable
          tableClassName="w-full min-w-[680px] text-sm"
          emptyMessage="ضایعاتی ثبت نشده است."
          columns={[
            { key: "date", label: "زمان" },
            { key: "name", label: "ماده" },
            { key: "category", label: "دسته" },
            { key: "qty", label: "مقدار" },
            { key: "cost", label: "هزینه" },
            { key: "reason", label: "دلیل" },
          ]}
          rows={waste.map((w) => ({
            key: w.id,
            sort: {
              date: w.occurred_at,
              name: targetName(w),
              category: CAT_LABEL[w.category] ?? w.category,
              qty: Number(w.quantity),
              cost: Number(w.estimated_cost),
              reason: w.reason,
            },
            cells: [
              <td key="date" className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(w.occurred_at, { style: "short" })}</td>,
              <td key="name" className="px-3 py-2.5">
                {targetName(w)}
                {w.product_id ? <span className="ms-1 rounded bg-warning-soft px-1.5 py-0.5 text-[10px] text-warning">محصول</span> : null}
              </td>,
              <td key="category" className="px-3 py-2.5 text-xs">{CAT_LABEL[w.category] ?? w.category}</td>,
              <td key="qty" className="px-3 py-2.5">{formatNumber(w.quantity, { fractionDigits: 3 })} {targetUnit(w)}</td>,
              <td key="cost" className="px-3 py-2.5">{formatToman(w.estimated_cost)}</td>,
              <td key="reason" className="px-3 py-2.5 text-xs text-muted">{w.reason}</td>,
            ],
          }))}
        />
      </Card>
    </div>
  );
}
