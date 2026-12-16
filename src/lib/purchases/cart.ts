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
