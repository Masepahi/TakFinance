import { round2 } from "./discount";

export interface TopSellerRow {
  product_id: string;
  name: string;
  quantity: number;
}

/**
 * رتبه‌بندی پرفروش‌ها بر اساس تعداد فروش واقعی.
 * فقط اقلام سفارش‌های پرداخت‌شده باید ورودی باشند (لغوشده/باز در ورودی نیست).
 */
export function rankTopSellers(
  paidItems: Array<{ product_id: string | null; quantity: number }>,
  activeProducts: Map<string, string>,
  limit = 8,
): TopSellerRow[] {
  const totals = new Map<string, number>();
  for (const item of paidItems) {
    if (!item.product_id || !activeProducts.has(item.product_id)) continue;
    if (!(item.quantity > 0)) continue;
    totals.set(item.product_id, (totals.get(item.product_id) ?? 0) + item.quantity);
  }
  return [...totals.entries()]
    .map(([product_id, quantity]) => ({
      product_id,
      name: activeProducts.get(product_id) ?? "",
      quantity,
    }))
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "fa"))
    .slice(0, Math.max(1, Math.min(limit, 20)));
}

export { round2 };
