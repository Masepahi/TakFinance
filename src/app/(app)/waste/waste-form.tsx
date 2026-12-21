"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatToman } from "@/lib/format/numbers";
import { recordWasteAction } from "./actions";

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

const CATS: Array<{ code: string; label: string }> = [
  { code: "spoiled", label: "فاسد" },
  { code: "expired", label: "منقضی" },
  { code: "mistake", label: "اشتباه تهیه" },
  { code: "spilled", label: "ریختن" },
  { code: "staff", label: "مصرف پرسنل" },
  { code: "testing", label: "تست" },
  { code: "other", label: "سایر" },
];

export interface WasteIngredient { id: string; name: string; unit: string; }
export interface WasteProduct { id: string; name: string; cost: number | null; }

/**
 * فرم ثبت ضایعات: مواد اولیه (کسر خودکار موجودی) یا محصولات فروشی
 * (بدون تغییر موجودی؛ هزینه بر اساس بهای تمام‌شده محصول).
 */
export function WasteForm({
  ingredients,
  products,
}: {
  ingredients: WasteIngredient[];
  products: WasteProduct[];
}) {
  const [targetType, setTargetType] = useState<"ingredient" | "product">("ingredient");
  const [ingredientId, setIngredientId] = useState(ingredients[0]?.id ?? "");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [category, setCategory] = useState("spoiled");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");

  const selectedProduct = products.find((p) => p.id === productId);
  const UNIT: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
  const selectedIngredient = ingredients.find((i) => i.id === ingredientId);

  return (
    <form action={recordWasteAction} className="space-y-2.5">
      <input type="hidden" name="targetType" value={targetType} />

      <label className="block text-xs">
        <span className="mb-1 block font-medium">نوع ضایعات</span>
        <select value={targetType} onChange={(e) => setTargetType(e.target.value as "ingredient" | "product")} className={inputCls}>
          <option value="ingredient">مواد اولیه (کسر از موجودی)</option>
          <option value="product">محصولات فروشی (بدون تغییر موجودی)</option>
        </select>
      </label>

      {targetType === "ingredient" ? (
        <label className="block text-xs">
          <span className="mb-1 block font-medium">ماده اولیه</span>
          <select name="ingredientId" required value={ingredientId} onChange={(e) => setIngredientId(e.target.value)} className={inputCls}>
            {ingredients.map((i) => (
              <option key={i.id} value={i.id}>{i.name} ({UNIT[i.unit] ?? i.unit})</option>
            ))}
          </select>
        </label>
      ) : (
        <label className="block text-xs">
          <span className="mb-1 block font-medium">محصول فروشی</span>
          <select name="productId" required value={productId} onChange={(e) => setProductId(e.target.value)} className={inputCls}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <span className="mt-1 block text-[11px] text-muted">
            {selectedProduct
              ? selectedProduct.cost !== null
                ? `بهای تمام‌شده: ${formatToman(selectedProduct.cost)} — هزینه ضایعات بر اساس همین مقدار ثبت می‌شود.`
                : "بهای تمام‌شده این محصول نامشخص است؛ هزینه ضایعات صفر ثبت می‌شود."
              : "محصولی یافت نشد."}
          </span>
        </label>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs">
          <span className="mb-1 block font-medium">دسته</span>
          <select name="category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
            {CATS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </select>
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-medium">
            مقدار {targetType === "ingredient" && selectedIngredient ? `(${UNIT[selectedIngredient.unit] ?? selectedIngredient.unit})` : "(عدد)"}
          </span>
          <input
            name="quantity"
            required
            dir="ltr"
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder={targetType === "ingredient" ? "مقدار به واحد پایه" : "تعداد محصول"}
            className={inputCls}
          />
        </label>
      </div>

      <label className="block text-xs">
        <span className="mb-1 block font-medium">دلیل / توضیح (الزامی)</span>
        <input
          name="reason"
          required
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="مثلاً اشتباه تهیه یا نگهداری"
          className={inputCls}
        />
      </label>

      <SubmitButton pendingText="در حال ثبت…" className="w-full rounded-lg bg-primary px-4 py-2.5 text-xs font-medium text-primary-fg hover:bg-primary-hover">
        <Trash2 className="h-4 w-4" /> ثبت ضایعات
      </SubmitButton>
      {targetType === "product" ? (
        <p className="text-[11px] leading-5 text-muted">
          ضایعات محصول فروشی فقط در گزارش هزینه/پرت لحاظ می‌شود و موجودی انبار را تغییر نمی‌دهد (محصولات موجودی فیزیکی ندارند).
        </p>
      ) : null}
    </form>
  );
}
