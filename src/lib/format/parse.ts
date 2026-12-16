import { toEnDigits } from "./digits";

/** تبدیل ورودی کاربر (با ارقام فارسی/عربی، جداکننده هزارگان و فاصله) به عدد */
export function parseNumberInput(value: unknown): number {
  if (typeof value === "number") return value;
  if (value === null || value === undefined) return Number.NaN;
  const raw = toEnDigits(String(value))
    .replace(/[,\s٬،_]/g, "")
    .trim();
  if (raw === "") return Number.NaN;
  const num = Number(raw);
  return Number.isFinite(num) ? num : Number.NaN;
}

/** تبدیل رشته تاریخ میلادی yyyy-mm-dd به Date یا null */
export function parseDateInput(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return null;
  }
  const date = new Date(`${value.trim()}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** بررسی UUID ساده */
export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

/** متن تمیز و محدودشده از FormData */
export function formText(formData: FormData, key: string, maxLength = 500): string {
  return String(formData.get(key) ?? "")
    .trim()
    .slice(0, maxLength);
}
