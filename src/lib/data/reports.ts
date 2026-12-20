import "server-only";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  enumerateDayKeys,
  shiftDayKey,
  tehranDayBounds,
  tehranHour,
  tehranRangeBounds,
  tehranTodayKey,
} from "@/lib/date/range";
import { computeBreakEven, wastePercent, weightedAverageCost } from "@/lib/finance/calc";

export interface ProductStat {
  productId: string | null;
  name: string;
  category: string;
  quantity: number;
  revenue: number;
  cost: number;
  marginPercent: number | null;
}

export interface SalesReport {
  fromKey: string;
  toKey: string;
  ordersCount: number;
  grossSales: number;
  discounts: number;
  netSales: number;
  cogs: number;
  wasteCost: number;
  grossProfit: number;
  operatingExpenses: number;
  fixedExpenses: number;
  variableExpenses: number;
  netProfit: number;
  purchasesCash: number;
  /** مجموع برگشت/مرجوعی خریدهای همان دوره (برای شفافیت گزارش مالی) */
  purchasesReturns: number;
  /** مبلغ خرید به تفکیک روز (کلید روز میلادی) — برای «خرید امروز» داشبورد */
  purchasesByDay: Record<string, number>;
  inventoryValue: number;
  wastePercent: number;
  daily: Array<{ day: string; label: string; revenue: number; profit: number; orders: number }>;
  byPayment: Array<{ name: string; value: number }>;
  byHour: Array<{ hour: string; value: number }>;
  products: ProductStat[];
  byCategory: Array<{ name: string; revenue: number; profit: number }>;
  expensesByCategory: Array<{ name: string; kind: string; amount: number }>;
  wasteByCategory: Array<{ name: string; amount: number }>;
  breakEven: ReturnType<typeof computeBreakEven>;
  lowStockCount: number;
  /** مواد زیر حد هشدار (نام، موجودی، حد) — برای بخش «کمبودهای انبار» داشبورد */
  lowStockItems: Array<{ name: string; quantity: number; threshold: number; unit: string }>;
  lowMargin: Array<{ name: string; margin: number | null; price: number; cost: number }>;
  consumption: Array<{ name: string; theoretical: number; actual: number; unit: string }>;
}

const EXPENSE_LABELS: Record<string, string> = {
  rent: "اجاره", salary: "حقوق", utilities: "قبوض", internet: "اینترنت", repair: "تعمیرات", other: "سایر",
  materials: "مواد اولیه", operating: "هزینه جاری", ads: "تبلیغات", supplies: "لوازم مصرفی", capital: "لوازم سرمایه‌ای",
};
const WASTE_LABELS: Record<string, string> = {
  mistake: "اشتباه تهیه", spoiled: "فاسد", expired: "منقضی", spilled: "ریختن", staff: "مصرف پرسنل", testing: "تست", other: "سایر",
};

/**
 * داده خام گزارش برای یک بازه — همه کوئری‌ها موازی و بدون N+1.
 * نتیجه «خام» است تا چند گزارش از یک بار خواندن مشترک ساخته شوند (داشبورد).
 */
interface ReportRows {
  orders: Array<{ id: string; subtotal: number; discount_amount: number; total: number; placed_at: string }>;
  items: Array<{ order_id: string; product_id: string | null; product_name: string; quantity: number; unit_price: number; unit_cost: number }>;
  payments: Array<{ order_id: string; method_id: string; amount: number }>;
  methods: Array<{ id: string; name: string }>;
  expenses: Array<{ amount: number; category_id: string; incurred_date: string }>;
  expenseCats: Array<{ id: string; name: string; code: string; kind: string }>;
  waste: Array<{ category: string; estimated_cost: number; occurred_at: string }>;
  products: Array<{ id: string; name: string; price: number; cost_cache: number | null; margin_cache: number | null; category_id: string | null; is_active: boolean }>;
  categories: Array<{ id: string; name: string }>;
  inventory: Array<{ ingredient_id: string; quantity: number }>;
  ingredients: Array<{ id: string; name: string; unit: string; average_cost: number; low_stock_threshold: number; is_active: boolean }>;
  purchases: Array<{
    grand_total: number;
    purchase_date: string;
    purchase_items: Array<{ returned_quantity: number; quantity: number; unit_price: number }>;
  }>;
  movements: Array<{ ingredient_id: string; movement_type: string; quantity: number; created_at: string }>;
  recipes: Array<{ id: string; product_id: string; yield_quantity: number }>;
  recipeItems: Array<{ recipe_id: string; ingredient_id: string; quantity: number }>;
}

