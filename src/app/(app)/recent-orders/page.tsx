import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import { OrderRow } from "@/app/(app)/orders/order-row";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { PageHeader } from "@/components/ui/page-header";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireStaffOrAdminPage } from "@/lib/auth/guards";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";

export const metadata = { title: "سفارش‌های اخیر" };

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
  order_payments: Array<{ id: string; order_id: string; method_id: string; amount: number }>;
}

export default function RecentOrdersPage() {
  return (
    <>
      <PageHeader title="سفارش‌های اخیر" />
      <Suspense fallback={<SuspenseLoader />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const user = await requireStaffOrAdminPage();
  const isAdmin = user.role === "admin";

  // همان قواعد دسترسی صفحه سفارش‌ها: مدیر بدون RLS، کارمند با RLS
  const db = isAdmin ? getAdminClient() : await getServerClient();
  const [ordersRes, methodsRes, productsRes] = await Promise.all([
    // اقلام و پرداخت‌های هر سفارش همراه خود سفارش (بدون N+1) — شناسه پرداخت برای ویرایش
    db.from("orders")
      .select("id, type, table_no, status, discount_amount, discount_reason, total, note, placed_at, order_items(id, order_id, product_name, quantity, unit_price, line_total, note), order_payments(id, order_id, method_id, amount)")
      .order("placed_at", { ascending: false })
      .limit(RECENT_LIMIT),
    db.from("payment_methods").select("id, name, code, is_active").eq("is_active", true).order("sort_order"),
    // فهرست محصولات برای پیکر «افزودن قلم» (فقط مدیر)
    isAdmin
      ? db.from("products").select("id, name, price, is_active").is("deleted_at", null).order("name")
      : Promise.resolve({ data: [] }),
  ]);

  if (ordersRes.error) {
    return (
      <Card><CardBody className="text-sm text-danger">خواندن سفارش‌ها ناموفق بود.</CardBody></Card>
    );
  }

  const orders = (ordersRes.data ?? []) as RecentOrderRow[];
  const methods = ((methodsRes.data ?? []) as Array<{ id: string; name: string; code: string }>).map((m) => ({ id: m.id, name: m.name, code: m.code }));

  const paidOrders = orders.filter((o) => o.status === "paid");
  const paidTotal = paidOrders.reduce((s, o) => s + Number(o.total), 0);
  const pendingCount = orders.filter((o) => o.status !== "paid" && o.status !== "canceled").length;

  const products = ((productsRes.data ?? []) as Array<{ id: string; name: string; price: number; is_active: boolean }>)
    .filter((p) => p.is_active || isAdmin);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label={`سفارش‌های اخیر (${formatNumber(orders.length)})`} value={`${formatNumber(pendingCount)} باز`} sub="سفارش‌های در انتظار پرداخت" tone={pendingCount > 0 ? "warning" : "neutral"} />
        <KpiCard label="جمع پرداخت‌شده" value={formatToman(paidTotal)} sub={`${formatNumber(paidOrders.length)} سفارش پرداخت‌شده`} tone="brand" />
        <KpiCard label="محدوده" value="۴۰ سفارش آخر" sub="مرتب‌شده بر اساس تاریخ ثبت" />
      </div>

      {orders.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState>سفارشی ثبت نشده است.</EmptyState>
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-2">
          {orders.map((o) => (
            <OrderRow
              key={o.id}
              isAdmin={isAdmin}
              initialPaymentToken={randomUUID()}
              methods={methods}
              products={products}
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
                payments: (o.order_payments ?? []).map((p) => ({ id: p.id, methodId: p.method_id, amount: p.amount })),
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
