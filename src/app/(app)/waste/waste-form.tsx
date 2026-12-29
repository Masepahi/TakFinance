"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { formatToman } from "@/lib/format/numbers";
import { recordWasteAction } from "./actions";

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

const UNIT: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };

/**
 * فرم ثبت ضایعات: مواد اولیه (کسر خودکار موجودی) یا محصولات فروشی
 * (بدون تغییر موجودی؛ هزینه بر اساس بهای تمام‌شده محصول).
 * پس از ثبت موفق، مقدار و دلیل برای ثبت بعدی پاک می‌شود.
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

  // پس از ثبت موفق، فیلدهای متنی برای ثبت بعدی پاک می‌شوند (در مسیر خود اکشن)
  const [state, formAction] = useActionState(
    async (prev: ActionState, formData: FormData) => {
      const result = await recordWasteAction(prev, formData);
      if (result.success) {
        setQuantity("");
        setReason("");
      }
      return result;
    },
    initialActionState,
  );
  useActionToast(state);

  const selectedProduct = products.find((p) => p.id === productId);
  const selectedIngredient = ingredients.find((i) => i.id === ingredientId);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="targetType" value={targetType} />

      <div className="text-xs">
        <Label htmlFor="waste-target-type" className="mb-1 block">نوع ضایعات</Label>
        <NativeSelect
          id="waste-target-type"
          className="w-full"
          value={targetType}
          onChange={(e) => setTargetType(e.target.value as "ingredient" | "product")}
        >
          <option value="ingredient">مواد اولیه (کسر از موجودی)</option>
          <option value="product">محصولات فروشی (بدون تغییر موجودی)</option>
        </NativeSelect>
      </div>

      {targetType === "ingredient" ? (
        <div className="text-xs">
          <Label htmlFor="waste-ingredient" className="mb-1 block">ماده اولیه</Label>
          <NativeSelect
            id="waste-ingredient"
            name="ingredientId"
            required
            className="w-full"
            value={ingredientId}
            onChange={(e) => setIngredientId(e.target.value)}
          >
            {ingredients.map((i) => (
              <option key={i.id} value={i.id}>{i.name} ({UNIT[i.unit] ?? i.unit})</option>
            ))}
          </NativeSelect>
        </div>
      ) : (
        <div className="text-xs">
          <Label htmlFor="waste-product" className="mb-1 block">محصول فروشی</Label>
          <NativeSelect
            id="waste-product"
            name="productId"
            required
            className="w-full"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </NativeSelect>
          <span className="mt-1 block text-[11px] text-muted">
            {selectedProduct
              ? selectedProduct.cost !== null
                ? `بهای تمام‌شده: ${formatToman(selectedProduct.cost)} — هزینه ضایعات بر اساس همین مقدار ثبت می‌شود.`
                : "بهای تمام‌شده این محصول نامشخص است؛ هزینه ضایعات صفر ثبت می‌شود."
              : "محصولی یافت نشد."}
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="text-xs">
          <Label htmlFor="waste-category" className="mb-1 block">دسته</Label>
          <NativeSelect
            id="waste-category"
            name="category"
            className="w-full"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {CATS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </NativeSelect>
        </div>
        <div className="text-xs">
          <Label htmlFor="waste-quantity" className="mb-1 block">
            مقدار {targetType === "ingredient" && selectedIngredient ? `(${UNIT[selectedIngredient.unit] ?? selectedIngredient.unit})` : "(عدد)"}
          </Label>
          <Input
            id="waste-quantity"
            name="quantity"
            required
            dir="ltr"
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder={targetType === "ingredient" ? "مقدار به واحد پایه" : "تعداد محصول"}
          />
        </div>
      </div>

      <div className="text-xs">
        <Label htmlFor="waste-reason" className="mb-1 block">دلیل / توضیح (الزامی)</Label>
        <Input
          id="waste-reason"
          name="reason"
          required
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="مثلاً اشتباه تهیه یا نگهداری"
        />
      </div>

      <FormError message={state.error} />

      <SubmitButton pendingText="در حال ثبت…" className="w-full">
        <Trash2 className="size-4" /> ثبت ضایعات
      </SubmitButton>
      {targetType === "product" ? (
        <p className="text-[11px] leading-5 text-muted">
          ضایعات محصول فروشی فقط در گزارش هزینه/پرت لحاظ می‌شود و موجودی انبار را تغییر نمی‌دهد (محصولات موجودی فیزیکی ندارند).
        </p>
      ) : null}
    </form>
  );
}
