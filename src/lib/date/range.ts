/**
 * بازه‌های تاریخ به وقت تهران (Asia/Tehran).
 * ایران از سال ۲۰۲۲ ساعت تابستانی ندارد؛ آفست ثابت +۰۳:۳۰ دقیقه است.
 * ذخیره‌سازی همیشه UTC است و مرز روز بر اساس وقت تهران محاسبه می‌شود.
 */

export const TEHRAN_OFFSET_MINUTES = 210; // +03:30
const DAY_MS = 24 * 60 * 60 * 1000;

const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** کلید روز تهران به شکل yyyy-mm-dd (میلادی) */
export function tehranTodayKey(now: Date = new Date()): string {
  return dayKeyFormatter.format(now);
}

/** یک روز به کلید yyyy-mm-dd اضافه/کم می‌کند */
export function shiftDayKey(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d) + days * DAY_MS;
  const date = new Date(utc);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** بازه UTC معادل یک روز تهران: start شامل، end غیرشامل */
export function tehranDayBounds(dayKey: string): { start: Date; end: Date } {
  const [y, m, d] = dayKey.split("-").map(Number);
  const startMs =
    Date.UTC(y, m - 1, d) - TEHRAN_OFFSET_MINUTES * 60 * 1000;
  return {
    start: new Date(startMs),
    end: new Date(startMs + DAY_MS),
  };
}

/** بازه UTC یک بازه بسته روزهای تهران [fromKey, toKey] */
export function tehranRangeBounds(fromKey: string, toKey: string): {
  start: Date;
  end: Date;
  days: number;
} {
  const from = tehranDayBounds(fromKey);
  const to = tehranDayBounds(toKey);
  const days =
    Math.round((to.end.getTime() - from.start.getTime()) / DAY_MS) - 1;
  // end را ابتدای روز بعد از to قرار می‌دهیم تا کل روز to شامل شود
  return { start: from.start, end: to.end, days: Math.max(days, 1) };
}

/** روز اول ماه شمسی (یا میلادی) جاری تهران به شکل yyyy-mm-dd */
export function tehranMonthStartKey(now: Date = new Date()): string {
  return `${tehranTodayKey(now).slice(0, 8)}01`;
}

/** ساعت تهران (۰ تا ۲۳) برای یک زمان ISO */
export function tehranHour(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  return Number(parts.find((p) => p.type === "hour")?.value ?? 0);
}

/** فهرست کلید روزهای تهران از startKey تا endKey (شامل هر دو) */
export function enumerateDayKeys(startKey: string, endKey: string): string[] {
  const keys: string[] = [];
  let cursor = startKey;
  let guard = 0;
  while (cursor <= endKey && guard < 400) {
    keys.push(cursor);
    cursor = shiftDayKey(cursor, 1);
    guard++;
  }
  return keys;
}

/** اعتبارسنجی ساده کلید تاریخ */
export function isValidDayKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}
