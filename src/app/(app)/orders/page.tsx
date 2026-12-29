import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireStaffOrAdminPage } from "@/lib/auth/guards";
import { formatNumber } from "@/lib/format/numbers";
import { tehranTodayKey } from "@/lib/date/range";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import { rankTopSellers } from "@/lib/orders/top-sellers";
import { OrderForm, type OrderProduct, type TopSeller } from "./order-form";
import { OrderRow } from "./order-row";

export const metadata = { title: "ثبت سفارش" };

const TABLES = Array.from({ length: 20 }, (_, i) => String(i + 1));

export default function OrdersPage() {
  return (
    <>
      <PageHeader title="ثبت سفارش" description="صندوق فروش سریع: انتخاب محصول با یک کلیک، افزودنی‌ها، تخفیف و پرداخت" />
      <Suspense fallback={<SuspenseLoader />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const user = await requireStaffOrAdminPage();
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
  const staffRows = ((profilesRes.data ?? []) as Array<{ id: string; full_name: string; role: string; is_active: boolean }>);
  const profileName = new Map(staffRows.map((p) => [p.id, p.full_name || "کاربر"]));

  return (
    <div className="space-y-4">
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
          {orders.map((o) => (
            <OrderRow
              key={o.id}
              isAdmin={isAdmin}
              initialPaymentToken={randomUUID()}
              methods={methods.map((m) => ({ id: m.id, name: m.name, code: m.code }))}
              order={{
                id: o.id,
                orderNo: o.order_no,
                type: o.type,
                tableNo: o.table_no,
                status: o.status,
                createdByName: o.created_by ? profileName.get(o.created_by) ?? null : null,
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
        </CardBody>
      </Card>
    </div>
  );
}
