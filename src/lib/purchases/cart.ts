import type { BaseUnit, PurchaseUnit } from "./convert";

/** یک قلم سبد خرید (مقادیر متنی مثل فرم) — خالص و قابل آزمون */
export interface PurchaseCartLine {
  key: string;
  ingredient_id: string;
  quantity: string;
  unit: PurchaseUnit;
  unit_price: string;
  pack_size_id: string;
  package_count: string;
  /** مبلغ کل قلم (تومان) — برای ورود دستی و حساب خودکار قیمت واحد */
  line_total?: string;
}

export function formatQuantityInput(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Math.round(value * 1000) / 1000);
}

/**
 * افزودن ماده اولیه به سبد خرید:
 *  - کلیک مجدد روی همان قلم (با واحد پایه) تعداد همان ردیف را یک واحد افزایش می‌دهد.
 *  - اقلام جدید با واحد پایه و قیمت میانگین فعلی (در صورت وجود) اضافه می‌شوند.
 */
export function addIngredientToCart(
  lines: PurchaseCartLine[],
  ingredient: { id: string; unit: BaseUnit; averageCost: number },
  newKey: string,
): PurchaseCartLine[] {
  const idx = lines.findIndex(
    (l) => l.ingredient_id === ingredient.id && l.unit === ingredient.unit && !l.pack_size_id,
  );
  if (idx >= 0) {
    return lines.map((line, i) =>
      i === idx
        ? { ...line, quantity: formatQuantityInput((Number(line.quantity) || 0) + 1) }
        : line,
    );
  }
  return [
    ...lines,
    {
      key: newKey,
      ingredient_id: ingredient.id,
      quantity: "1",
      unit: ingredient.unit,
      unit_price: ingredient.averageCost > 0 ? String(ingredient.averageCost) : "",
      pack_size_id: "",
      package_count: "1",
    },
  ];
}

export function changeCartLineQuantity(
  lines: PurchaseCartLine[],
  key: string,
  delta: number,
): PurchaseCartLine[] {
  return lines.map((line) =>
    line.key === key
      ? {
          ...line,
          quantity: formatQuantityInput(
            Math.max(0.001, (Number(line.quantity) || 0) + delta),
          ),
        }
      : line,
  );
}

export function removeCartLine(
  lines: PurchaseCartLine[],
  key: string,
): PurchaseCartLine[] {
  return lines.filter((line) => line.key !== key);
}

/**
 * مبلغ کل قلم از روی قیمت واحد و مقدار (گرد تا ۲ رقم اعشار مثل فاکتور).
 * خروجی null یعنی ورودی نامعتبر است (مقدار یا قیمت صفر/منفی/غیرعددی).
 */
export function lineTotalFromPrice(price: number, quantity: number): number | null {
  if (!Number.isFinite(price) || price < 0 || !Number.isFinite(quantity) || quantity <= 0) {
    return null;
  }
  return Math.round(price * quantity * 100) / 100;
}

/**
 * قیمت واحد از روی مبلغ کل قلم و مقدار (گرد تا ۴ رقم اعشار — همان
 * دقتی که پایگاه داده برای unit_price ذخیره می‌کند). این وارونهٔ
 * lineTotalFromPrice است تا ورود «مبلغ کل» خودکار «قیمت هر واحد» را بسازد.
 */
export function linePriceFromTotal(total: number, quantity: number): number | null {
  if (!Number.isFinite(total) || total < 0 || !Number.isFinite(quantity) || quantity <= 0) {
    return null;
  }
  return Math.round((total / quantity) * 10000) / 10000;
}
