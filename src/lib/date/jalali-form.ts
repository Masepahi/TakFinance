/**
 * ورودی تاریخ شمسی برای فرم‌ها — خالص و مشترک بین کلاینت و سرور.
 *
 * قرارداد: کاربر تاریخ را به صورت «۱۴۰۵/۰۹/۲۶» (ارقام فارسی یا لاتین،
 * جداکننده / یا -) وارد می‌کند؛ سرور همان رشته را به کلید میلادی
 * «yyyy-mm-dd» تبدیل و اعتبارسنجی می‌کند. نمایش همیشه شمسی است.
 */

import { toEnDigits } from "@/lib/format/digits";
import { jalaliToGregorian, jalaliMonthDays, toJalali, type JalaliDate } from "./jalali";

/** قالب نمایشی/ورودی تاریخ شمسی: 1405/09/26 (ارقام لاتین برای یکپارچگی) */
export function formatJalaliInput(date: JalaliDate): string {
  const m = String(date.jm).padStart(2, "0");
  const d = String(date.jd).padStart(2, "0");
  return `${date.jy}/${m}/${d}`;
}

/** کلید میلادی روز جاری تهران → ورودی شمسی (پیش‌فرض فرم‌ها) */
export function todayJalaliInput(now: Date = new Date()): string {
  return formatJalaliInput(toJalali(now));
}

/** اعتبارسنجی و تبدیل ورودی کاربر به تاریخ جلالی؛ در صورت نامعتبری null */
export function parseJalaliInput(raw: unknown): JalaliDate | null {
  if (typeof raw !== "string") return null;
  const text = toEnDigits(raw).trim().replace(/[.-]/g, "/");
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(text);
  if (!match) return null;
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (jy < 1200 || jy > 1600 || jm < 1 || jm > 12) return null;
  if (jd < 1 || jd > jalaliMonthDays(jy, jm)) return null;
  try {
    jalaliToGregorian(jy, jm, jd);
  } catch {
    return null;
  }
  return { jy, jm, jd };
}

/**
 * تبدیل ورودی شمسی به کلید میلادی «yyyy-mm-dd» برای پایگاه داده.
 * ورودی نامعتبر → null (سرور باید خطا برگرداند؛ هرگز تاریخ جایگزین بی‌صدا نسازد).
 */
export function jalaliInputToGregorianKey(raw: unknown): string | null {
  const date = parseJalaliInput(raw);
  if (!date) return null;
  const { gy, gm, gd } = jalaliToGregorian(date.jy, date.jm, date.jd);
  return `${gy}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}

/** کلید میلادی «yyyy-mm-dd» → ورودی شمسی برای نمایش در فرم */
export function gregorianKeyToJalaliInput(key: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const date = new Date(`${key}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return formatJalaliInput(toJalali(date));
}
