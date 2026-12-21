"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp } from "lucide-react";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatNumber } from "@/lib/format/numbers";
import { parseNumberInput } from "@/lib/format/parse";
import { adjustInventoryAction } from "./actions";

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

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

  const selected = useMemo(
    () => ingredients.find((i) => i.id === ingredientId),
    [ingredients, ingredientId],
  );
  const amountNum = parseNumberInput(amount);
  const parsedAmount = Number.isFinite(amountNum) && amountNum > 0 ? amountNum : 0;
  const delta = direction === "increase" ? parsedAmount : -parsedAmount;
  const finalQty = selected ? selected.currentQty + delta : 0;
  const negative = finalQty < 0;
  const valid = Boolean(selected) && parsedAmount > 0 && !negative && reason.trim().length >= 2;

  return (
    <form action={adjustInventoryAction} className="space-y-2.5">
      <label className="block text-xs">
        <span className="mb-1 block font-medium">نام قلم</span>
        <select
          name="ingredientId"
          value={ingredientId}
          onChange={(event) => setIngredientId(event.target.value)}
          required
          className={inputCls}
        >
          {ingredients.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} — موجودی {formatNumber(i.currentQty, { fractionDigits: 3 })} {UNIT_LABELS[i.unit] ?? i.unit}
            </option>
          ))}
        </select>
      </label>

      <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
        <span className="text-muted">موجودی فعلی: </span>
        <span className="font-semibold">
          {selected ? `${formatNumber(selected.currentQty, { fractionDigits: 3 })} ${UNIT_LABELS[selected.unit] ?? selected.unit}` : "—"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs">
          <span className="mb-1 block font-medium">نوع اصلاح</span>
          <select
            name="direction"
            value={direction}
            onChange={(event) => setDirection(event.target.value as "increase" | "decrease")}
            className={inputCls}
          >
            <option value="increase">افزایش</option>
            <option value="decrease">کاهش</option>
          </select>
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-medium">
            مقدار اصلاح {selected ? `(${UNIT_LABELS[selected.unit] ?? selected.unit})` : ""}
          </span>
          <input
            name="amount"
            dir="ltr"
            inputMode="decimal"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder={direction === "increase" ? "مثلاً 500" : "مثلاً 200"}
            className={inputCls}
          />
        </label>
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

      <label className="block text-xs">
        <span className="mb-1 block font-medium">دلیل اصلاح</span>
        <input
          name="reason"
          required
          maxLength={200}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="مثلاً شمارش فیزیکی پایان روز"
          className={inputCls}
        />
      </label>

      <SubmitButton
        pendingText="در حال ثبت…"
        disabled={!valid}
        className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
      >
        <ArrowDownUp className="h-4 w-4" /> ثبت اصلاح موجودی
      </SubmitButton>
    </form>
  );
}
