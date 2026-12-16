import { tehranDayKey } from "@/lib/date/jalali";

export interface BackupPayload {
  meta: {
    createdAt: string;
    appVersion: string;
    tables: Record<string, number>;
  };
  data: Record<string, Array<Record<string, unknown>>>;
}

export interface ArchiveSummary {
  ordersCount: number;
  netSales: number;
  cogs: number;
  wasteCost: number;
  expenses: number;
  grossProfit: number;
  netProfit: number;
  daily: Array<{ label: string; revenue: number; profit: number }>;
  topProducts: Array<{ name: string; quantity: number; revenue: number }>;
}

/** اعتبارسنجی ساختار فایل پشتیبان */
export function parseBackupJson(text: string): BackupPayload | null {
  try {
    const parsed = JSON.parse(text) as BackupPayload;
    if (!parsed || typeof parsed !== "object" || !parsed.data || typeof parsed.data !== "object") return null;
    if (!parsed.meta || typeof parsed.meta.createdAt !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

/** خلاصه مالی و نمودارهای بایگانی از روی فایل پشتیبان (بدون بازیابی در پایگاه داده زنده) */
export function summarizeBackup(payload: BackupPayload): ArchiveSummary {
  const orders = payload.data.orders ?? [];
  const items = payload.data.order_items ?? [];
  const waste = payload.data.waste_records ?? [];
  const expenses = payload.data.expenses ?? [];
  const paidOrders = orders.filter((o) => o.status === "paid");
  const paidIds = new Set(paidOrders.map((o) => String(o.id)));
  const netSales = paidOrders.reduce((s, o) => s + Number(o.total ?? 0), 0);
  const paidItems = items.filter((it) => paidIds.has(String(it.order_id)));
  const cogs = paidItems.reduce((s, it) => s + Number(it.quantity ?? 0) * Number(it.unit_cost ?? 0), 0);
  const wasteCost = waste.reduce((s, w) => s + Number(w.estimated_cost ?? 0), 0);
  const expenseTotal = expenses.reduce((s, e) => s + Number(e.amount ?? 0), 0);
  const grossProfit = netSales - cogs - wasteCost;
  const netProfit = grossProfit - expenseTotal;

  const dayMap = new Map<string, { revenue: number; cost: number }>();
  for (const o of paidOrders) {
    if (typeof o.placed_at !== "string") continue;
    const key = tehranDayKey(o.placed_at);
    const bucket = dayMap.get(key) ?? { revenue: 0, cost: 0 };
    bucket.revenue += Number(o.total ?? 0);
    dayMap.set(key, bucket);
  }
  const orderDay = new Map(paidOrders.map((o) => [String(o.id), typeof o.placed_at === "string" ? tehranDayKey(o.placed_at) : ""]));
  for (const it of paidItems) {
    const key = orderDay.get(String(it.order_id));
    if (!key) continue;
    const bucket = dayMap.get(key);
    if (bucket) bucket.cost += Number(it.quantity ?? 0) * Number(it.unit_cost ?? 0);
  }
  const daily = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([day, v]) => ({ label: day.slice(5), revenue: Math.round(v.revenue), profit: Math.round(v.revenue - v.cost) }));

  const prodMap = new Map<string, { name: string; quantity: number; revenue: number }>();
  for (const it of paidItems) {
    const key = String(it.product_id ?? it.product_name);
    const row = prodMap.get(key) ?? { name: String(it.product_name ?? "محصول"), quantity: 0, revenue: 0 };
    row.quantity += Number(it.quantity ?? 0);
    row.revenue += Number(it.quantity ?? 0) * Number(it.unit_price ?? 0);
    prodMap.set(key, row);
  }
  const topProducts = Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  return { ordersCount: paidOrders.length, netSales, cogs, wasteCost, expenses: expenseTotal, grossProfit, netProfit, daily, topProducts };
}
