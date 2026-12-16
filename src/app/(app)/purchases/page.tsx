import { Suspense } from "react";
import { Loader2, Plus, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaffOrAdminPage } from "@/lib/auth/guards";
import { tehranTodayKey } from "@/lib/date/range";
import { formatJalali } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import { PurchaseForm } from "./purchase-form";
import { createSupplierAction, returnPurchaseItemAction, toggleSupplierAction } from "./actions";

export const metadata = { title: "خرید و تأمین‌کنندگان" };
const UNIT: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

export default function PurchasesPage({ searchParams }: PageProps<"/purchases">) {
  return (
    <>
      <PageHeader title="خرید و تأمین‌کنندگان" description="ثبت فاکتور خرید، اقلام، پرداخت و افزایش خودکار موجودی" />
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری…</div>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaffOrAdminPage();
  const params = await searchParams;
  const errorMsg = typeof params.error === "string" ? params.error : "";
  const ok = params.status === "created" || params.status === "supplier-created" || params.status === "supplier-updated" || params.status === "returned";
  const isAdmin = user.role === "admin";
  const db = isAdmin ? getAdminClient() : await getServerClient();

  const [ingsRes, supsRes, methodsRes, packsRes, purchasesRes] = await Promise.all([
    db.from("ingredients").select("id, name, unit, is_active").eq("is_active", true).order("name"),
    db.from("suppliers").select("id, name, is_active").order("name"),
    db.from("payment_methods").select("id, name, is_active").eq("is_active", true).order("sort_order"),
    db.from("ingredient_pack_sizes").select("id, ingredient_id, label, base_quantity"),
    db.from("purchases").select("id, supplier_id, purchase_date, invoice_no, grand_total, paid_amount, payment_method_id, created_by, created_at").order("created_at", { ascending: false }).limit(50),
  ]);
  if (purchasesRes.error) {
    return <Card><CardBody className="text-sm text-danger">خواندن خریدها ناموفق بود.</CardBody></Card>;
  }
  const ingredients = (ingsRes.data ?? []) as Array<{ id: string; name: string; unit: string; is_active: boolean }>;
  const suppliers = (supsRes.data ?? []) as Array<{ id: string; name: string; is_active: boolean }>;
  const methods = (methodsRes.data ?? []) as Array<{ id: string; name: string; is_active: boolean }>;
  const packs = (packsRes.data ?? []) as Array<{ id: string; ingredient_id: string; label: string; base_quantity: number }>;
  const purchases = (purchasesRes.data ?? []) as Array<{ id: string; supplier_id: string | null; purchase_date: string; invoice_no: string | null; grand_total: number; paid_amount: number; payment_method_id: string | null; created_by: string | null; created_at: string }>;
  const supMap = new Map(suppliers.map((s) => [s.id, s.name]));
  const methodMap = new Map(methods.map((m) => [m.id, m.name]));
  const payMethodNames = new Map<string, string>(methodMap);
  // نام روش‌های غیرفعال هم برای نمایش تاریخچه
  const allMethodsRes = isAdmin ? await getAdminClient().from("payment_methods").select("id, name") : null;
  for (const m of (allMethodsRes?.data ?? []) as Array<{ id: string; name: string }>) payMethodNames.set(m.id, m.name);
  const packMap: Record<string, Array<{ id: string; label: string; base_quantity: number }>> = {};
  for (const p of packs) (packMap[p.ingredient_id] ??= []).push({ id: p.id, label: p.label, base_quantity: p.base_quantity });
  const totalDebt = purchases.reduce((s, p) => s + Math.max(Number(p.grand_total) - Number(p.paid_amount), 0), 0);
  const returnable = isAdmin
    ? (((await db.from("purchase_items").select("id, purchase_id, ingredient_id, quantity, unit, unit_price, returned_quantity, total_price").order("created_at", { ascending: false }).limit(60)).data ?? []) as Array<{ id: string; purchase_id: string; ingredient_id: string; quantity: number; unit: string; unit_price: number; returned_quantity: number; total_price: number }>)
    : [];
  const purchaseById = new Map(purchases.map((p) => [p.id, p]));
  const ingName = new Map(ingredients.map((i) => [i.id, i.name]));

  return (
    <div className="space-y-4">
      {ok ? <div className="rounded-lg border border-success/20 bg-success-soft px-3 py-2.5 text-sm text-success">عملیات با موفقیت ثبت شد.</div> : null}
      {errorMsg ? <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-sm text-danger">{errorMsg}</div> : null}

      <Card>
        <CardHeader title="ثبت فاکتور خرید" description="ثبت خرید موجودی را افزایش می‌دهد و میانگین بهای مواد و بهای تمام‌شده محصولات را به‌روز می‌کند." actions={<Truck className="h-4 w-4 text-muted" />} />
        <CardBody>
          {ingredients.length === 0 ? <p className="text-sm text-muted">ابتدا مدیر باید ماده اولیه در بخش انبار ثبت کند.</p> : (
            <PurchaseForm
              ingredients={ingredients.map((i) => ({ id: i.id, name: i.name, extra: UNIT[i.unit] ?? i.unit, unit: i.unit }))}
              suppliers={suppliers.filter((s) => s.is_active).map((s) => ({ id: s.id, name: s.name }))}
              paymentMethods={methods.map((m) => ({ id: m.id, name: m.name }))}
              packSizesByIngredient={packMap}
              today={tehranTodayKey()}
            />
          )}
        </CardBody>
      </Card>

      {isAdmin ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="تأمین‌کننده جدید" />
            <CardBody>
              <form action={createSupplierAction} className="space-y-2">
                <input name="name" required placeholder="نام تأمین‌کننده" className={inputCls} />
                <input name="contactName" placeholder="نام رابط" className={inputCls} />
                <input name="phone" placeholder="تلفن" dir="ltr" className={inputCls} />
                <input name="address" placeholder="آدرس" className={inputCls} />
                <button className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover"><Plus className="h-4 w-4" /> افزودن تأمین‌کننده</button>
              </form>
            </CardBody>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader title={`تأمین‌کنندگان (${formatNumber(suppliers.length)})`} description="مدیریت فعال/غیرفعال بودن تأمین‌کننده‌ها" />
            <CardBody>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {suppliers.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="flex items-center gap-2">{s.name}{s.is_active ? <Badge tone="success">فعال</Badge> : <Badge tone="neutral">غیرفعال</Badge>}</span>
                    <form action={toggleSupplierAction}>
                      <input type="hidden" name="id" value={s.id} />
                      <button className="rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground">{s.is_active ? "غیرفعال‌سازی" : "فعال‌سازی"}</button>
                    </form>
                  </li>
                ))}
                {suppliers.length === 0 ? <li className="px-3 py-3 text-xs text-muted">تأمین‌کننده‌ای ثبت نشده است.</li> : null}
              </ul>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {isAdmin && returnable.some((it) => Number(it.quantity) - Number(it.returned_quantity ?? 0) > 0) ? (
        <Card>
          <CardHeader title="برگشت از خرید / اصلاح فاکتور" description="با برگشت کالا، موجودی و میانگین بهای ماده و بهای تمام‌شده محصولات به‌صورت خودکار اصلاح می‌شود." />
          <CardBody className="space-y-2">
            {returnable.filter((it) => Number(it.quantity) - Number(it.returned_quantity ?? 0) > 0).slice(0, 12).map((it) => {
              const remaining = Number(it.quantity) - Number(it.returned_quantity ?? 0);
              const p = purchaseById.get(it.purchase_id);
              return (
                <details key={it.id} className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
                  <summary className="flex cursor-pointer flex-wrap justify-between gap-2">
                    <span className="font-medium">{ingName.get(it.ingredient_id) ?? "ماده"} — {formatNumber(remaining)} {UNIT[it.unit] ?? it.unit} قابل برگشت</span>
                    <span className="text-muted">فاکتور {p?.invoice_no ?? "—"} · {p ? formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" }) : ""}</span>
                  </summary>
                  <form action={returnPurchaseItemAction} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="itemId" value={it.id} />
                    <label className="text-[11px]"><span className="mb-1 block">مقدار برگشتی ({UNIT[it.unit] ?? it.unit})</span><input name="quantity" dir="ltr" inputMode="decimal" defaultValue={remaining} className={inputCls} /></label>
                    <label className="min-w-[160px] flex-1 text-[11px]"><span className="mb-1 block">دلیل برگشت</span><input name="reason" required placeholder="مثلاً مرجوعی به تأمین‌کننده" className={inputCls} /></label>
                    <button className="rounded-lg border border-danger/30 bg-surface px-3 py-2 text-[11px] text-danger">ثبت برگشت</button>
                  </form>
                </details>
              );
            })}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title={isAdmin ? `تاریخچه خریدها (${formatNumber(purchases.length)})` : "خریدهای ثبت‌شده شما"} description={isAdmin ? `مانده قابل پرداخت به تأمین‌کنندگان (خریدهای اخیر): ${formatToman(totalDebt)}` : "خریدهای ثبت‌شده قطعی‌اند؛ اصلاح فقط توسط مدیر امکان‌پذیر است."} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2.5 text-start font-medium">تاریخ</th><th className="px-3 py-2.5 text-start font-medium">تأمین‌کننده</th><th className="px-3 py-2.5 text-start font-medium">فاکتور</th><th className="px-3 py-2.5 text-start font-medium">مبلغ نهایی</th><th className="px-3 py-2.5 text-start font-medium">پرداختی</th><th className="px-3 py-2.5 text-start font-medium">مانده</th><th className="px-3 py-2.5 text-start font-medium">روش</th></tr></thead>
            <tbody>
              {purchases.length === 0 ? <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">خریدی ثبت نشده است.</td></tr> : null}
              {purchases.map((p) => {
                const debt = Math.max(Number(p.grand_total) - Number(p.paid_amount), 0);
                return (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" })}</td>
                    <td className="px-3 py-2.5">{supMap.get(p.supplier_id ?? "") ?? "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted" dir="ltr">{p.invoice_no ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{formatToman(p.grand_total)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-muted">{formatToman(p.paid_amount)}</td>
                    <td className={`whitespace-nowrap px-3 py-2.5 ${debt > 0 ? "text-danger" : "text-success"}`}>{debt > 0 ? formatToman(debt) : "تسویه"}</td>
                    <td className="px-3 py-2.5 text-xs">{payMethodNames.get(p.payment_method_id ?? "") ?? "—"}</td>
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
