import { Suspense } from "react";
import { Truck } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireStaffOrAdminPage } from "@/lib/auth/guards";
import { tehranTodayKey } from "@/lib/date/range";
import { formatJalali } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { isUuid } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import type { BaseUnit } from "@/lib/purchases/convert";
import { PurchaseForm } from "./purchase-form";
import { PurchaseRowActions, ReturnableItemRow, ReturnedItemRow } from "./purchase-rows";

export const metadata = { title: "خرید" };

export default function PurchasesPage({ searchParams }: PageProps<"/purchases">) {
  return (
    <>
      <PageHeader title="خرید" />
      <Suspense fallback={<SuspenseLoader />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // پشتیبانی از لینک «خرید این ماده» از صفحه انبار: ?add=<ingredientId>
  const params = await searchParams;
  const addRaw = typeof params.add === "string" ? params.add : undefined;
  const presetIngredientId = addRaw && isUuid(addRaw) ? addRaw : undefined;
  const user = await requireStaffOrAdminPage();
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
              presetIngredientId={presetIngredientId}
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
                <ReturnableItemRow
                  key={it.id}
                  itemId={it.id}
                  ingredientName={ingName.get(it.ingredient_id) ?? "ماده"}
                  unit={it.unit}
                  quantity={Number(it.quantity)}
                  remaining={remaining}
                  unitPrice={Number(it.unit_price)}
                  invoiceNo={p?.invoice_no ?? null}
                  invoiceDate={p ? formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" }) : ""}
                />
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
                <ReturnedItemRow
                  key={`ret-${it.id}`}
                  itemId={it.id}
                  ingredientName={ingName.get(it.ingredient_id) ?? "ماده"}
                  unit={it.unit}
                  returned={returned}
                  returnedTotal={returned * Number(it.unit_price)}
                  itemTotal={Number(it.quantity) * Number(it.unit_price)}
                  invoiceNo={p?.invoice_no ?? null}
                />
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
                        <PurchaseRowActions
                          purchase={{
                            id: p.id,
                            purchaseDate: p.purchase_date,
                            invoiceNo: p.invoice_no,
                            note: p.note,
                            paidAmount: p.paid_amount,
                            paymentMethodId: p.payment_method_id,
                          }}
                          methods={methods.map((m) => ({ id: m.id, name: m.name }))}
                          invoiceLabel={formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" })}
                          amountLabel={formatToman(p.grand_total)}
                        />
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
