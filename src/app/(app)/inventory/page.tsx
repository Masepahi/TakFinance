import { Suspense } from "react";
import Link from "next/link";
import { History, Truck } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { PageHeader } from "@/components/ui/page-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { AdjustCard } from "./adjust-card";
import { InventoryList, type InventoryListRow } from "./inventory-list";
import { LowStockBanner } from "./low-stock-banner";

export const metadata = { title: "انبار" };

const MOVE_LABELS: Record<string, string> = { purchase: "خرید", usage: "مصرف", waste: "ضایعات", adjustment: "اصلاح", return: "برگشت" };

interface IngredientRow { id: string; name: string; unit: string; category: string | null; average_cost: number; low_stock_threshold: number; is_active: boolean; }
interface InvItemRow { ingredient_id: string; packaging_type: string; quantity: number; expiry_date: string | null; }
interface MovementRow { id: string; ingredient_id: string; movement_type: string; quantity: number; unit_cost: number; reason: string | null; occurred_at: string; }

export default function InventoryPage() {
  return (
    <>
      <PageHeader
        title="انبار"
        description="موجودی مواد اولیه، اصلاح موجودی و تاریخچه حرکت‌ها"
        actions={
          <Link
            href="/purchases"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-fg shadow-card transition-colors hover:bg-primary-hover"
          >
            <Truck aria-hidden className="h-4 w-4" /> ثبت خرید
          </Link>
        }
      />
      <Suspense fallback={<SuspenseLoader />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireAdminPage();
  const db = getAdminClient();
  // سازگاری با محیطی که هنوز مهاجرت دسته‌بندی را اجرا نکرده است
  let ingredientRows: IngredientRow[] = [];
  const full = await db.from("ingredients").select("id, name, unit, category, average_cost, low_stock_threshold, is_active").order("name");
  if (!full.error) {
    ingredientRows = (full.data ?? []) as IngredientRow[];
  } else {
    const fallback = await db.from("ingredients").select("id, name, unit, average_cost, low_stock_threshold, is_active").order("name");
    ingredientRows = ((fallback.data ?? []) as Array<Omit<IngredientRow, "category">>).map((i) => ({ ...i, category: null }));
  }
  const [invRes, movRes, purchRes] = await Promise.all([
    db.from("inventory_items").select("ingredient_id, packaging_type, quantity, expiry_date").gt("quantity", 0),
    (async () => {
      const m = await db.from("inventory_movements").select("id, ingredient_id, movement_type, quantity, unit_cost, reason, occurred_at").order("occurred_at", { ascending: false }).limit(40);
      if (!m.error) return m;
      // سازگاری قبل از اجرای مهاجرت تاریخ واقعی حرکت‌ها
      return db.from("inventory_movements").select("id, ingredient_id, movement_type, quantity, unit_cost, reason, created_at as occurred_at").order("created_at", { ascending: false }).limit(40);
    })(),
    // خلاصهٔ آخرین خریدها — پیوند حلقهٔ «کمبود دیدی → خرید کن»
    db.from("purchases").select("id, purchase_date, invoice_no, grand_total, paid_amount, created_at").order("created_at", { ascending: false }).limit(5),
  ]);
  const invItems = (invRes.data ?? []) as InvItemRow[];
  const movements = (movRes.data ?? []) as MovementRow[];
  const recentPurchases = ((purchRes.data ?? []) as unknown) as Array<{
    id: string;
    purchase_date: string;
    invoice_no: string | null;
    grand_total: number;
    paid_amount: number;
    created_at: string;
  }>;
  const ingMap = new Map(ingredientRows.map((i) => [i.id, i]));

  const stockOf = (id: string) => invItems.filter((x) => x.ingredient_id === id).reduce((s, x) => s + Number(x.quantity), 0);
  const activeRows = ingredientRows.filter((i) => i.is_active);
  const totalValue = ingredientRows.reduce((s, i) => s + stockOf(i.id) * Number(i.average_cost), 0);
  const lowStock = activeRows.filter((i) => Number(i.low_stock_threshold) > 0 && stockOf(i.id) <= Number(i.low_stock_threshold));
  const outOfStock = activeRows.filter((i) => stockOf(i.id) <= 0);
  const expiring = invItems.filter((x) => x.expiry_date && x.quantity > 0).sort((a, b) => (a.expiry_date ?? "").localeCompare(b.expiry_date ?? "")).slice(0, 8);

  const listRows: InventoryListRow[] = ingredientRows.map((i) => {
    const qty = stockOf(i.id);
    return {
      id: i.id,
      name: i.name,
      unit: i.unit,
      category: i.category || "عمومی",
      averageCost: Number(i.average_cost),
      threshold: Number(i.low_stock_threshold),
      isActive: i.is_active,
      qty,
      value: Math.round(qty * Number(i.average_cost) * 100) / 100,
    };
  });
  const adjustIngredients = activeRows.map((i) => ({ id: i.id, name: i.name, unit: i.unit, currentQty: stockOf(i.id) }));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="ارزش کل موجودی انبار" value={formatToman(totalValue)} tone="brand" />
        <KpiCard
          label="زیر حد هشدار"
          value={`${formatNumber(lowStock.length)} ماده`}
          tone={lowStock.length > 0 ? "warning" : "neutral"}
        />
        <KpiCard
          label="ناموجود"
          value={`${formatNumber(outOfStock.length)} ماده`}
          tone={outOfStock.length > 0 ? "danger" : "neutral"}
        />
        <KpiCard label="مواد اولیه فعال" value={formatNumber(activeRows.length)} tone="success" />
      </div>

      <LowStockBanner
        outOfStock={outOfStock.map((i) => i.name)}
        lowStock={lowStock.map((i) => i.name)}
      />

      <Card>
        <CardHeader
          title="خریدهای اخیر"
          actions={
            <Link href="/purchases" className="text-xs font-medium text-primary hover:underline">
              همه خریدها
            </Link>
          }
        />
        <CardBody>
          {recentPurchases.length === 0 ? (
            <EmptyState>خریدی ثبت نشده است.</EmptyState>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {recentPurchases.map((p) => {
                const debt = Math.max(Number(p.grand_total) - Number(p.paid_amount), 0);
                return (
                  <li key={p.id} className="flex items-center justify-between gap-2 rounded border border-border bg-background px-2 py-1.5">
                    <span className="truncate">
                      {formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" })}
                      {p.invoice_no ? ` · فاکتور ${p.invoice_no}` : ""}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-semibold">{formatToman(p.grand_total)}</span>
                      {debt > 0 ? <span className="text-danger">مانده {formatToman(debt)}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <InventoryList rows={listRows} className="lg:col-span-2" />

        <Card>
          <CardHeader title="اقلام نزدیک به انقضا" />
          <CardBody>
            {expiring.length === 0 ? (
              <EmptyState>تاریخ انقضایی ثبت نشده است.</EmptyState>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {expiring.map((x) => (
                  <li key={`${x.ingredient_id}-${x.expiry_date}`} className="flex justify-between gap-2 rounded border border-border bg-background px-2 py-1.5">
                    <span>{ingMap.get(x.ingredient_id)?.name ?? "—"}</span>
                    <span className="text-muted">{formatNumber(x.quantity, { fractionDigits: 3 })} · {formatJalali(`${x.expiry_date}T12:00:00Z`, { style: "short" })}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <AdjustCard ingredients={adjustIngredients} today={tehranTodayKey()} />

      <Card>
        <CardHeader title="تاریخچه حرکت‌های موجودی" actions={<History className="h-4 w-4 text-muted" />} />
          <CardBody>
            {movements.length === 0 ? (
              <EmptyState>حرکتی ثبت نشده است.</EmptyState>
            ) : (
              <SortableTable
                className="max-h-80"
                tableClassName="w-full text-xs"
                headerCellClass="px-2 py-1.5 text-start font-medium"
                emptyMessage="حرکتی ثبت نشده است."
                columns={[
                  { key: "name", label: "ماده" },
                  { key: "type", label: "نوع" },
                  { key: "qty", label: "مقدار" },
                  { key: "reason", label: "دلیل" },
                  { key: "date", label: "تاریخ" },
                ]}
                rows={movements.map((m) => ({
                  key: m.id,
                  sort: {
                    date: m.occurred_at,
                    name: ingMap.get(m.ingredient_id)?.name ?? "",
                    type: MOVE_LABELS[m.movement_type] ?? m.movement_type,
                    qty: Number(m.quantity),
                    reason: m.reason ?? "",
                  },
                  cells: [
                    <td key="name" className="px-2 py-1.5">{ingMap.get(m.ingredient_id)?.name ?? "—"}</td>,
                    <td key="type" className="px-2 py-1.5">{MOVE_LABELS[m.movement_type] ?? m.movement_type}</td>,
                    <td key="qty" className={`px-2 py-1.5 ${m.quantity < 0 ? "text-danger" : "text-success"}`}>{formatNumber(m.quantity, { fractionDigits: 3 })}</td>,
                    <td key="reason" className="px-2 py-1.5 text-muted">{m.reason ?? "—"}</td>,
                    <td key="date" className="whitespace-nowrap px-2 py-1.5 text-muted">{formatJalali(m.occurred_at, { style: "short" })}</td>,
                  ],
                }))}
              />
            )}
          </CardBody>
        </Card>
    </div>
  );
}
