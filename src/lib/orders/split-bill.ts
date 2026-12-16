/** تقسیم دنگی صورت‌حساب بین چند نفر — خالص و قابل آزمون */

export interface BillSplitResult {
  shares: number[];
  error?: string;
}

/**
 * مبلغ کل را دقیقاً بین نفرات تقسیم می‌کند. محاسبه بر حسب سنت (دو رقم اعشار)
 * انجام می‌شود و باقی‌مانده به‌صورت شفاف به نفرات اول اضافه می‌شود تا جمع
 * سهم‌ها دقیقاً برابر مبلغ کل باشد.
 */
export function splitBill(total: number, people: number): BillSplitResult {
  if (!Number.isInteger(people) || people < 1 || people > 100) {
    return { shares: [], error: "تعداد نفرات باید عددی صحیح بین ۱ تا ۱۰۰ باشد." };
  }
  if (!Number.isFinite(total) || total < 0) {
    return { shares: [], error: "مبلغ صورت‌حساب نامعتبر است." };
  }
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / people);
  const remainder = cents - base * people;
  const shares: number[] = [];
  for (let i = 0; i < people; i++) {
    shares.push((base + (i < remainder ? 1 : 0)) / 100);
  }
  return { shares };
}
