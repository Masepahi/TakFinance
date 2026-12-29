"use client";

import { useActionState, useMemo, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { ChipGroup } from "@/components/ui/chip-group";
import { DebouncedSearchInput } from "@/components/ui/debounced-search";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { formatToman } from "@/lib/format/numbers";
import { recordWasteAction } from "./actions";

// دسته «مصرف پرسنل» عمداً اینجا نیست: از کارت جداگانهٔ «مصرف پرسنل» با دستهٔ قفل ثبت می‌شود
const CATS: Array<{ code: string; label: string }> = [
  { code: "spoiled", label: "فاسد" },
  { code: "expired", label: "منقضی" },
  { code: "mistake", label: "اشتباه تهیه" },
  { code: "spilled", label: "ریختن" },
  { code: "testing", label: "تست" },
  { code: "other", label: "سایر" },
];

export interface WasteIngredient { id: string; name: string; unit: string; }
export interface WasteProduct { id: string; name: string; cost: number | null; }

const UNIT: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };

/**
 * فرم ثبت ضایعات: مواد اولیه (کسر خودکار موجودی) یا محصولات فروشی
 * (بدون تغییر موجودی؛ هزینه بر اساس بهای تمام‌شده محصول).
 * - انتخاب ماده/محصول با جست‌وجوی زنده (جای لیست کشویی بلند).
 * - دسته‌ها به شکل چیپ.
 * - دلیل اختیاری است؛ اگر خالی بماند سرور برچسب دسته را ثبت می‌کند.
 * - با `lockedCategory` (مثل «مصرف پرسنل») دسته قفل می‌شود و چیپ دسته
 *   نمایش داده نمی‌شود؛ با `submitLabel` متن دکمهٔ ثبت تغییر می‌کند.
 * پس از ثبت موفق، مقدار و دلیل برای ثبت بعدی پاک می‌شود.
 */
