/**
 * تبدیل واحد خرید به واحد پایه و قیمت هر واحد پایه — خالص و قابل آزمون.
 * واحدهای پایه سیستم: g / ml / unit
 */

export type BaseUnit = "g" | "ml" | "unit";
export type PurchaseUnit = "g" | "kg" | "ml" | "L" | "unit" | "pack";

export interface ConvertedLine {
  quantity: number;
  unit_price: number;
  error?: string;
}

export function convertPurchaseLine(input: {
  quantity: number;
  unitPrice: number;
  unit: PurchaseUnit;
  baseUnit: BaseUnit;
  packBaseQuantity?: number | null;
}): ConvertedLine {
  const { quantity, unitPrice, unit, baseUnit, packBaseQuantity } = input;
  if (!Number.isFinite(quantity) || quantity <= 0) return { quantity: 0, unit_price: 0, error: "مقدار نامعتبر است." };
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return { quantity: 0, unit_price: 0, error: "قیمت واحد نامعتبر است." };

  if (unit === "kg") {
    if (baseUnit !== "g") return { quantity: 0, unit_price: 0, error: "واحد کیلوگرم برای این قلم مجاز نیست." };
    return { quantity: quantity * 1000, unit_price: unitPrice / 1000 };
  }
  if (unit === "L") {
    if (baseUnit !== "ml") return { quantity: 0, unit_price: 0, error: "واحد لیتر برای این قلم مجاز نیست." };
    return { quantity: quantity * 1000, unit_price: unitPrice / 1000 };
  }
  if (unit === "pack") {
    if (!packBaseQuantity || packBaseQuantity <= 0) {
      return { quantity: 0, unit_price: 0, error: "اندازه بسته را انتخاب کنید." };
    }
    return { quantity: quantity * packBaseQuantity, unit_price: unitPrice / packBaseQuantity };
  }
  if (unit !== baseUnit) {
    return { quantity: 0, unit_price: 0, error: "واحد انتخابی با واحد پایه قلم هم‌خوانی ندارد." };
  }
  return { quantity, unit_price: unitPrice };
}

/** فهرست واحدهای مجاز برای یک واحد پایه */
export function allowedPurchaseUnits(baseUnit: BaseUnit): PurchaseUnit[] {
  if (baseUnit === "g") return ["g", "kg", "pack"];
  if (baseUnit === "ml") return ["ml", "L", "pack"];
  return ["unit", "pack"];
}

export interface PreparedPurchaseLine {
  quantity: number;
  unit_price: number;
  line_total: number;
  error?: string;
}

/**
 * تبدیل و گرد کردن یکسان با پایگاه داده:
 * مقدار تا ۳ رقم اعشار، قیمت واحد تا ۴ رقم اعشار و جمع ردیف تا ۲ رقم اعشار.
 * همین مقادیر هم برای نمایش زنده و هم برای ارسال به RPC استفاده می‌شوند تا
 * جمع نمایش‌داده‌شده با جمع ثبت‌شده در فاکتور یکسان باشد.
 */
export function preparePurchaseLine(input: {
  quantity: number;
  unitPrice: number;
  unit: PurchaseUnit;
  baseUnit: BaseUnit;
  packBaseQuantity?: number | null;
}): PreparedPurchaseLine {
  const raw = convertPurchaseLine(input);
  if (raw.error) return { quantity: 0, unit_price: 0, line_total: 0, error: raw.error };
  const quantity = Math.round(raw.quantity * 1000) / 1000;
  const unit_price = Math.round(raw.unit_price * 10000) / 10000;
  if (!(quantity > 0)) {
    return { quantity: 0, unit_price: 0, line_total: 0, error: "مقدار نامعتبر است." };
  }
  const line_total = Math.round(quantity * unit_price * 100) / 100;
  return { quantity, unit_price, line_total };
}
