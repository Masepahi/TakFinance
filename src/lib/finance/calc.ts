/**
 * محاسبات مالی خالص (بدون وابستگی به React یا پایگاه داده) — قابل آزمون.
 */

export interface BreakEvenProductInput {
  name: string;
  /** قیمت فروش واحد */
  price: number;
  /** بهای تمام‌شده واحد (اسنپ‌شات لحظه فروش) */
  unitCost: number;
  /** تعداد فروش در بازه */
  quantity: number;
}

export interface BreakEvenResult {
  revenue: number;
  cogs: number;
  contribution: number;
  /** نسبت حاشیه مشارکت وزنی بر اساس آمیخته فروش (درآمدی) */
  weightedCmRatio: number | null;
  /** میانگین موزون حاشیه مشارکت هر قلم بر اساس آمیخته مقداری */
  weightedUnitContribution: number | null;
  breakEvenRevenue: number | null;
  breakEvenItems: number | null;
  marginOfSafetyPercent: number | null;
  achievable: boolean;
}

/**
 * تحلیل نقطه سر به سر با روش حاشیه مشارکت و لحاظ آمیخته فروش.
 *
 * برخلاف «میانگین ساده»، هر محصول با سهم واقعی خود از فروش (درآمد و تعداد) وزن
 * داده می‌شود:
 *   - نسبت حاشیه مشارکت وزنی = Σ (سهم درآمد محصول × نسبت حاشیه هر محصول)
 *   - حاشیه مشارکت موزون هر قلم = Σ (سهم تعدادی محصول × حاشیه هر قلم)
 *   - درآمد سر به سر = هزینه‌های ثابت ÷ نسبت حاشیه مشارکت وزنی
 *   - تعداد اقلام سر به سر = هزینه‌های ثابت ÷ حاشیه مشارکت موزون هر قلم
 */
export function computeBreakEven(
  products: BreakEvenProductInput[],
  fixedCosts: number,
): BreakEvenResult {
  const valid = products.filter((p) => p.quantity > 0);
  const revenue = valid.reduce((sum, p) => sum + p.price * p.quantity, 0);
  const cogs = valid.reduce((sum, p) => sum + p.unitCost * p.quantity, 0);
  const quantity = valid.reduce((sum, p) => sum + p.quantity, 0);
  const contribution = revenue - cogs;

  const fixed = Math.max(fixedCosts, 0);

  if (revenue <= 0 || quantity <= 0) {
    return {
      revenue,
      cogs,
      contribution,
      weightedCmRatio: null,
      weightedUnitContribution: null,
      breakEvenRevenue: null,
      breakEvenItems: null,
      marginOfSafetyPercent: null,
      achievable: false,
    };
  }

  // نسبت حاشیه مشارکت وزنی (وزن = سهم درآمد هر محصول)
  const weightedCmRatio = valid.reduce((sum, p) => {
    const productRevenue = p.price * p.quantity;
    const share = productRevenue / revenue;
    const cmRatio = p.price > 0 ? (p.price - p.unitCost) / p.price : 0;
    return sum + share * cmRatio;
  }, 0);

  // حاشیه مشارکت موزون هر قلم (وزن = سهم تعداد فروش هر محصول)
  const weightedUnitContribution = valid.reduce((sum, p) => {
    const share = p.quantity / quantity;
    return sum + share * (p.price - p.unitCost);
  }, 0);

  const achievable = weightedCmRatio > 0 && weightedUnitContribution > 0;
  const breakEvenRevenue = achievable ? fixed / weightedCmRatio : null;
  const breakEvenItems = achievable ? fixed / weightedUnitContribution : null;
  const marginOfSafetyPercent =
    breakEvenRevenue !== null && revenue > 0
      ? ((revenue - breakEvenRevenue) / revenue) * 100
      : null;

  return {
    revenue,
    cogs,
    contribution,
    weightedCmRatio,
    weightedUnitContribution,
    breakEvenRevenue,
    breakEvenItems,
    marginOfSafetyPercent,
    achievable,
  };
}

/**
 * میانگین موزون بهای خرید مواد (همان فرمول پایگاه داده):
 *   newAvg = (oldQty × oldAvg + newQty × newUnitPrice) ÷ (oldQty + newQty)
 */
export function weightedAverageCost(
  oldQuantity: number,
  oldAverageCost: number,
  newQuantity: number,
  newUnitPrice: number,
): number {
  const totalQty = oldQuantity + newQuantity;
  if (totalQty <= 0) return newUnitPrice;
  return (
    (oldQuantity * oldAverageCost + newQuantity * newUnitPrice) / totalQty
  );
}

/** درصد حاشیه سود از روی قیمت فروش و بهای تمام‌شده */
export function grossMarginPercent(price: number, unitCost: number): number | null {
  if (price <= 0) return null;
  return ((price - unitCost) / price) * 100;
}

/** درصد پرت نسبت به مصرف کل (مصرف + ضایعات) */
export function wastePercent(wasteCost: number, consumptionCost: number): number {
  const total = wasteCost + consumptionCost;
  if (total <= 0) return 0;
  return (wasteCost / total) * 100;
}

/** جمع ایمن مقادیر عددی (نادیده‌گرفتن null/undefined/NaN) */
export function sumOrZero(values: Array<number | null | undefined>): number {
  return values.reduce<number>(
    (sum, v) => (typeof v === "number" && Number.isFinite(v) ? sum + v : sum),
    0,
  );
}
