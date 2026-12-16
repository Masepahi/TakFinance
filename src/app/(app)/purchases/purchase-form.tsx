"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatNumber } from "@/lib/format/numbers";
import { createPurchaseAction } from "./actions";

export interface PurchaseFormOption {
  id: string;
  name: string;
  extra?: string;
}
interface Line {
  ingredient_id: string;
  quantity: string;
  unit_price: string;
  pack_size_id: string;
  package_count: string;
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
  const [lines, setLines] = useState<Line[]>([
    { ingredient_id: ingredients[0]?.id ?? "", quantity: "", unit_price: "", pack_size_id: "", package_count: "1" },
  ]);
  const [paid, setPaid] = useState("");
  const [payMethod, setPayMethod] = useState(paymentMethods[0]?.id ?? "");

  const updateLine = (idx: number, patch: Partial<Line>) =>
    setLines((cur) => cur.map((line, i) => (i === idx ? { ...line, ...patch } : line)));

  const parsedLines = lines
    .filter((l) => l.ingredient_id && Number(l.quantity) > 0)
    .map((l) => ({
      ingredient_id: l.ingredient_id,
      quantity: Number(l.quantity),
      unit_price: Number(l.unit_price) || 0,
      pack_size_id: l.pack_size_id || null,
      package_count: Math.max(parseInt(l.package_count, 10) || 1, 1),
    }));
  const itemsTotal = parsedLines.reduce((s, l) => s + l.quantity * l.unit_price, 0);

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
          <h3 className="text-xs font-semibold text-muted">اقلام خرید (مقدار و قیمت به واحد پایه)</h3>
          <button type="button" onClick={() => setLines((c) => [...c, { ingredient_id: ingredients[0]?.id ?? "", quantity: "", unit_price: "", pack_size_id: "", package_count: "1" }])} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground"><Plus className="h-3 w-3" /> قلم جدید</button>
        </div>
        {lines.map((line, idx) => {
          const packs = packSizesByIngredient[line.ingredient_id] ?? [];
          return (
            <div key={idx} className="grid gap-2 rounded-lg border border-border bg-background p-2 sm:grid-cols-[2fr_1fr_1fr_1.2fr_0.8fr_auto]">
              <select aria-label="ماده" value={line.ingredient_id} onChange={(e) => updateLine(idx, { ingredient_id: e.target.value, pack_size_id: "" })} className={inputCls}>
                {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.extra})</option>)}
              </select>
              <input aria-label="مقدار" dir="ltr" inputMode="decimal" placeholder="مقدار" value={line.quantity} onChange={(e) => updateLine(idx, { quantity: e.target.value })} className={inputCls} />
              <input aria-label="قیمت واحد" dir="ltr" inputMode="decimal" placeholder="قیمت واحد" value={line.unit_price} onChange={(e) => updateLine(idx, { unit_price: e.target.value })} className={inputCls} />
              <select aria-label="اندازه بسته" value={line.pack_size_id} onChange={(e) => updateLine(idx, { pack_size_id: e.target.value })} className={inputCls}>
                <option value="">بدون اندازه</option>
                {packs.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              <input aria-label="تعداد بسته" dir="ltr" inputMode="numeric" placeholder="بسته" value={line.package_count} onChange={(e) => updateLine(idx, { package_count: e.target.value })} className={inputCls} />
              <button type="button" aria-label="حذف قلم" onClick={() => setLines((c) => (c.length === 1 ? c : c.filter((_, i) => i !== idx)))} className="rounded-md border border-border bg-surface p-1.5 text-muted hover:text-danger"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          );
        })}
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
        <button type="submit" disabled={parsedLines.length === 0} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-50">ثبت خرید و افزایش موجودی</button>
      </div>
    </form>
  );
}
