/**
 * خلاصه مالی یک دوره — محاسبات خالص برای صفحه «درآمد و گزارش مالی».
 *
 * قاعده عدم دوباره‌شماری:
 *  - «خرید مواد اولیه» فقط در بخش «جریان نقدی» می‌آید؛ هرگز به هزینه‌های
 *    عملیاتی اضافه نمی‌شود، چون بهای مواد از مسیر COGS (فروش) در سود لحاظ شده.
 *  - «هزینه‌های ثابت/متغیر» فقط از جدول expenses می‌آیند.
 *  - سود خالص = درآمد خالص − بهای مواد − ضایعات − هزینه‌های عملیاتی.
 */

export interface StatementInput {
  netSales: number;
  cogs: number;
  wasteCost: number;
  fixedExpenses: number;
  variableExpenses: number;
  /** جمع کل فاکتورهای خرید (پس از کسر مرجوعی — grand_total) */
  purchasesNet: number;
  /** مبلغ برگشت/مرجوعی خریدها در همان دوره */
  purchasesReturns: number;
}

export interface StatementSummary {
  grossProfit: number;
  operatingExpenses: number;
  netProfit: number;
  purchasesGross: number;
  /** کل خروجی نقدی دوره = خرید خالص + هزینه‌های عملیاتی */
  cashOutflow: number;
}

export function buildStatement(input: StatementInput): StatementSummary {
  // هر مقدار منفی/غیرعددی خنثی می‌شود تا صورت مالی هرگز مبلغ نامعتبر نسازد
  const n = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
  const netSales = n(input.netSales);
  const cogs = n(input.cogs);
  const wasteCost = n(input.wasteCost);
  const fixedExpenses = n(input.fixedExpenses);
  const variableExpenses = n(input.variableExpenses);
  const purchasesNet = n(input.purchasesNet);
  const purchasesReturns = n(input.purchasesReturns);

  const grossProfit = netSales - cogs - wasteCost;
  const operatingExpenses = fixedExpenses + variableExpenses;
  const netProfit = grossProfit - operatingExpenses;
  const purchasesGross = purchasesNet + purchasesReturns;
  const cashOutflow = purchasesNet + operatingExpenses;

  return { grossProfit, operatingExpenses, netProfit, purchasesGross, cashOutflow };
}
