import { randomUUID } from "node:crypto";
import { cache } from "react";
import { OrderRow } from "@/app/(app)/orders/order-row";
import { getCurrentUser } from "@/lib/auth/session";
import { formatNumber } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";

/** تعداد سفارش‌های نمایش‌داده‌شده — همان پنجره قبلی صفحه سفارش‌ها (۴۰) */
const RECENT_LIMIT = 40;

interface RecentOrderRow {
  id: string;
  type: string;
  table_no: string | null;
  status: string;
  discount_amount: number;
  discount_reason: string | null;
  total: number;
  note: string | null;
  placed_at: string;
  order_items: Array<{
    id: string;
    order_id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    line_total: number | null;
    note: string | null;
  }>;
  order_payments: Array<{ order_id: string; method_id: string; amount: number }>;
}

/**
 * بارگذاری سفارش‌های اخیر — داخل `cache()` تا در یک درخواست فقط یک بار اجرا
 * شود؛ چون همین المنت هم به Sidebar دسکتاپ و هم به کشوی موبایل پاس داده می‌شود
 * (دو بار رندر سرور = دو کوئری بی‌دلیل بدون کش).
 */
const loadRecentOrders = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return null;

  // همان قواعد دسترسی صفحه سفارش‌ها: مدیر بدون RLS، کارمند با RLS
  const db = user.role === "admin" ? getAdminClient() : await getServerClient();
  const [ordersRes, methodsRes] = await Promise.all([
    // اقلام و پرداخت‌های هر سفارش همراه خود سفارش (بدون N+1)
    db.from("orders")
      .select("id, type, table_no, status, discount_amount, discount_reason, total, note, placed_at, order_items(id, order_id, product_name, quantity, unit_price, line_total, note), order_payments(order_id, method_id, amount)")
      .order("placed_at", { ascending: false })
      .limit(RECENT_LIMIT),
    db.from("payment_methods").select("id, name, code, is_active").eq("is_active", true).order("sort_order"),
  ]);

  if (ordersRes.error) {
    return { orders: [] as RecentOrderRow[], methods: [] as Array<{ id: string; name: string; code: string }>, isAdmin: user.role === "admin", failed: true };
  }

  return {
    orders: (ordersRes.data ?? []) as RecentOrderRow[],
    methods: ((methodsRes.data ?? []) as Array<{ id: string; name: string; code: string }>).map((m) => ({ id: m.id, name: m.name, code: m.code })),
    isAdmin: user.role === "admin",
    failed: false,
  };
});

/**
 * بخش «سفارش‌های اخیر» زیر منوی کناری (دسکتاپ) و داخل کشوی موبایل.
 * کامپوننت سمت سرور؛ بعد از هر عملیات سفارش، `revalidatePath` در اکشن‌ها
 * باعث تازه‌شدن همین بخش می‌شود.
 */
export async function RecentOrdersSection() {
  const data = await loadRecentOrders();
  if (!data) return null;

  if (data.failed) {
    return (
      <div className="px-1 py-2 text-[11px] text-muted">بارگذاری سفارش‌های اخیر ناموفق بود.</div>
    );
  }

  return (
    <section aria-label="سفارش‌های اخیر" className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-xs font-semibold text-muted">سفارش‌های اخیر</span>
        <span className="text-[11px] text-muted">{formatNumber(data.orders.length)}</span>
      </div>
      {data.orders.length === 0 ? (
        <p className="px-1 text-[11px] text-muted">سفارشی ثبت نشده است.</p>
      ) : (
        <div className="space-y-2">
          {data.orders.map((o) => (
            <OrderRow
              key={o.id}
              isAdmin={data.isAdmin}
              initialPaymentToken={randomUUID()}
              methods={data.methods}
              order={{
                id: o.id,
                type: o.type,
                tableNo: o.table_no,
                status: o.status,
                total: Number(o.total),
                discountAmount: Number(o.discount_amount),
                discountReason: o.discount_reason,
                note: o.note,
                placedAt: o.placed_at,
                items: (o.order_items ?? []).map((it) => ({
                  id: it.id,
                  productName: it.product_name,
                  quantity: it.quantity,
                  unitPrice: it.unit_price,
                  lineTotal: it.line_total,
                  note: it.note,
                })),
                payments: (o.order_payments ?? []).map((p) => ({ methodId: p.method_id, amount: p.amount })),
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}