async function fetchReportRows(fromKey: string, toKey: string): Promise<ReportRows> {
  const { start, end } = tehranRangeBounds(fromKey, toKey);
  const startIso = start.toISOString();
  const endIso = end.toISOString();
  const db = getAdminClient();

  const [
    ordersRes, payMethodsRes, expensesRes, wasteRes, expenseCatsRes, productsRes, catsRes,
    invRes, ingRes, purchasesRes, movementsRes, recipesRes, recipeItemsRes,
  ] = await Promise.all([
    db.from("orders").select("id, subtotal, discount_amount, total, placed_at").eq("status", "paid").gte("placed_at", startIso).lt("placed_at", endIso),
    db.from("payment_methods").select("id, name"),
    db.from("expenses").select("id, amount, category_id, incurred_date").gte("incurred_date", fromKey).lte("incurred_date", toKey),
    db.from("waste_records").select("id, category, estimated_cost, occurred_at").gte("occurred_at", startIso).lt("occurred_at", endIso),
    db.from("expense_categories").select("id, name, code, kind"),
    db.from("products").select("id, name, price, cost_cache, margin_cache, category_id, is_active").is("deleted_at", null),
    db.from("categories").select("id, name"),
    db.from("inventory_items").select("ingredient_id, quantity").gt("quantity", 0),
    db.from("ingredients").select("id, name, unit, average_cost, low_stock_threshold, is_active"),
    db.from("purchases").select("grand_total, purchase_date, purchase_items(quantity, unit_price, returned_quantity)").gte("purchase_date", fromKey).lte("purchase_date", toKey),
    db.from("inventory_movements").select("ingredient_id, movement_type, quantity, created_at").in("movement_type", ["usage", "waste"]).gte("created_at", startIso).lt("created_at", endIso),
    db.from("recipes").select("id, product_id, yield_quantity"),
    db.from("recipe_items").select("recipe_id, ingredient_id, quantity"),
  ]);

  const orders = (ordersRes.data ?? []) as ReportRows["orders"];
  const orderIds = orders.map((o) => o.id);
  const [itemsRes, paymentsRes] = await Promise.all([
    orderIds.length > 0
      ? db.from("order_items").select("order_id, product_id, product_name, quantity, unit_price, unit_cost").in("order_id", orderIds)
      : Promise.resolve({ data: [] as ReportRows["items"], error: null }),
    orderIds.length > 0
      ? db.from("order_payments").select("order_id, method_id, amount").in("order_id", orderIds)
      : Promise.resolve({ data: [] as ReportRows["payments"], error: null }),
  ]);

  return {
    orders,
    items: (itemsRes.data ?? []) as ReportRows["items"],
    payments: (paymentsRes.data ?? []) as ReportRows["payments"],
    methods: (payMethodsRes.data ?? []) as ReportRows["methods"],
    expenses: (expensesRes.data ?? []) as ReportRows["expenses"],
    expenseCats: (expenseCatsRes.data ?? []) as ReportRows["expenseCats"],
    waste: (wasteRes.data ?? []) as ReportRows["waste"],
    products: (productsRes.data ?? []) as ReportRows["products"],
    categories: (catsRes.data ?? []) as ReportRows["categories"],
    inventory: (invRes.data ?? []) as ReportRows["inventory"],
    ingredients: (ingRes.data ?? []) as ReportRows["ingredients"],
    purchases: ((purchasesRes.data ?? []) as Array<Record<string, unknown>>).map((p) => ({
      grand_total: Number((p.grand_total as number) ?? 0),
      purchase_date: String(p.purchase_date ?? ""),
      purchase_items: ((p.purchase_items as ReportRows["purchases"][number]["purchase_items"]) ?? []).map((it) => ({
        returned_quantity: Number(it.returned_quantity ?? 0),
        quantity: Number(it.quantity ?? 0),
        unit_price: Number(it.unit_price ?? 0),
      })),
    })),
    movements: (movementsRes.data ?? []) as ReportRows["movements"],
    recipes: (recipesRes.data ?? []) as ReportRows["recipes"],
    recipeItems: (recipeItemsRes.data ?? []) as ReportRows["recipeItems"],
  };
}

