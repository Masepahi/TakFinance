"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatNumber } from "@/lib/format/numbers";
import { createPurchaseAction } from "./actions";

export interface PurchaseFormOption {
  id: string;
  name: string;
  extra?: string;
  unit?: string;
}
interface Line {
  ingredient_id: string;
  quantity: string;
  unit_price: string;
  unit: string;
  pack_size_id: string;
  package_count: string;
}
const UNIT_LABEL: Record<string, string> = { g: "گرم", kg: "کیلوگرم", ml: "میلی‌لیتر", L: "لیتر", unit: "عدد", pack: "بسته" };
function unitOptions(base: string): string[] {
  if (base === "g") return ["g", "kg", "pack"];
  if (base === "ml") return ["ml", "L", "pack"];
  return ["unit", "pack"];
}

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

export function PurchaseForm({
  ingredients,
  suppliers,
  paymentMethods,
  packSizesByIngredient,
  today,
}: {
  ingredients: PurchaseFormOption[];
  suppliers: PurchaseFormOption[];
  paymentMethods: PurchaseFormOption[];
  packSizesByIngredient: Record<string, Array<{ id: string; label: string; base_quantity: number }>>;
  today: string;
}) {
  const firstBase = ingredients[0]?.unit ?? "g";
  const [lines, setLines] = useState<Line[]>([
    { ingredient_id: ingredients[0]?.id ?? "", quantity: "", unit_price: "", unit: unitOptions(firstBase)[0], pack_size_id: "", package_count: "1" },
  ]);
  const [paid, setPaid] = useState("");
  const [payMethod, setPayMethod] = useState(paymentMethods[0]?.id ?? "");

  const updateLine = (idx: number, patch: Partial<Line>) =>
    setLines((cur) => cur.map((line, i) => (i === idx ? { ...line, ...patch } : line)));

  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const toBase = (l: Line): { quantity: number; unit_price: number } | null => {
    const baseUnit = byId.get(l.ingredient_id)?.unit ?? "g";
    const qty = Number(l.quantity);
    const price = Number(l.unit_price);
    if (!l.ingredient_id || !(qty > 0) || !(price >= 0)) return null;
    if (l.unit === "kg" || l.unit === "L") {
      if ((l.unit === "kg" && baseUnit !== "g") || (l.unit === "L" && baseUnit !== "ml")) return null;
      return { quantity: qty * 1000, unit_price: price / 1000 };
    }
    if (l.unit === "pack") {
      const pack = (packSizesByIngredient[l.ingredient_id] ?? []).find((p) => p.id === l.pack_size_id);
      if (!pack || !(pack.base_quantity > 0)) return null;
      return { quantity: qty * pack.base_quantity, unit_price: price / pack.base_quantity };
    }
    return { quantity: qty, unit_price: price };
  };
  const parsedLines = lines
    .map((l) => ({ line: l, base: toBase(l) }))
    .filter((x): x is { line: Line; base: { quantity: number; unit_price: number } } => x.base !== null)
    .map(({ line, base }) => ({
      ingredient_id: line.ingredient_id,
      quantity: Math.round(base.quantity * 10000) / 10000,
      unit_price: Math.round(base.unit_price * 10000) / 10000,
      pack_size_id: line.unit === "pack" ? line.pack_size_id : null,
      package_count: Math.max(parseInt(line.package_count, 10) || 1, 1),
    }));
  const itemsTotal = lines.reduce((s, l) => {
    const base = toBase(l);
    return base ? s + base.quantity * base.unit_price : s;
  }, 0);
  const invalidLines = lines.filter((l) => String(l.quantity).trim() !== "" && toBase(l) === null).length;

  return (
    <form action={createPurchaseAction} className="space-y-3">
      <input type="hidden" name="items" value={JSON.stringify(parsedLines)} />
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs"><span className="mb-1 block font-medium">تأمین‌کننده</span>
          <select name="supplierId" className={inputCls}><option value="">بدون تأمین‌کننده</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
        <label className="text-xs"><span className="mb-1 block font-medium">تاریخ خرید</span>
          <input name="purchaseDate" type="date" defaultValue={today} className={inputCls} />
        </label>
        <label className="text-xs"><span className="mb-1 block font-medium">شماره فاکتور</span>
          <input name="invoiceNo" maxLength={60} className={inputCls} />
        </label>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-muted">اقلام خرید — مقدار و قیمت را به واحد دلخواه (گرم/کیلوگرم/لیتر/بسته) وارد کنید؛ به واحد پایه تبدیل می‌شود.</h3>
          <button type="button" onClick={() => setLines((c) => { const b = ingredients.find((i) => i.id === c[0]?.ingredient_id)?.unit ?? "g"; return [...c, { ingredient_id: ingredients[0]?.id ?? "", quantity: "", unit_price: "", unit: unitOptions(b)[0], pack_size_id: "", package_count: "1" }]; })} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground"><Plus className="h-3 w-3" /> قلم جدید</button>
        </div>
        {lines.map((line, idx) => {
          const packs = packSizesByIngredient[line.ingredient_id] ?? [];
          const baseUnit = byId.get(line.ingredient_id)?.unit ?? "g";
          const opts = unitOptions(baseUnit);
          return (
            <div key={idx} className="grid gap-2 rounded-lg border border-border bg-background p-2 sm:grid-cols-[1.8fr_0.8fr_0.8fr_1fr_1.2fr_0.7fr_auto]">
              <select aria-label="ماده" value={line.ingredient_id} onChange={(e) => { const b = byId.get(e.target.value)?.unit ?? "g"; updateLine(idx, { ingredient_id: e.target.value, pack_size_id: "", unit: unitOptions(b)[0] }); }} className={inputCls}>
                {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.extra})</option>)}
              </select>
              <input aria-label="مقدار" dir="ltr" inputMode="decimal" placeholder="مقدار" value={line.quantity} onChange={(e) => updateLine(idx, { quantity: e.target.value })} className={inputCls} />
              <select aria-label="واحد خرید" value={line.unit} onChange={(e) => updateLine(idx, { unit: e.target.value })} className={inputCls}>
                {opts.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
              </select>
              <input aria-label="قیمت هر واحد" dir="ltr" inputMode="decimal" placeholder={`قیمت هر ${UNIT_LABEL[line.unit] ?? ""}`} value={line.unit_price} onChange={(e) => updateLine(idx, { unit_price: e.target.value })} className={inputCls} />
              <select aria-label="اندازه بسته" value={line.pack_size_id} onChange={(e) => updateLine(idx, { pack_size_id: e.target.value, unit: e.target.value ? "pack" : line.unit })} className={inputCls}>
                <option value="">{line.unit === "pack" ? "انتخاب بسته (الزامی)" : "اندازه بسته"}</option>
                {packs.map((p) => <option key={p.id} value={p.id}>{p.label} ({p.base_quantity} {baseUnit === "g" ? "گرم" : baseUnit === "ml" ? "میلی‌لیتر" : "عدد"})</option>)}
              </select>
              <input aria-label="تعداد بسته" dir="ltr" inputMode="numeric" placeholder="بسته" value={line.package_count} onChange={(e) => updateLine(idx, { package_count: e.target.value })} className={inputCls} />
              <button type="button" aria-label="حذف قلم" onClick={() => setLines((c) => (c.length === 1 ? c : c.filter((_, i) => i !== idx)))} className="rounded-md border border-border bg-surface p-1.5 text-muted hover:text-danger"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          );
        })}
        {invalidLines > 0 ? <p className="text-[11px] text-danger">{invalidLines} قلم ناقص است (مقدار/قیمت یا انتخاب بسته برای واحد بسته‌ای).</p> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs"><span className="mb-1 block font-medium">هزینه ارسال (تومان)</span><input name="shippingAmount" dir="ltr" inputMode="decimal" defaultValue="" className={inputCls} /></label>
        <label className="text-xs"><span className="mb-1 block font-medium">تخفیف فاکتور (تومان)</span><input name="discountAmount" dir="ltr" inputMode="decimal" defaultValue="" className={inputCls} /></label>
        <label className="text-xs"><span className="mb-1 block font-medium">روش پرداخت</span>
          <select name="paymentMethodId" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={inputCls}>
            <option value="">بدون پرداخت (نسیه)</option>
            {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="text-xs"><span className="mb-1 block font-medium">مبلغ پرداختی (تومان)</span><input name="paidAmount" dir="ltr" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={formatNumber(itemsTotal)} className={inputCls} /></label>
        <label className="text-xs sm:col-span-2"><span className="mb-1 block font-medium">توضیح پرداخت / یادداشت فاکتور</span><input name="paymentNote" maxLength={200} className={inputCls} /></label>
      </div>
      <details className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
        <summary className="cursor-pointer font-medium text-foreground">یادداشت خرید</summary>
        <input name="note" maxLength={300} className={`${inputCls} mt-2`} placeholder="یادداشت اختیاری" />
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold">جمع اقلام: {formatNumber(itemsTotal)} تومان</p>
        <button type="submit" disabled={parsedLines.length === 0 || invalidLines > 0} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-50">ثبت خرید و افزایش موجودی</button>
      </div>
    </form>
  );
}
