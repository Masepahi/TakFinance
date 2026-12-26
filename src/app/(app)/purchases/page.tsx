import { Suspense } from "react";
import { Loader2, Truck } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmActionForm } from "@/components/ui/confirm-submit";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { PageHeader } from "@/components/ui/page-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireStaffOrAdminPage } from "@/lib/auth/guards";
import { tehranTodayKey } from "@/lib/date/range";
import { formatJalali } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import type { BaseUnit } from "@/lib/purchases/convert";
import { PurchaseForm } from "./purchase-form";
import { deletePurchaseAction, returnPurchaseItemAction, updatePurchaseDetailsAction, updatePurchaseReturnAction, deletePurchaseReturnAction } from "./actions";

export const metadata = { title: "خرید" };
const UNIT: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnTiny = "rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

const STATUS_MESSAGES: Record<string, string> = {
  created: "خرید ثبت شد؛ موجودی و میانگین بهای مواد به‌روزرسانی شد.",
  returned: "برگشت از خرید ثبت شد؛ موجودی و میانگین بها اصلاح گردید.",
  updated: "مشخصات فاکتور خرید ویرایش شد.",
  deleted: "خرید حذف شد؛ باقیمانده موجودی برگردانده و در Audit ثبت گردید.",
  "return-updated": "مقدار برگشت اصلاح شد؛ موجودی و میانگین بهای مواد به‌روزرسانی شد.",
  "return-deleted": "برگشت لغو شد؛ کالا به موجودی برگشت و مبلغ فاکتور اصلاح گردید.",
};

