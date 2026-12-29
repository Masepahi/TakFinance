import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import { Loader2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireStaffOrAdminPage } from "@/lib/auth/guards";
import { formatJalali, formatTehranTime } from "@/lib/date/jalali";
import { tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import { rankTopSellers } from "@/lib/orders/top-sellers";
import { OrderForm, type OrderProduct, type TopSeller } from "./order-form";
import { addPaymentAction, cancelOrderAction, deleteOrderAction, removeOrderItemAction, updateDiscountAction, updateOrderDateAction } from "./actions";
import { ConfirmActionForm } from "@/components/ui/confirm-submit";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";

export const metadata = { title: "ثبت سفارش" };

const STATUS_LABEL: Record<string, { text: string; tone: BadgeTone }> = {
  open: { text: "باز", tone: "warning" },
  paid: { text: "پرداخت‌شده", tone: "success" },
  cancelled: { text: "لغو‌شده", tone: "danger" },
};
const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const TABLES = Array.from({ length: 20 }, (_, i) => String(i + 1));

export default function OrdersPage({ searchParams }: PageProps<"/orders">) {
  return (
    <>
      <PageHeader title="ثبت سفارش" description="صندوق فروش سریع: انتخاب محصول با یک کلیک، افزودنی‌ها، تخفیف و پرداخت" />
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
  const okStatus = typeof params.status === "string" ? params.status : "";
  const isAdmin = user.role === "admin";
  const db = isAdmin ? getAdminClient() : await getServerClient();

  let productsQuery = await db.from("products").select("id, name, price, category_id, is_active").eq("is_active", true).order("name");
  // سازگاری پیش از اعمال مهاجرت POS: اگر ستون category_id برای کارمند مجاز نباشد
  if (productsQuery.error) {
    productsQuery = (await db.from("products").select("id, name, price, is_active").eq("is_active", true).order("name")) as typeof productsQuery;
  }
  const [methodsRes, optionsRes, ordersRes, groupsRes, catsRes, profilesRes] = await Promise.all([
    db.from("payment_methods").select("id, name, code, is_active").eq("is_active", true).order("sort_order"),
    db.from("customization_options").select("id, group_id, name, price_delta, is_active").eq("is_active", true).order("sort_order"),
    // اقلام و پرداخت‌های هر سفارش همراه با خود سفارش (بدون N+1 و بدون دو کوئری جداگانه)
    db.from("orders").select("id, order_no, type, table_no, status, created_by, subtotal, discount_amount, discount_reason, total, note, placed_at, paid_at, order_items(id, order_id, product_name, quantity, unit_price, line_total, note), order_payments(order_id, method_id, amount)").order("placed_at", { ascending: false }).limit(40),
    db.from("customization_groups").select("id, product_id"),
    db.from("categories").select("id, name, is_active").eq("is_active", true).order("sort_order").order("name"),
    isAdmin ? db.from("profiles").select("id, full_name, role, is_active").eq("is_active", true).order("full_name") : Promise.resolve({ data: [] }),
  ]);
  if (ordersRes.error) return <Card><CardBody className="text-sm text-danger">خواندن سفارش‌ها ناموفق بود.</CardBody></Card>;

  const products = (productsQuery.data ?? []) as Array<{ id: string; name: string; price: number; category_id?: string | null }>;
  const methods = (methodsRes.data ?? []) as Array<{ id: string; name: string; code: string }>;
  const options = (optionsRes.data ?? []) as Array<{ id: string; group_id: string; name: string; price_delta: number }>;
  const groups = (groupsRes.data ?? []) as Array<{ id: string; product_id: string }>;
  const categories = ((catsRes.data ?? []) as Array<{ id: string; name: string }>);
  const groupProduct = new Map(groups.map((g) => [g.id, g.product_id]));
  const orderProducts: OrderProduct[] = products.map((p) => ({
    ...p,
    category_id: p.category_id ?? null,
    options: options.filter((o) => groupProduct.get(o.group_id) === p.id).map((o) => ({ id: o.id, name: o.name, price_delta: Number(o.price_delta) })),
  }));

  // پرفروش‌ها: ابتدا RPC بهینه (پس از اجرای مهاجرت)، در غیر این صورت محاسبه سبک از سفارش‌های پرداخت‌شده
  let topSellers: TopSeller[] = [];
  const activeProductNames = new Map(products.map((p) => [p.id, p.name]));
  const topRes = await db.rpc("get_top_selling_products", { p_limit: 8 });
  if (!topRes.error && Array.isArray(topRes.data)) {
    topSellers = (topRes.data as Array<{ product_id: string; name: string; quantity: number }>)
      .filter((t) => activeProductNames.has(t.product_id))
      .map((t) => ({ product_id: t.product_id, name: t.name, quantity: Number(t.quantity) }));
  } else {
    const paidOrders = await db.from("orders").select("id").eq("status", "paid").limit(400);
    const paidIds = ((paidOrders.data ?? []) as Array<{ id: string }>).map((o) => o.id);
    if (paidIds.length > 0) {
      const paidItems = await db.from("order_items").select("product_id, quantity").in("order_id", paidIds);
      topSellers = rankTopSellers(
        ((paidItems.data ?? []) as Array<{ product_id: string | null; quantity: number }>),
        activeProductNames,
        8,
      );
    }
  }

  const orders = (ordersRes.data ?? []) as Array<{
    id: string; order_no: string; type: string; table_no: string | null; status: string; created_by: string | null;
    subtotal: number; discount_amount: number; discount_reason: string | null; total: number; note: string | null;
    placed_at: string; paid_at: string | null;
    order_items: Array<{ id: string; order_id: string; product_name: string; quantity: number; unit_price: number; line_total: number | null; note: string | null }>;
    order_payments: Array<{ order_id: string; method_id: string; amount: number }>;
  }>;
  const items = orders.flatMap((o) => o.order_items ?? []);
  const pays = orders.flatMap((o) => o.order_payments ?? []);
  const staffRows = ((profilesRes.data ?? []) as Array<{ id: string; full_name: string; role: string; is_active: boolean }>);
  const profileName = new Map(staffRows.map((p) => [p.id, p.full_name || "کاربر"]));
  const methodName = new Map(methods.map((m) => [m.id, m.name]));

  const STATUS_TEXT: Record<string, string> = {
    created: "سفارش با موفقیت ثبت شد.",
    paid: "پرداخت سفارش ثبت شد.",
    cancelled: "سفارش لغو شد و موجودی مواد برگردانده شد.",
    "discount-updated": "تخفیف سفارش به‌روزرسانی شد.",
    updated: "سفارش به‌روزرسانی شد.",
    deleted: "سفارش حذف شد؛ موجودی مواد برگردانده شد.",
  };
  const notice = errorMsg
    ? { ok: false, text: errorMsg }
    : okStatus
      ? { ok: true, text: STATUS_TEXT[okStatus] ?? "عملیات با موفقیت انجام شد." }
      : null;

  return (
    <div className="space-y-4">
      {notice ? <div className={`rounded-lg border px-3 py-2.5 text-sm ${notice.ok ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>{notice.text}</div> : null}

      <Card>
        <CardHeader title="صندوق فروش" description="روی دکمه محصولات کلیک کنید تا به سبد اضافه شود؛ ثبت نهایی موجودی مواد را کسر و مبالغ را به‌صورت قطعی ثبت می‌کند." />
        <CardBody>
          {orderProducts.length === 0 ? <p className="text-sm text-muted">هنوز محصول فعالی ثبت نشده است.</p> : (
            <OrderForm
              products={orderProducts}
              categories={categories.map((c) => ({ id: c.id, name: c.name }))}
              methods={methods.map((m) => ({ id: m.id, name: m.name, code: m.code }))}
              tables={TABLES}
              topSellers={topSellers}
              today={tehranTodayKey()}
            />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={isAdmin ? `سفارش‌های اخیر (${formatNumber(orders.length)})` : "سفارش‌های شما"} description="جزئیات، پرداخت سفارش باز، لغو و ویرایش تخفیف" />
        <CardBody className="space-y-2">
          {orders.length === 0 ? <p className="text-sm text-muted">سفارشی ثبت نشده است.</p> : null}
          {orders.map((o) => {
            const oItems = items.filter((i) => i.order_id === o.id);
            const oPays = pays.filter((p) => p.order_id === o.id);
            const meta = STATUS_LABEL[o.status] ?? { text: o.status, tone: "neutral" as BadgeTone };
            const remaining = Math.max(Number(o.total) - oPays.reduce((s, p) => s + Number(p.amount), 0), 0);
            return (
              <details key={o.id} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold" dir="ltr">{o.order_no}</span>
                    <Badge tone={meta.tone}>{meta.text}</Badge>
                    <span className="text-xs text-muted">{o.type === "dine_in" ? `حضوری${o.table_no ? ` · میز ${o.table_no}` : ""}` : "بیرون‌بر"}</span>
                    {isAdmin && o.created_by ? <span className="text-xs text-muted">ثبت: {profileName.get(o.created_by) ?? "—"}</span> : null}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>{formatJalali(o.placed_at, { style: "short" })} {formatTehranTime(o.placed_at)}</span>
                    <span className="font-semibold text-foreground">{formatToman(o.total)}</span>
                  </span>
                </summary>
                <div className="mt-2 space-y-2 border-t border-border pt-2 text-xs">
                  <ul className="space-y-1">
                    {oItems.map((it) => (
                      <li key={it.id} className="flex items-center justify-between gap-2">
                        <span>{it.product_name} × {formatNumber(it.quantity)}{it.note ? ` (${it.note})` : ""}</span>
                        <span className="flex items-center gap-2">
                          <span>{formatToman(it.line_total ?? it.quantity * it.unit_price)}</span>
                          {isAdmin && o.status !== "cancelled" ? (
                            <ConfirmActionForm
                              action={removeOrderItemAction}
                              confirmMessage={`قلم «${it.product_name}» × ${formatNumber(it.quantity)} از این سفارش حذف شود؟\n\nموجودی مواد آن به انبار برمی‌گردد و مبلغ سفارش کم می‌شود؛ اگر سفارش کامل پرداخت شده باشد، مازاد پرداختی به‌صورت خودکار از آخرین پرداخت‌ها کسر و در Audit ثبت می‌شود.`}
                              fields={{ orderId: o.id, itemId: it.id, reason: "حذف قلم از سفارش توسط مدیر" }}
                              buttonClassName="rounded border border-danger/40 px-2 py-0.5 text-[11px] text-danger hover:bg-danger-soft"
                            >
                              حذف قلم
                            </ConfirmActionForm>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {oPays.length > 0 ? <p className="text-muted">پرداخت‌ها: {oPays.map((p) => `${methodName.get(p.method_id) ?? "روش"} ${formatNumber(p.amount)} تومان`).join(" · ")}</p> : null}
                  {o.note ? <p className="text-muted">یادداشت: {o.note}</p> : null}
                  {Number(o.discount_amount) > 0 ? <p className="text-muted">تخفیف: {formatToman(o.discount_amount)}{o.discount_reason ? ` — ${o.discount_reason}` : ""}</p> : null}
                  {o.status === "open" ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <form action={addPaymentAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2">
                        <input type="hidden" name="orderId" value={o.id} />
                        <input type="hidden" name="clientToken" value={randomUUID()} />
                        <label className="text-[11px]"><span className="mb-1 block">روش پرداخت</span>
                          <select name="methodId" className={inputCls}>{methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                        </label>
                        <label className="text-[11px]"><span className="mb-1 block">مبلغ (مانده: {formatNumber(remaining)})</span>
                          <input name="amount" dir="ltr" inputMode="decimal" defaultValue={remaining} className={inputCls} />
                        </label>
                        <SubmitButton pendingText="در حال ثبت…" className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover">ثبت پرداخت</SubmitButton>
                      </form>
                      {isAdmin ? (
                        <form action={updateDiscountAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2">
                          <input type="hidden" name="orderId" value={o.id} />
                          <label className="text-[11px]"><span className="mb-1 block">تخفیف جدید</span><input name="discountAmount" dir="ltr" inputMode="decimal" defaultValue={o.discount_amount} className={inputCls} /></label>
                          <label className="text-[11px]"><span className="mb-1 block">دلیل</span><input name="discountReason" className={inputCls} /></label>
                          <SubmitButton pendingText="در حال ذخیره…" className="rounded-lg border border-border bg-surface px-3 py-2 text-xs">ذخیره تخفیف</SubmitButton>
                        </form>
                      ) : null}
                    </div>
                  ) : null}
                  {o.status !== "cancelled" && (isAdmin || o.status === "open") ? (
                    <form action={cancelOrderAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-danger/20 bg-danger-soft/40 p-2">
                      <input type="hidden" name="orderId" value={o.id} />
                      <label className="min-w-[180px] flex-1 text-[11px]"><span className="mb-1 block">دلیل لغو (برگشت خودکار موجودی)</span><input name="reason" required className={inputCls} /></label>
                      <SubmitButton pendingText="در حال لغو…" className="rounded-lg border border-danger/30 bg-surface px-3 py-2 text-xs text-danger">لغو سفارش</SubmitButton>
                    </form>
                  ) : null}
                  {isAdmin ? (
                    <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2">
                      {o.status !== "cancelled" ? (
                        <form action={updateOrderDateAction} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="orderId" value={o.id} />
                          <JalaliDateInput
                            name="placedDate"
                            defaultValue={tehranTodayKey(new Date(o.placed_at))}
                            label="تاریخ سفارش"
                          />
                          <SubmitButton pendingText="در حال ذخیره…" className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover">ذخیره تاریخ</SubmitButton>
                        </form>
                      ) : (
                        <p className="text-[11px] text-muted">سفارش لغو شده؛ فقط حذف کامل امکان‌پذیر است.</p>
                      )}
                      <ConfirmActionForm
                        action={deleteOrderAction}
                        confirmMessage={`سفارش ${o.order_no} کامل حذف شود؟\n\nموجودی مواد (مگر لغو‌شده) به انبار برمی‌گردد، پرداخت‌ها حذف و ماجرا در Audit ثبت می‌شود. این عملیات برگشت‌پذیر نیست.`}
                        fields={{ orderId: o.id, reason: "حذف سفارش توسط مدیر" }}
                        buttonClassName="rounded-lg border border-danger/40 bg-surface px-3 py-2 text-xs font-medium text-danger hover:bg-danger-soft"
                      >
                        حذف سفارش
                      </ConfirmActionForm>
                    </div>
                  ) : null}
                </div>
              </details>
            );
          })}
        </CardBody>
      </Card>
    </div>
  );
}