export function WasteForm({
  ingredients,
  products,
  lockedCategory,
  submitLabel,
}: {
  ingredients: WasteIngredient[];
  products: WasteProduct[];
  /** اگر ست شد، دسته قفل است و چیپ دسته نمایش داده نمی‌شود (مثلاً staff) */
  lockedCategory?: string;
  /** متن دکمهٔ ثبت (پیش‌فرض «ثبت ضایعات») */
  submitLabel?: string;
}) {
  const [targetType, setTargetType] = useState<"ingredient" | "product">("ingredient");
  const [ingredientId, setIngredientId] = useState("");
  const [productId, setProductId] = useState("");
  const [category, setCategory] = useState(lockedCategory ?? "spoiled");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  // جست‌وجوی زنده در فهرست مواد/محصولات (Debounce مشترک با بقیه صفحات)
  const [searchText, setSearchText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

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

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId],
  );
  const selectedIngredient = useMemo(
    () => ingredients.find((i) => i.id === ingredientId),
    [ingredients, ingredientId],
  );
  const filtered = useMemo(() => {
    const query = searchQuery.trim();
    if (targetType === "ingredient") {
      if (!query) return ingredients;
      return ingredients.filter((i) => i.name.includes(query));
    }
    if (!query) return products;
    return products.filter((p) => p.name.includes(query));
  }, [ingredients, products, targetType, searchQuery]);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="ingredientId" value={ingredientId} />
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="category" value={category} />

      {/* نوع ضایعات به شکل چیپ — دو حالت واضح */}
      <div className="text-xs">
        <Label className="mb-1 block">نوع ضایعات</Label>
        <ChipGroup
          ariaLabel="نوع ضایعات"
          value={targetType}
          onValueChange={(v) => setTargetType(v)}
          className="grid grid-cols-2 gap-1.5"
          size="lg"
          options={[
            { value: "ingredient", label: "مواد اولیه (کسر از موجودی)" },
            { value: "product", label: "محصولات فروشی" },
          ]}
        />
      </div>

      {/* انتخاب ماده/محصول با جست‌وجوی زنده — جای لیست کشویی بلند */}
      <div className="space-y-1.5">
        <DebouncedSearchInput
          value={searchText}
          committed={searchQuery}
          onChange={setSearchText}
          onCommit={setSearchQuery}
          label={targetType === "ingredient" ? "ماده اولیه (جست‌وجو کنید)" : "محصول فروشی (جست‌وجو کنید)"}
          placeholder="مثلاً شیر، شکر، کاپوچینو…"
          className="pb-5"
        />
        <div className="max-h-[190px] overflow-y-auto rounded-lg border border-border bg-background">
          {filtered.length === 0 ? (
            <p className="px-3 py-5 text-center text-xs text-muted">
              هیچ موردی با عبارت «{searchQuery}» پیدا نشد.
            </p>
          ) : (
            <ul>
              {filtered.map((item) => {
                const active = targetType === "ingredient" ? item.id === ingredientId : item.id === productId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => (targetType === "ingredient" ? setIngredientId(item.id) : setProductId(item.id))}
                      aria-pressed={active}
                      className={`flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-start text-xs transition-colors last:border-0 ${
                        active
                          ? "bg-primary-soft font-semibold text-primary"
                          : "hover:bg-neutral-100"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {active ? <Check aria-hidden className="h-3.5 w-3.5 shrink-0" /> : null}
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted">
                        {"unit" in item
                          ? UNIT[item.unit] ?? item.unit
                          : item.cost !== null
                            ? formatToman(item.cost)
                            : "—"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <p className="text-[11px] text-muted">
          {targetType === "ingredient" ? (
            selectedIngredient
              ? `ماده انتخابی: ${selectedIngredient.name} — مقدار به ${UNIT[selectedIngredient.unit] ?? selectedIngredient.unit}`
              : "برای شروع، یک ماده را از فهرست بالا انتخاب کنید."
          ) : (
            selectedProduct
              ? selectedProduct.cost !== null
                ? `محصول انتخابی: ${selectedProduct.name} — هزینه ضایعات بر اساس بهای تمام‌شده (${formatToman(selectedProduct.cost)}) ثبت می‌شود.`
                : `محصول انتخابی: ${selectedProduct.name} — بهای تمام‌شده نامشخص؛ هزینه صفر ثبت می‌شود.`
              : "برای شروع، یک محصول را از فهرست بالا انتخاب کنید."
          )}
        </p>
      </div>

      <div className="grid gap-2">
        {lockedCategory ? null : (
          <div className="text-xs">
            <Label className="mb-1 block">دسته</Label>
            <ChipGroup
              ariaLabel="دسته ضایعات"
              value={category}
              onValueChange={(v) => setCategory(v)}
              options={CATS.map((c) => ({ value: c.code, label: c.label }))}
            />
            <p className="mt-1.5 text-[11px] text-muted">
              مصرف پرسنل؟ از{" "}
              <a href="#staff-consumption" className="text-primary underline">
                کارت «مصرف پرسنل»
              </a>{" "}
              ثبت می‌شود.
            </p>
          </div>
        )}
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
        <Label htmlFor="waste-reason" className="mb-1 block">
          {lockedCategory === "staff" ? "مصرف‌کننده (اختیاری)" : "دلیل / توضیح (اختیاری)"}
        </Label>
        <Input
          id="waste-reason"
          name="reason"
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={lockedCategory === "staff" ? "نام مصرف‌کننده؛ خالی بماند «مصرف پرسنل» ثبت می‌شود" : "اگر خالی بماند، نام دسته ثبت می‌شود"}
        />
      </div>

      <FormError message={state.error} />

      <SubmitButton pendingText="در حال ثبت…" className="w-full">
        <Trash2 className="size-4" /> {submitLabel ?? "ثبت ضایعات"}
      </SubmitButton>
      {targetType === "product" ? (
        <p className="text-[11px] leading-5 text-muted">
          ضایعات محصول فروشی فقط در گزارش هزینه/پرت لحاظ می‌شود و موجودی انبار را تغییر نمی‌دهد (محصولات موجودی فیزیکی ندارند).
        </p>
      ) : null}
    </form>
  );
}