/**
 * ساخت گزارش از داده‌های خام — محاسبات خالص (بدون کوئری).
 * هر ردیف مبتنی بر تاریخ داخل بازه «درخواستی» فیلتر می‌شود تا چند بازه
 * (امروز/ماه/۱۴ روز) از یک بار خواندن مشترک ساخته شوند.
 */
function buildSalesReport(rows: ReportRows, fromKey: string, toKey: string): SalesReport {
  const { start, end } = tehranRangeBounds(fromKey, toKey);
  const startMs = start.getTime();
  const endMs = end.getTime();
  const inRangeIso = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= startMs && t < endMs;
  };
  const inRangeDay = (key: string) => key >= fromKey && key <= toKey;

  const methodName = new Map(rows.methods.map((m) => [m.id, m.name]));
  const paidOrders = rows.orders.filter((o) => inRangeIso(o.placed_at));
  const orderIds = new Set(paidOrders.map((o) => o.id));
  const items = rows.items.filter((it) => orderIds.has(it.order_id));
  const payments = rows.payments.filter((p) => orderIds.has(p.order_id));

  const catName = new Map(rows.categories.map((c) => [c.id, c.name]));
  const productCat = new Map(rows.products.map((p) => [p.id, catName.get(p.category_id ?? "") ?? "بدون دسته"]));

  const grossSales = paidOrders.reduce((s, o) => s + Number(o.subtotal), 0);
  const discounts = paidOrders.reduce((s, o) => s + Number(o.discount_amount), 0);
  const netSales = paidOrders.reduce((s, o) => s + Number(o.total), 0);
  const cogs = items.reduce((s, it) => s + Number(it.quantity) * Number(it.unit_cost), 0);
  const expenses = rows.expenses.filter((e) => inRangeDay(e.incurred_date));
  const expCatMap = new Map(rows.expenseCats.map((c) => [c.id, c]));
  const fixedExpenses = expenses.reduce((s, e) => s + (expCatMap.get(e.category_id)?.kind === "fixed" ? Number(e.amount) : 0), 0);
  const variableExpenses = expenses.reduce((s, e) => s + (expCatMap.get(e.category_id)?.kind === "variable" ? Number(e.amount) : 0), 0);
  const operatingExpenses = fixedExpenses + variableExpenses;
  const wasteRows = rows.waste.filter((w) => inRangeIso(w.occurred_at));
  const wasteCost = wasteRows.reduce((s, w) => s + Number(w.estimated_cost ?? 0), 0);
  const grossProfit = netSales - cogs - wasteCost;
  const netProfit = grossProfit - operatingExpenses;
  const purchasesInRange = rows.purchases.filter((p) => inRangeDay(p.purchase_date));
  const purchasesCash = purchasesInRange.reduce((s, p) => s + p.grand_total, 0);
  const purchasesReturns = purchasesInRange.reduce(
    (s, p) => s + p.purchase_items.reduce((t, it) => t + it.returned_quantity * it.unit_price, 0),
    0,
  );
  const purchasesByDay: Record<string, number> = {};
  for (const p of purchasesInRange) {
    purchasesByDay[p.purchase_date] =
      Math.round(((purchasesByDay[p.purchase_date] ?? 0) + p.grand_total) * 100) / 100;
  }

  const inventoryRows = rows.inventory;
  const ingMap = new Map(rows.ingredients.map((i) => [i.id, i]));
  const inventoryValue = inventoryRows.reduce((s, r) => s + Number(r.quantity) * (ingMap.get(r.ingredient_id)?.average_cost ?? 0), 0);
  const stockOf = (id: string) =>
    inventoryRows.filter((r) => r.ingredient_id === id).reduce((s, r) => s + Number(r.quantity), 0);
  const lowStockItems = rows.ingredients
    .filter((i) => i.is_active && Number(i.low_stock_threshold) > 0 && stockOf(i.id) <= Number(i.low_stock_threshold))
    .map((i) => ({
      name: i.name,
      quantity: Math.round(stockOf(i.id) * 1000) / 1000,
      threshold: Number(i.low_stock_threshold),
      unit: i.unit,
    }))
    .sort((a, b) => a.quantity - b.quantity);
  const lowStockCount = lowStockItems.length;

  // روند روزانه
  const dayKeys = enumerateDayKeys(fromKey, toKey);
  const dailyMap = new Map(dayKeys.map((k) => [k, { revenue: 0, cost: 0, orders: 0 }]));
  for (const o of paidOrders) {
    const key = tehranTodayKey(new Date(o.placed_at));
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.revenue += Number(o.total);
      bucket.orders += 1;
    }
  }
  const orderDay = new Map(paidOrders.map((o) => [o.id, tehranTodayKey(new Date(o.placed_at))]));
  for (const it of items) {
    const key = orderDay.get(it.order_id);
    const bucket = key ? dailyMap.get(key) : undefined;
    if (bucket) bucket.cost += Number(it.quantity) * Number(it.unit_cost);
  }
  const daily = dayKeys.map((k) => ({
    day: k,
    label: k.slice(5),
    revenue: Math.round(dailyMap.get(k)?.revenue ?? 0),
    profit: Math.round((dailyMap.get(k)?.revenue ?? 0) - (dailyMap.get(k)?.cost ?? 0)),
    orders: dailyMap.get(k)?.orders ?? 0,
  }));

  // روش‌های پرداخت
  const payTotals = new Map<string, number>();
  for (const p of payments) {
    const name = methodName.get(p.method_id) ?? "سایر";
    payTotals.set(name, (payTotals.get(name) ?? 0) + Number(p.amount));
  }
  const byPayment = Array.from(payTotals.entries()).map(([name, value]) => ({ name, value: Math.round(value) }));

  // ساعت‌های شلوغ
  const hourMap = new Map<number, number>();
  for (const o of paidOrders) {
    const h = tehranHour(o.placed_at);
    hourMap.set(h, (hourMap.get(h) ?? 0) + 1);
  }
  const byHour = Array.from({ length: 24 }, (_, h) => ({ hour: String(h).padStart(2, "0"), value: hourMap.get(h) ?? 0 }));

  // عملکرد محصولات
  const prodStats = new Map<string, ProductStat>();
  for (const it of items) {
    const key = it.product_id ?? `name:${it.product_name}`;
    const stat = prodStats.get(key) ?? {
      productId: it.product_id,
      name: it.product_name,
      category: (it.product_id && productCat.get(it.product_id)) || "سایر",
      quantity: 0,
      revenue: 0,
      cost: 0,
      marginPercent: null,
    };
    stat.quantity += Number(it.quantity);
    stat.revenue += Number(it.quantity) * Number(it.unit_price);
    stat.cost += Number(it.quantity) * Number(it.unit_cost);
    prodStats.set(key, stat);
  }
  const products = Array.from(prodStats.values()).map((p) => ({
    ...p,
    marginPercent: p.revenue > 0 ? ((p.revenue - p.cost) / p.revenue) * 100 : null,
  })).sort((a, b) => b.revenue - a.revenue);

  // عملکرد دسته‌بندی
  const catMap = new Map<string, { revenue: number; profit: number }>();
  for (const p of products) {
    const c = catMap.get(p.category) ?? { revenue: 0, profit: 0 };
    c.revenue += p.revenue;
    c.profit += p.revenue - p.cost;
    catMap.set(p.category, c);
  }
  const byCategory = Array.from(catMap.entries()).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue);

  // هزینه‌ها بر اساس دسته
  const expMap = new Map<string, { name: string; kind: string; amount: number }>();
  for (const e of expenses) {
    const cat = expCatMap.get(e.category_id);
    const key = cat?.id ?? "other";
    const row = expMap.get(key) ?? { name: EXPENSE_LABELS[cat?.code ?? "other"] ?? cat?.name ?? "سایر", kind: cat?.kind ?? "variable", amount: 0 };
    row.amount += Number(e.amount);
    expMap.set(key, row);
  }
  const expensesByCategory = Array.from(expMap.values()).sort((a, b) => b.amount - a.amount);

  const wasteCatMap = new Map<string, number>();
  for (const w of wasteRows) wasteCatMap.set(w.category, (wasteCatMap.get(w.category) ?? 0) + Number(w.estimated_cost ?? 0));
  const wasteByCategory = Array.from(wasteCatMap.entries()).map(([name, amount]) => ({ name: WASTE_LABELS[name] ?? name, amount: Math.round(amount) }));

  // سر به سر
  const breakEven = computeBreakEven(
    products.map((p) => ({ name: p.name, price: p.quantity > 0 ? p.revenue / p.quantity : 0, unitCost: p.quantity > 0 ? p.cost / p.quantity : 0, quantity: p.quantity })),
    fixedExpenses,
  );

  // کم‌حاشیه‌ها
  const lowMargin = rows.products.filter((p) => p.is_active && p.margin_cache !== null && Number(p.margin_cache) < 30).map((p) => ({ name: p.name, margin: p.margin_cache, price: Number(p.price), cost: Number(p.cost_cache ?? 0) }));

  // مصرف نظری در برابر واقعی
  const movementsInRange = rows.movements.filter((m) => inRangeIso(m.created_at));
  const actualMap = new Map<string, number>();
  for (const m of movementsInRange) {
    actualMap.set(m.ingredient_id, (actualMap.get(m.ingredient_id) ?? 0) + Math.abs(Number(m.quantity)));
  }
  const recipeByProduct = new Map(rows.recipes.map((r) => [r.product_id, r]));
  const itemsByRecipe = new Map<string, ReportRows["recipeItems"]>();
  for (const ri of rows.recipeItems) {
    const list = itemsByRecipe.get(ri.recipe_id) ?? [];
    list.push(ri);
    itemsByRecipe.set(ri.recipe_id, list);
  }
  const theoreticalMap = new Map<string, number>();
  for (const it of items) {
    if (!it.product_id) continue;
    const recipe = recipeByProduct.get(it.product_id);
    if (!recipe) continue;
    for (const ri of itemsByRecipe.get(recipe.id) ?? []) {
      const needed = (Number(it.quantity) * Number(ri.quantity)) / Math.max(Number(recipe.yield_quantity), 0.0001);
      theoreticalMap.set(ri.ingredient_id, (theoreticalMap.get(ri.ingredient_id) ?? 0) + needed);
    }
  }
  const consumption = rows.ingredients
    .filter((i) => (theoreticalMap.get(i.id) ?? 0) > 0 || (actualMap.get(i.id) ?? 0) > 0)
    .map((i) => ({ name: i.name, unit: i.unit, theoretical: Math.round((theoreticalMap.get(i.id) ?? 0) * 1000) / 1000, actual: Math.round((actualMap.get(i.id) ?? 0) * 1000) / 1000 }));

  return {
    fromKey, toKey,
    ordersCount: paidOrders.length,
    grossSales, discounts, netSales, cogs, wasteCost, grossProfit,
    operatingExpenses, fixedExpenses, variableExpenses, netProfit,
    purchasesCash, purchasesReturns, purchasesByDay, inventoryValue,
    wastePercent: wastePercent(wasteCost, cogs),
    daily, byPayment, byHour, products, byCategory,
    expensesByCategory, wasteByCategory, breakEven, lowStockCount, lowStockItems, lowMargin, consumption,
  };
}

