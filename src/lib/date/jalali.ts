/**
 * تاریخ جلالی (هجری شمسی) برای نمایش در رابط کاربری.
 *
 * قواعد پروژه:
 *  - در پایگاه داده، زمان‌ها به صورت UTC ذخیره می‌شوند (میلادی).
 *  - برای نمایش و گزارش‌گیری روزانه، زمان به وقت تهران تبدیل می‌شود.
 *  - ایران از سال ۲۰۲۲ ساعت تابستانی ندارد، اما همچنان از `Intl`
 *    با منطقه زمانی `Asia/Tehran` استفاده می‌کنیم تا در برابر تغییرات
 *      آینده مقاوم باشد.
 *
 * تبدیل تقویم توسط کتابخانه `jalaali-js` (الگوریتم Borkowski، بدون وابستگی) انجام می‌شود
 * و این ماژول فقط لایه نمایش/قالب‌بندی را روی آن می‌سازد.
 */

import { isLeapJalaaliYear, jalaaliMonthLength, toJalaali, toGregorian } from "jalaali-js";

export interface JalaliDate {
  jy: number;
  jm: number;
  jd: number;
}

export interface GregorianDate {
  gy: number;
  gm: number;
  gd: number;
}

export type DateInput = Date | string | number;

export const DEFAULT_TIMEZONE = "Asia/Tehran";

/** نام ماه‌های تقویم جلالی (۱ تا ۱۲). */
export const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

/** نام روزهای هفته. ترتیب از یکشنبه آغاز می‌شود چون شاخص هفته از یکشنبه = 0 است. */
export const WEEKDAYS = [
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنج‌شنبه",
  "جمعه",
  "شنبه",
] as const;

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: DEFAULT_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: DEFAULT_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const weekdayFormatter = new Intl.DateTimeFormat("fa-IR", {
  timeZone: DEFAULT_TIMEZONE,
  weekday: "long",
});

function toDate(input: DateInput): Date {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`تاریخ نامعتبر است: ${String(input)}`);
  }
  return date;
}

/**
 * تاریخ میلادیِ روز جاری در منطقه زمانی تهران.
 * خروجی: `{ gy, gm, gd }`
 */
export function toTehranGregorian(input: DateInput): GregorianDate {
  const parts = dateFormatter.formatToParts(toDate(input));
  const pick = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type);
    if (!found) throw new Error(`بخش ${type} در خروجی تاریخ یافت نشد`);
    return Number(found.value);
  };
  return { gy: pick("year"), gm: pick("month"), gd: pick("day") };
}

/** تبدیل یک لحظه (UTC) به تاریخ جلالی به وقت تهران. */
export function toJalali(input: DateInput): JalaliDate {
  const { gy, gm, gd } = toTehranGregorian(input);
  return toJalaali(gy, gm, gd);
}

/** تبدیل تاریخ جلالی به میلادی. */
export function jalaliToGregorian(jy: number, jm: number, jd: number): GregorianDate {
  return toGregorian(jy, jm, jd);
}

/** آیا سال جلالی کبیسه است؟ */
export function isJalaliLeapYear(jy: number): boolean {
  return isLeapJalaaliYear(jy);
}

/** تعداد روزهای یک ماه جلالی (۲۹ یا ۳۰). */
export function jalaliMonthDays(jy: number, jm: number): number {
  return jalaaliMonthLength(jy, jm);
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export interface FormatJalaliOptions {
  /** short => «۱۴۰۵/۱۰/۰۵» — long => «۵ دی ۱۴۰۵» */
  style?: "short" | "long";
  /** ارقام خروجی: فارسی (پیش‌فرض) یا لاتین */
  digits?: "fa" | "en";
  /** افزودن نام روز هفته در انتهای تاریخ */
  weekday?: boolean;
}

function applyDigits(value: string, digits: "fa" | "en"): string {
  if (digits === "en") return value;
  return value.replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

/**
 * قالب‌بندی تاریخ جلالی.
 *
 * - formatJalali("2026-12-16T10:00:00Z") => «۱۴۰۵/۱۰/۰۵»
 * - formatJalali(..., { style: "long" })  => «۵ دی ۱۴۰۵»
 */
export function formatJalali(input: DateInput, options: FormatJalaliOptions = {}): string {
  const { style = "short", digits = "fa", weekday = false } = options;
  const { jy, jm, jd } = toJalali(input);

  let result: string;
  if (style === "short") {
    result = `${jy}/${pad(jm)}/${pad(jd)}`;
  } else {
    result = `${jd} ${JALALI_MONTHS[jm - 1]} ${jy}`;
  }

  result = applyDigits(result, digits);

  if (weekday) {
    const wd = weekdayFormatter.format(toDate(input));
    result = `${wd} ${result}`;
  }

  return result;
}

/** ساعت محلی تهران به صورت «۱۴:۳۰». */
export function formatTehranTime(input: DateInput, digits: "fa" | "en" = "fa"): string {
  const parts = timeFormatter.formatToParts(toDate(input));
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return applyDigits(`${pick("hour")}:${pick("minute")}`, digits);
}

/** تاریخ و ساعت جلالی کامل: «۵ دی ۱۴۰۵ — ۱۴:۳۰» */
export function formatJalaliDateTime(input: DateInput, digits: "fa" | "en" = "fa"): string {
  return `${formatJalali(input, { style: "long", digits })} — ${formatTehranTime(input, digits)}`;
}

/**
 * کلید روز به وقت تهران به شکل `YYYY-MM-DD` (ارقام لاتین).
 * برای گروه‌بندی داده‌ها در گزارش‌ها و کلیدهای ذخیره‌سازی استفاده می‌شود.
 */
export function tehranDayKey(input: DateInput): string {
  const { gy, gm, gd } = toTehranGregorian(input);
  return `${gy}-${pad(gm)}-${pad(gd)}`;
}

/** شاخص روز هفته به وقت تهران؛ ۰ = یکشنبه ... ۶ = شنبه. */
export function tehranWeekdayIndex(input: DateInput): number {
  const { gy, gm, gd } = toTehranGregorian(input);
  // روز هفته فقط به تاریخ تقویمی بستگی دارد؛ بر همان اساس محاسبه می‌شود.
  return new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay();
}