export default function PurchasesPage({ searchParams }: PageProps<"/purchases">) {
  return (
    <>
      <PageHeader title="خرید" description="ثبت سریع فاکتور خرید، افزایش خودکار موجودی و به‌روزرسانی بهای مواد" />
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
  const statusKey = typeof params.status === "string" ? params.status : "";
  const okText = STATUS_MESSAGES[statusKey];
  const isAdmin = user.role === "admin";
  const db = isAdmin ? getAdminClient() : await getServerClient();

  // واکشی اقلام انباری؛ در نسخه قبل از مهاجرت دسته‌بندی، بدون ستون category هم کار می‌کند
  let ingredientRaw: unknown[] | null = null;
  if (isAdmin) {
    const full = await db.from("ingredients").select("id, name, unit, average_cost, category, is_active").eq("is_active", true).order("name");
    if (!full.error) {
      ingredientRaw = full.data;
    } else {
      const fallback = await db.from("ingredients").select("id, name, unit, average_cost, is_active").eq("is_active", true).order("name");
      ingredientRaw = fallback.data;
    }
  } else {
    const full = await db.from("ingredients").select("id, name, unit, category, is_active").eq("is_active", true).order("name");
    if (!full.error) {
      ingredientRaw = full.data;
    } else {
      const fallback = await db.from("ingredients").select("id, name, unit, is_active").eq("is_active", true).order("name");
      ingredientRaw = fallback.data;
    }
  }
  const [methodsRes, packsRes, purchasesRes, suppliersRes] = await Promise.all([
    db.from("payment_methods").select("id, name, is_active").eq("is_active", true).order("sort_order"),
    db.from("ingredient_pack_sizes").select("id, ingredient_id, label, base_quantity"),
    db.from("purchases").select("id, supplier_id, purchase_date, invoice_no, note, grand_total, paid_amount, payment_method_id, created_by, created_at").order("created_at", { ascending: false }).limit(50),
    // فقط برای نمایش نام تأمین‌کننده در خریدهای تاریخی؛ هیچ مدیریت/انتخابی در UI نیست
    db.from("suppliers").select("id, name").order("name"),
  ]);
  if (purchasesRes.error) {
    return <Card><CardBody className="text-sm text-danger">خواندن خریدها ناموفق بود.</CardBody></Card>;
  }
  const ingredients = (ingredientRaw ?? []) as Array<{ id: string; name: string; unit: string; average_cost?: number | null; category?: string | null; is_active: boolean }>;
  const methods = (methodsRes.data ?? []) as Array<{ id: string; name: string; is_active: boolean }>;
  const packs = (packsRes.data ?? []) as Array<{ id: string; ingredient_id: string; label: string; base_quantity: number }>;
  const purchases = (purchasesRes.data ?? []) as Array<{ id: string; supplier_id: string | null; purchase_date: string; invoice_no: string | null; note: string | null; grand_total: number; paid_amount: number; payment_method_id: string | null; created_by: string | null; created_at: string }>;
  const suppliers = ((suppliersRes.data ?? []) as unknown) as Array<{ id: string; name: string }>;
  const supMap = new Map(suppliers.map((s) => [s.id, s.name]));
  const methodMap = new Map(methods.map((m) => [m.id, m.name]));
  const payMethodNames = new Map<string, string>(methodMap);
  // نام روش‌های غیرفعال هم برای نمایش تاریخچه
  const allMethodsRes = isAdmin ? await getAdminClient().from("payment_methods").select("id, name") : null;
  for (const m of (allMethodsRes?.data ?? []) as Array<{ id: string; name: string }>) payMethodNames.set(m.id, m.name);
  const packMap: Record<string, Array<{ id: string; label: string; base_quantity: number }>> = {};
  for (const p of packs) (packMap[p.ingredient_id] ??= []).push({ id: p.id, label: p.label, base_quantity: p.base_quantity });
  const totalDebt = purchases.reduce((s, p) => s + Math.max(Number(p.grand_total) - Number(p.paid_amount), 0), 0);
  const recentItems = isAdmin
    ? (((await db.from("purchase_items").select("id, purchase_id, ingredient_id, quantity, unit, unit_price, returned_quantity, total_price").order("created_at", { ascending: false }).limit(120)).data ?? []) as Array<{ id: string; purchase_id: string; ingredient_id: string; quantity: number; unit: string; unit_price: number; returned_quantity: number; total_price: number }>)
    : [];
  const returnable = recentItems.filter((it) => Number(it.quantity) - Number(it.returned_quantity ?? 0) > 0);
  const returnedItems = recentItems.filter((it) => Number(it.returned_quantity ?? 0) > 0);
  const purchaseById = new Map(purchases.map((p) => [p.id, p]));
  const ingName = new Map(ingredients.map((i) => [i.id, i.name]));

  return (
    <div className="space-y-4">
      {okText ? <div className="rounded-lg border border-success/20 bg-success-soft px-3 py-2.5 text-sm text-success">{okText}</div> : null}
      {errorMsg ? <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-sm text-danger">{errorMsg}</div> : null}

      <Card>
        <CardHeader title="ثبت فاکتور خرید" description="ثبت خرید موجودی را افزایش می‌دهد و میانگین بهای مواد و بهای تمام‌شده محصولات را به‌روز می‌کند." actions={<Truck className="h-4 w-4 text-muted" />} />
        <CardBody>
          {ingredients.length === 0 ? <p className="text-sm text-muted">ابتدا مدیر باید ماده اولیه در بخش انبار ثبت کند.</p> : (
            <PurchaseForm
              ingredients={ingredients.map((i) => ({
                id: i.id,
                name: i.name,
                unit: i.unit as BaseUnit,
                category: i.category || "عمومی",
                averageCost: Number(i.average_cost ?? 0),
              }))}
              paymentMethods={methods.map((m) => ({ id: m.id, name: m.name }))}
              packSizesByIngredient={packMap}
              today={tehranTodayKey()}
            />
          )}
        </CardBody>
      </Card>

      {returnable.length > 0 ? (
        <Card>
          <CardHeader title="برگشت از خرید / اصلاح فاکتور" description="با برگشت کالا، موجودی و میانگین بهای ماده و بهای تمام‌شده محصولات به‌صورت خودکار اصلاح می‌شود." />
          <CardBody className="space-y-2">
            {returnable.slice(0, 12).map((it) => {
              const remaining = Number(it.quantity) - Number(it.returned_quantity ?? 0);
              const p = purchaseById.get(it.purchase_id);
              return (
                <details key={it.id} className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
                  <summary className="flex cursor-pointer flex-wrap justify-between gap-2">
                    <span className="font-medium">{ingName.get(it.ingredient_id) ?? "ماده"} — {formatNumber(remaining)} {UNIT[it.unit] ?? it.unit} قابل برگشت</span>
                    <span className="text-muted">مبلغ خرید: {formatToman(Number(it.quantity) * Number(it.unit_price))} ({formatToman(Number(it.unit_price))} هر {UNIT[it.unit] ?? it.unit}) · فاکتور {p?.invoice_no ?? "—"} · {p ? formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" }) : ""}</span>
                  </summary>
                  <form action={returnPurchaseItemAction} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="itemId" value={it.id} />
                    <label className="text-[11px]"><span className="mb-1 block">مقدار برگشتی ({UNIT[it.unit] ?? it.unit})</span><input name="quantity" dir="ltr" inputMode="decimal" defaultValue={remaining} className={inputCls} /></label>
                    <label className="min-w-[160px] flex-1 text-[11px]"><span className="mb-1 block">دلیل برگشت</span><input name="reason" required placeholder="مثلاً مرجوعی به تأمین‌کننده" className={inputCls} /></label>
                    <SubmitButton pendingText="در حال ثبت…" className="rounded-lg border border-danger/30 bg-surface px-3 py-2 text-[11px] text-danger">ثبت برگشت</SubmitButton>
                  </form>
                </details>
              );
            })}
          </CardBody>
        </Card>
      ) : null}

      {returnedItems.length > 0 ? (
        <Card>
          <CardHeader
            title={`برگشت‌های ثبت‌شده (${formatNumber(returnedItems.length)})`}
            description="اگر برگشتی را اشتباه ثبت کرده‌اید مقدار آن را اصلاح یا کاملاً لغو کنید؛ موجودی، میانگین بهای مواد و مبلغ فاکتور خودکار اصلاح می‌شود."
          />
          <CardBody className="space-y-2">
            {returnedItems.slice(0, 12).map((it) => {
              const returned = Number(it.returned_quantity ?? 0);
              const p = purchaseById.get(it.purchase_id);
              return (
                <details key={`ret-${it.id}`} className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
                  <summary className="flex cursor-pointer flex-wrap justify-between gap-2">
                    <span className="font-medium">
                      {ingName.get(it.ingredient_id) ?? "ماده"} — {formatNumber(returned)} {UNIT[it.unit] ?? it.unit} برگشت شد
                      <span className="ms-2 text-muted">مبلغ برگشت: {formatToman(returned * Number(it.unit_price))}</span>
                    </span>
                    <span className="text-muted">مبلغ خرید قلم: {formatToman(Number(it.quantity) * Number(it.unit_price))} · فاکتور {p?.invoice_no ?? "—"}</span>
                  </summary>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <form action={updatePurchaseReturnAction} className="space-y-2 rounded-lg border border-border bg-background p-2.5">
                      <input type="hidden" name="itemId" value={it.id} />
                      <label className="block"><span className="mb-1 block font-medium">مقدار برگشت (مجموع نهایی)</span>
                        <input name="quantity" dir="ltr" inputMode="decimal" defaultValue={returned} required className={inputCls} />
                      </label>
                      <label className="block"><span className="mb-1 block font-medium">دلیل اصلاح</span>
                        <input name="reason" required placeholder="مثلاً اشتباه در ثبت مقدار" className={inputCls} />
                      </label>
                      <SubmitButton pendingText="در حال ذخیره…" className={btnTiny}>ذخیره اصلاح برگشت</SubmitButton>
                    </form>
                    <div className="space-y-1.5 rounded-lg border border-border bg-background p-2.5">
                      <p className="text-[11px] leading-5 text-muted">
                        کم کردن مقدار = بازگشت بخشی از کالا به فاکتور و موجودی؛ بیشتر کردن = برگشت بیشتر. «لغو برگشت» کل برگشت این قلم را برمی‌گرداند.
                      </p>
                      <ConfirmActionForm
                        action={deletePurchaseReturnAction}
                        confirmMessage={`کل برگشت ${formatNumber(returned)} ${UNIT[it.unit] ?? it.unit} از «${ingName.get(it.ingredient_id) ?? "این قلم"}» لغو شود؟\n\nکالا به موجودی انبار برمی‌گردد، میانگین بهای ماده و مبلغ فاکتور خرید اصلاح و ماجرا در Audit ثبت می‌شود.`}
                        fields={{ itemId: it.id, reason: "انصراف کامل برگشت توسط مدیر" }}
                        buttonClassName="rounded-md border border-danger/40 bg-surface px-2.5 py-1.5 text-[11px] font-medium text-danger hover:bg-danger-soft"
                      >
                        لغو برگشت
                      </ConfirmActionForm>
                    </div>
                  </div>
                </details>
              );
            })}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title={isAdmin ? `تاریخچه خریدها (${formatNumber(purchases.length)})` : "خریدهای ثبت‌شده شما"} description={isAdmin ? `مانده پرداخت خریدها (خریدهای اخیر): ${formatToman(totalDebt)}` : "خریدهای ثبت‌شده قطعی‌اند؛ اصلاح فقط توسط مدیر امکان‌پذیر است."} />
        <SortableTable
          tableClassName="w-full min-w-[980px] text-sm"
          rowClassName="border-b border-border align-top last:border-0"
          emptyMessage="خریدی ثبت نشده است."
          columns={[
            { key: "date", label: "تاریخ" },
            { key: "supplier", label: "تأمین‌کننده" },
            { key: "invoice", label: "فاکتور" },
            { key: "total", label: "مبلغ نهایی" },
            { key: "paid", label: "پرداختی" },
            { key: "debt", label: "مانده" },
            { key: "method", label: "روش" },
            ...(isAdmin ? [{ key: "actions", label: "عملیات", noSort: true }] : []),
          ]}
          rows={purchases.map((p) => {
            const debt = Math.max(Number(p.grand_total) - Number(p.paid_amount), 0);
            const fullyReturned = Number(p.grand_total) === 0 && Number(p.paid_amount) > 0;
            return {
              key: p.id,
              sort: {
                date: p.purchase_date,
                supplier: supMap.get(p.supplier_id ?? "") ?? "",
                invoice: p.invoice_no ?? "",
                total: Number(p.grand_total),
                paid: Number(p.paid_amount),
                debt,
                method: payMethodNames.get(p.payment_method_id ?? "") ?? "",
              },
              cells: [
                <td key="date" className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" })}</td>,
                <td key="supplier" className="px-3 py-2.5">{supMap.get(p.supplier_id ?? "") ?? "—"}</td>,
                <td key="invoice" className="px-3 py-2.5 text-xs text-muted" dir="ltr">{p.invoice_no ?? "—"}</td>,
                <td key="total" className="whitespace-nowrap px-3 py-2.5">
                  {formatToman(p.grand_total)}
                  {fullyReturned ? <span className="block text-[10px] text-muted">(پس از برگشت کامل)</span> : null}
                </td>,
                <td key="paid" className="whitespace-nowrap px-3 py-2.5 text-muted">{formatToman(p.paid_amount)}</td>,
                <td key="debt" className={`whitespace-nowrap px-3 py-2.5 ${debt > 0 ? "text-danger" : "text-success"}`}>{debt > 0 ? formatToman(debt) : "تسویه"}</td>,
                <td key="method" className="px-3 py-2.5 text-xs">{payMethodNames.get(p.payment_method_id ?? "") ?? "—"}</td>,
                ...(isAdmin
                  ? [
                      <td key="actions" className="px-3 py-2.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <details>
                            <summary className="cursor-pointer text-[11px] text-primary">ویرایش مشخصات</summary>
                            <form action={updatePurchaseDetailsAction} className="mt-2 w-72 space-y-2 rounded-lg border border-border bg-background p-3 text-[11px]">
                              <input type="hidden" name="purchaseId" value={p.id} />
                              <div className="block"><span className="mb-1 block font-medium">تاریخ خرید</span>
                                <JalaliDateInput name="purchaseDate" defaultValue={p.purchase_date} label="" />
                              </div>
                              <label className="block"><span className="mb-1 block font-medium">شماره فاکتور</span>
                                <input name="invoiceNo" defaultValue={p.invoice_no ?? ""} maxLength={60} className={inputCls} />
                              </label>
                              <label className="block"><span className="mb-1 block font-medium">یادداشت</span>
                                <input name="note" defaultValue={p.note ?? ""} maxLength={300} className={inputCls} />
                              </label>
                              <div className="grid grid-cols-2 gap-2">
                                <label className="block"><span className="mb-1 block font-medium">مبلغ پرداختی</span>
                                  <input name="paidAmount" defaultValue={p.paid_amount} dir="ltr" inputMode="decimal" className={inputCls} />
                                </label>
                                <label className="block"><span className="mb-1 block font-medium">روش پرداخت</span>
                                  <select name="paymentMethodId" defaultValue={p.payment_method_id ?? ""} className={inputCls}>
                                    <option value="">بدون پرداخت</option>
                                    {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                                  </select>
                                </label>
                              </div>
                              <SubmitButton pendingText="در حال ذخیره…" className={btnTiny}>ذخیره مشخصات</SubmitButton>
                            </form>
                          </details>
                          <ConfirmActionForm
                            action={deletePurchaseAction}
                            confirmMessage={`خرید «${p.invoice_no ?? formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" })}» به مبلغ ${formatToman(p.grand_total)} حذف شود؟\n\nباقیمانده اقلام از موجودی انبار کسر و میانگین بهای مواد اصلاح می‌شود. این عملیات با تأیید نهایی انجام و در Audit ثبت می‌شود.`}
                            fields={{ purchaseId: p.id, reason: "حذف از تاریخچه توسط مدیر" }}
                            buttonClassName="rounded-md border border-danger/40 bg-surface px-2 py-1 text-[11px] text-danger hover:bg-danger-soft"
                          >
                            حذف
                          </ConfirmActionForm>
                        </div>
                      </td>,
                    ]
                  : []),
              ],
            };
          })}
        />
      </Card>
    </div>
  );
}
