"use client";

import { useActionState, useMemo, useState } from "react";
import { ArrowDownUp, Check } from "lucide-react";
import { DebouncedSearchInput } from "@/components/ui/debounced-search";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { formatNumber } from "@/lib/format/numbers";
import { parseNumberInput } from "@/lib/format/parse";
import { adjustInventoryAction } from "./actions";

export interface AdjustIngredient {
  id: string;
  name: string;
  unit: string;
  currentQty: number;
}

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };

/**
 * فرم اصلاح موجودی — فقط بر اساس مقدار واقعی به واحد پایه هر ماده.
 * (باز/بسته بسته‌بندی هیچ نقشی در مدیریت موجودی ندارد.)
 * پیش از ثبت، مقدار نهایی به کاربر نمایش داده می‌شود و منفی شدن مسدود است.
 * پاسخ اکشن با toast گزارش می‌شود؛ پس از ثبت موفق مقدار و دلیل پاک می‌شوند.
 */
export function AdjustForm({
  ingredients,
  today,
  presetId,
}: {
  ingredients: AdjustIngredient[];
  today: string;
  presetId?: string;
}) {
  const [ingredientId, setIngredientId] = useState(presetId ?? ingredients[0]?.id ?? "");
  const [direction, setDirection] = useState<"increase" | "decrease">("increase");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  // جست‌وجوی زنده در فهرست مواد (Debounce مشترک با بقیه صفحات)
  const [searchText, setSearchText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // پس از ثبت موفق، مقدار و دلیل برای اصلاح بعدی پاک می‌شوند (در مسیر خود اکشن)
  const [state, formAction] = useActionState(
    async (prev: ActionState, formData: FormData) => {
      const result = await adjustInventoryAction(prev, formData);
      if (result.success) {
        setAmount("");
        setReason("");
      }
      return result;
    },
    initialActionState,
  );
  useActionToast(state);

  const selected = useMemo(
    () => ingredients.find((i) => i.id === ingredientId),
    [ingredients, ingredientId],
  );
  const filtered = useMemo(() => {
    const query = searchQuery.trim();
    if (!query) return ingredients;
    return ingredients.filter((i) => i.name.includes(query));
  }, [ingredients, searchQuery]);
  const amountNum = parseNumberInput(amount);
  const parsedAmount = Number.isFinite(amountNum) && amountNum > 0 ? amountNum : 0;
  const delta = direction === "increase" ? parsedAmount : -parsedAmount;
  const finalQty = selected ? selected.currentQty + delta : 0;
  const negative = finalQty < 0;
  const valid = Boolean(selected) && parsedAmount > 0 && !negative && reason.trim().length >= 2;

  return (
    <form action={formAction} className="space-y-3">
      {/* انتخاب ماده با جست‌وجوی زنده — جایگزین لیبل کشویی بلند */}
      <div className="space-y-1.5">
        <DebouncedSearchInput
          value={searchText}
          committed={searchQuery}
          onChange={setSearchText}
          onCommit={setSearchQuery}
          label="نام قلم (جست‌وجو کنید)"
          placeholder="مثلاً شیر، شکر، دانه قهوه…"
          className="pb-5"
        />
        <div className="max-h-[190px] overflow-y-auto rounded-lg border border-border bg-background">
          {filtered.length === 0 ? (
            <p className="px-3 py-5 text-center text-xs text-muted">
              هیچ ماده‌ای با عبارت «{searchQuery}» پیدا نشد.
            </p>
          ) : (
            <ul>
              {filtered.map((i) => {
                const active = i.id === ingredientId;
                return (
                  <li key={i.id}>
                    <button
                      type="button"
                      onClick={() => setIngredientId(i.id)}
                      aria-pressed={active}
                      className={`flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-start text-xs transition-colors last:border-0 ${
                        active
                          ? "bg-primary-soft font-semibold text-primary"
                          : "hover:bg-neutral-100"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {active ? <Check aria-hidden className="h-3.5 w-3.5 shrink-0" /> : null}
                        <span className="truncate">{i.name}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted">
                        {formatNumber(i.currentQty, { fractionDigits: 3 })} {UNIT_LABELS[i.unit] ?? i.unit}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <input type="hidden" name="ingredientId" value={ingredientId} />
        <p className="text-[11px] text-muted">
          {selected
            ? `ماده انتخابی: ${selected.name} — موجودی فعلی ${formatNumber(selected.currentQty, { fractionDigits: 3 })} ${UNIT_LABELS[selected.unit] ?? selected.unit}`
            : "برای شروع، یک ماده را از فهرست بالا انتخاب کنید."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="text-xs">
          <Label htmlFor="adjust-direction" className="mb-1 block">نوع اصلاح</Label>
          <NativeSelect
            id="adjust-direction"
            name="direction"
            className="w-full"
            value={direction}
            onChange={(event) => setDirection(event.target.value as "increase" | "decrease")}
          >
            <option value="increase">افزایش</option>
            <option value="decrease">کاهش</option>
          </NativeSelect>
        </div>
        <div className="text-xs">
          <Label htmlFor="adjust-amount" className="mb-1 block">
            مقدار اصلاح {selected ? `(${UNIT_LABELS[selected.unit] ?? selected.unit})` : ""}
          </Label>
          <Input
            id="adjust-amount"
            name="amount"
            dir="ltr"
            inputMode="decimal"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder={direction === "increase" ? "مثلاً 500" : "مثلاً 200"}
          />
        </div>
      </div>

      <div
        className={`rounded-lg border px-3 py-2 text-xs ${
          negative
            ? "border-danger/30 bg-danger-soft text-danger"
            : parsedAmount > 0
              ? "border-success/30 bg-success-soft text-success"
              : "border-border bg-background text-muted"
        }`}
      >
        مقدار نهایی پس از اصلاح:{" "}
        <span className="font-semibold">
          {selected ? formatNumber(finalQty, { fractionDigits: 3 }) : "—"}{" "}
          {selected ? UNIT_LABELS[selected.unit] ?? selected.unit : ""}
        </span>
        {negative ? <p className="mt-1">موجودی نمی‌تواند منفی شود؛ مقدار کاهش را کم کنید.</p> : null}
      </div>

      <JalaliDateInput name="adjustedDate" defaultValue={today} label="تاریخ اصلاح" />

      <div className="text-xs">
        <Label htmlFor="adjust-reason" className="mb-1 block">دلیل اصلاح</Label>
        <Input
          id="adjust-reason"
          name="reason"
          required
          maxLength={200}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="مثلاً شمارش فیزیکی پایان روز"
        />
      </div>

      <FormError message={state.error} />

      <SubmitButton pendingText="در حال ثبت…" disabled={!valid} className="w-full">
        <ArrowDownUp className="size-4" /> ثبت اصلاح موجودی
      </SubmitButton>
    </form>
  );
}
