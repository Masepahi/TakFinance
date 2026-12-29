import { Suspense } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireStaffOrAdminPage } from "@/lib/auth/guards";
import { tehranTodayKey } from "@/lib/date/range";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import { rankTopSellers } from "@/lib/orders/top-sellers";
import { OrderForm, type OrderProduct, type TopSeller } from "./order-form";

export const metadata = { title: "ثبت سفارش" };

const TABLES = Array.from({ length: 14 }, (_, i) => String(i + 1));

export default function OrdersPage() {
  return (
    <>
      <PageHeader title="ثبت سفارش" />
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
  // لیست سفارش‌های اخیر به بخش سایدبار (کامپوننت سرور recent-orders) منتقل شده است
  const [methodsRes, optionsRes, groupsRes, catsRes] = await Promise.all([
    db.from("payment_methods").select("id, name, code, is_active").eq("is_active", true).order("sort_order"),
    db.from("customization_options").select("id, group_id, name, price_delta, is_active").eq("is_active", true).order("sort_order"),
    db.from("customization_groups").select("id, product_id"),
    db.from("categories").select("id, name, is_active").eq("is_active", true).order("sort_order").order("name"),
  ]);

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

  return (
    <div className="space-y-4">
      {/* لیست سفارش‌های اخیر و مدیریت آن‌ها (پرداخت/تخفیف/لغو/ویرایش/حذف) در بخش
          «سفارش‌های اخیر» زیر منوی کناری (دسکتاپ) و داخل کشوی موبایل نمایش داده می‌شود */}
      <Card>
        <CardHeader title="صندوق فروش" />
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
    </div>
  );
}