/** بارگذاری گزارش فروش/سود بازه داده‌شده (کلیدهای روز تهران) */
export async function loadSalesReport(fromKey: string, toKey: string): Promise<SalesReport> {
  const rows = await fetchReportRows(fromKey, toKey);
  return buildSalesReport(rows, fromKey, toKey);
}

/**
 * داشبورد: سه گزارش (امروز، ماه جاری، ۱۴ روز اخیر) از «یک» بار خواندن مشترک.
 * قبلاً هر گزارش جداگانه ~۱۵ کوئری می‌زد (مجموع ~۴۵ کوئری و ۶ رفت‌وبرگشت)؛
 * اکنون دامنه اتحاد (کوچک‌ترین تا امروز) یک‌بار خوانده و سه بار ساخته می‌شود.
 */
export async function loadDashboardReports(): Promise<{
  today: SalesReport;
  month: SalesReport;
  trend: SalesReport;
}> {
  const today = tehranTodayKey();
  const monthStart = `${today.slice(0, 8)}01`;
  const trendStart = shiftDayKey(today, -13);
  const fromKey = trendStart < monthStart ? trendStart : monthStart;
  const rows = await fetchReportRows(fromKey, today);
  return {
    today: buildSalesReport(rows, today, today),
    month: buildSalesReport(rows, monthStart, today),
    trend: buildSalesReport(rows, trendStart, today),
  };
}

export { weightedAverageCost };

export function currentMonthKeys(): { fromKey: string; toKey: string } {
  const today = tehranTodayKey();
  return { fromKey: `${today.slice(0, 8)}01`, toKey: today };
}

export function defaultRangeKeys(): { fromKey: string; toKey: string } {
  const today = tehranTodayKey();
  const days = new Date(`${today}T00:00:00Z`);
  days.setUTCDate(days.getUTCDate() - 29);
  const fromKey = days.toISOString().slice(0, 10);
  return { fromKey, toKey: today };
}

export { tehranDayBounds };
