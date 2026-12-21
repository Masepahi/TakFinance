import { Suspense } from "react";
import { Loader2, History, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { SortableTable } from "@/components/ui/sortable-table";
import { getAdminClient } from "@/lib/supabase/admin";
import { AdjustForm } from "./adjust-form";
import { InventoryList, type InventoryListRow } from "./inventory-list";

export const metadata = { title: "انبار" };

const MOVE_LABELS: Record<string, string> = { purchase: "خرید", usage: "مصرف", waste: "ضایعات", adjustment: "اصلاح", return: "برگشت" };
const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  adjusted: { ok: true, text: "موجودی اصلاح شد و در تاریخچه انبار ثبت گردید." },
};

interface IngredientRow { id: string; name: string; unit: string; category: string | null; average_cost: number; low_stock_threshold: number; is_active: boolean; }
interface InvItemRow { ingredient_id: string; packaging_type: string; quantity: number; expiry_date: string | null; }
interface MovementRow { id: string; ingredient_id: string; movement_type: string; quantity: number; unit_cost: number; reason: string | null; occurred_at: string; }

export default function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  return (
    <>
      <PageHeader
        title="انبار"
        description="فهرست موجودی بر اساس واحد پایه هر ماده، اصلاح موجودی با تاریخ شمسی و تاریخچه حرکت‌ها"
      />
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری…</div>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const statusKey = typeof params.status === "string" ? params.status : "";
  const errorMsg = typeof params.error === "string" ? params.error : "";
  const status = errorMsg
    ? { ok: false, text: errorMsg }
    : statusKey
      ? MESSAGES[statusKey] ?? null
      : null;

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
  const [invRes, movRes] = await Promise.all([
    db.from("inventory_items").select("ingredient_id, packaging_type, quantity, expiry_date").gt("quantity", 0),
    (async () => {
      const m = await db.from("inventory_movements").select("id, ingredient_id, movement_type, quantity, unit_cost, reason, occurred_at").order("occurred_at", { ascending: false }).limit(40);
      if (!m.error) return m;
      // سازگاری قبل از اجرای مهاجرت تاریخ واقعی حرکت‌ها
      return db.from("inventory_movements").select("id, ingredient_id, movement_type, quantity, unit_cost, reason, created_at as occurred_at").order("created_at", { ascending: false }).limit(40);
    })(),
  ]);
  const invItems = (invRes.data ?? []) as InvItemRow[];
  const movements = (movRes.data ?? []) as MovementRow[];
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
      {status ? (
        <div className={`rounded-lg border px-3 py-2.5 text-sm ${status.ok ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>{status.text}</div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardBody><p className="text-xs text-muted">ارزش کل موجودی انبار</p><p className="mt-1 text-lg font-bold">{formatToman(totalValue)}</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-muted">زیر حد هشدار</p><p className={`mt-1 text-lg font-bold ${lowStock.length > 0 ? "text-warning" : ""}`}>{formatNumber(lowStock.length)} ماده</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-muted">ناموجود</p><p className={`mt-1 text-lg font-bold ${outOfStock.length > 0 ? "text-danger" : ""}`}>{formatNumber(outOfStock.length)} ماده</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-muted">مواد اولیه فعال</p><p className="mt-1 text-lg font-bold">{formatNumber(activeRows.length)}</p></CardBody></Card>
      </div>

      {lowStock.length > 0 || outOfStock.length > 0 ? (
        <div className="flex flex-wrap items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs leading-5 text-warning">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {outOfStock.length > 0 ? `ناموجود: ${outOfStock.map((i) => i.name).join("، ")}. ` : ""}
            {lowStock.length > 0 ? `زیر حد هشدار: ${lowStock.map((i) => i.name).join("، ")}.` : ""}
          </span>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <InventoryList rows={listRows} />

        <Card className="lg:col-span-2">
          <CardHeader
            title="اصلاح موجودی"
            description="بر اساس مقدار واقعی به واحد پایه؛ مقدار نهایی پیش از ثبت نمایش داده می‌شود"
            actions={<SlidersHorizontal className="h-4 w-4 text-muted" />}
          />
          <CardBody>
            {adjustIngredients.length === 0 ? (
              <p className="text-sm text-muted">ابتدا از صفحه مواد اولیه یک ماده ثبت کنید.</p>
            ) : (
              <AdjustForm ingredients={adjustIngredients} today={tehranTodayKey()} />
            )}
            <p className="mt-3 text-[11px] leading-5 text-muted">
              نکته: وضعیت باز/بسته بسته‌بندی در مدیریت موجودی نقشی ندارد؛ همه مقادیر به واحد پایه (گرم، میلی‌لیتر، عدد) محاسبه می‌شوند. خرید با کیلوگرم/لیتر به‌صورت خودکار تبدیل می‌شود.
            </p>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="اقلام نزدیک به انقضا" />
          <CardBody>
            {expiring.length === 0 ? <p className="text-xs text-muted">تاریخ انقضایی ثبت نشده است.</p> : (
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

        <Card className="lg:col-span-2">
          <CardHeader title="تاریخچه حرکت‌های موجودی" description="خرید، مصرف سفارش، ضایعات، برگشت و اصلاح — با دلیل و تاریخ" actions={<History className="h-4 w-4 text-muted" />} />
          <CardBody>
            {movements.length === 0 ? <p className="text-xs text-muted">حرکتی ثبت نشده است.</p> : (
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
    </div>
  );
}
