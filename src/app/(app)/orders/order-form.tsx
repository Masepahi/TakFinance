"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatNumber } from "@/lib/format/numbers";
import { createOrderAction } from "./actions";

export interface OrderOption { id: string; name: string; price_delta: number }
export interface OrderProduct { id: string; name: string; price: number; options: OrderOption[] }
export interface OrderMethod { id: string; name: string }
export interface StaffOption { id: string; name: string }

interface CartLine { product_id: string; quantity: number; note: string; modifiers: string[]; }
interface PaymentLine { method_id: string; amount: string; }

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnTiny = "inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

export function OrderForm({
  products, methods, staff, isAdmin, tables,
}: {
  products: OrderProduct[];
  methods: OrderMethod[];
  staff: StaffOption[];
  isAdmin: boolean;
  tables: string[];
}) {
  const [type, setType] = useState<"dine_in" | "takeaway">("dine_in");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [payments, setPayments] = useState<PaymentLine[]>([{ method_id: methods[0]?.id ?? "", amount: "" }]);
  const [createdBy, setCreatedBy] = useState("");

  const product = products.find((p) => p.id === productId);
  const options = product?.options ?? [];
  const linePrice = (product?.price ?? 0) + options.filter((o) => selectedOptions.includes(o.id)).reduce((s, o) => s + Number(o.price_delta), 0);

  const subtotal = useMemo(() => cart.reduce((sum, line) => {
    const p = products.find((x) => x.id === line.product_id);
    const opts = (p?.options ?? []).filter((o) => line.modifiers.includes(o.id)).reduce((s, o) => s + Number(o.price_delta), 0);
    return sum + ((p?.price ?? 0) + opts) * line.quantity;
  }, 0), [cart, products]);
  const discountNum = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const total = subtotal - discountNum;
  const paidTotal = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const remaining = total - paidTotal;

  const addLine = () => {
    if (!product || Number(qty) <= 0) return;
    setCart((c) => [...c, { product_id: product.id, quantity: Math.trunc(Number(qty)), note: note.trim(), modifiers: selectedOptions }]);
    setQty("1"); setNote(""); setSelectedOptions([]);
  };

  const itemsPayload = cart.map((line) => ({ product_id: line.product_id, quantity: line.quantity, note: line.note || undefined, modifiers: line.modifiers.map((id) => ({ option_id: id })) }));
  const paymentsPayload = payments.filter((p) => p.method_id && Number(p.amount) > 0).map((p) => ({ method_id: p.method_id, amount: Number(p.amount) }));

  return (
    <form action={createOrderAction} className="space-y-4">
      <input type="hidden" name="items" value={JSON.stringify(itemsPayload)} />
      <input type="hidden" name="payments" value={JSON.stringify(paymentsPayload)} />
      <input type="hidden" name="discountAmount" value={String(discountNum)} />
      <input type="hidden" name="createdBy" value={createdBy} />

      <div className="grid gap-3 sm:grid-cols-4">
        <label className="text-xs"><span className="mb-1 block font-medium">نوع سفارش</span>
          <select name="type" value={type} onChange={(e) => setType(e.target.value as "dine_in" | "takeaway")} className={inputCls}>
            <option value="dine_in">حضوری (میز)</option><option value="takeaway">بیرون‌بر</option>
          </select>
        </label>
        <label className="text-xs"><span className="mb-1 block font-medium">میز</span>
          <select name="tableNo" disabled={type === "takeaway"} defaultValue="" className={inputCls}>
            <option value="">بدون میز</option>
            {tables.map((t) => <option key={t} value={t}>میز {t}</option>)}
          </select>
        </label>
        {isAdmin && staff.length > 0 ? (
          <label className="text-xs"><span className="mb-1 block font-medium">کاربر ثبت‌کننده (اختیاری)</span>
            <select value={createdBy} onChange={(e) => setCreatedBy(e.target.value)} className={inputCls}>
              <option value="">خودم (مدیر)</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        ) : null}
        <label className="text-xs"><span className="mb-1 block font-medium">یادداشت سفارش</span><input name="note" maxLength={300} className={inputCls} /></label>
      </div>

      <div className="rounded-lg border border-border bg-background p-3">
        <h3 className="mb-2 text-xs font-semibold text-muted">افزودن قلم</h3>
        {products.length === 0 ? <p className="text-xs text-warning">هنوز محصول فعالی ثبت نشده است.</p> : (
          <>
            <div className="grid gap-2 sm:grid-cols-[2fr_0.6fr_1.4fr_auto]">
              <select aria-label="محصول" value={productId} onChange={(e) => { setProductId(e.target.value); setSelectedOptions([]); }} className={inputCls}>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} — {formatNumber(p.price)} تومان</option>)}
              </select>
              <input aria-label="تعداد" dir="ltr" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} />
              <input aria-label="یادداشت قلم" placeholder="یادداشت (کم شیر...)" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
              <button type="button" onClick={addLine} className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg hover:bg-primary-hover"><Plus className="h-4 w-4" /> افزودن</button>
            </div>
            {options.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-3">
                {options.map((o) => (
                  <label key={o.id} className="flex items-center gap-1.5 text-xs">
                    <input type="checkbox" checked={selectedOptions.includes(o.id)} onChange={(e) => setSelectedOptions((cur) => e.target.checked ? [...cur, o.id] : cur.filter((x) => x !== o.id))} className="accent-[var(--color-primary)]" />
                    {o.name}{Number(o.price_delta) > 0 ? ` (+${formatNumber(o.price_delta)})` : ""}
                  </label>
                ))}
              </div>
            ) : null}
            <p className="mt-1 text-[11px] text-muted">قیمت قلم انتخابی با افزودنی‌ها: {formatNumber(linePrice)} تومان</p>
          </>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold text-muted">اقلام سفارش ({formatNumber(cart.length)})</h3>
        {cart.length === 0 ? <p className="text-xs text-muted">هنوز قلمی اضافه نشده است.</p> : (
          <ul className="space-y-1.5">
            {cart.map((line, idx) => {
              const p = products.find((x) => x.id === line.product_id);
              const opts = (p?.options ?? []).filter((o) => line.modifiers.includes(o.id));
              const unit = (p?.price ?? 0) + opts.reduce((s, o) => s + Number(o.price_delta), 0);
              return (
                <li key={idx} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <span>
                    {p?.name ?? "محصول"} × {formatNumber(line.quantity)}
                    {opts.length > 0 ? <span className="text-xs text-muted"> ({opts.map((o) => o.name).join("، ")})</span> : null}
                    {line.note ? <span className="text-xs text-muted"> — {line.note}</span> : null}
                  </span>
                  <span className="flex items-center gap-2 whitespace-nowrap text-xs">
                    {formatNumber(unit * line.quantity)} تومان
                    <button type="button" onClick={() => setCart((c) => c.filter((_, i) => i !== idx))} aria-label="حذف قلم" className={btnTiny}><Trash2 className="h-3.5 w-3.5" /></button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
          <label className="block"><span className="mb-1 block font-medium">تخفیف (تومان)</span><input dir="ltr" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className={inputCls} /></label>
          <label className="block"><span className="mb-1 block font-medium">دلیل تخفیف</span><input value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} className={inputCls} /></label>
          <input type="hidden" name="discountReason" value={discountReason} />
          <div className="flex justify-between font-semibold"><span>جمع کل</span><span>{formatNumber(total)} تومان</span></div>
          <div className={`flex justify-between ${remaining > 0 ? "text-warning" : remaining < 0 ? "text-danger" : "text-success"}`}><span>مانده پرداخت</span><span>{formatNumber(remaining)} تومان</span></div>
        </div>
        <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
          <div className="flex items-center justify-between"><span className="font-medium">پرداخت‌ها (تک یا تقسیمی)</span>
            <button type="button" onClick={() => setPayments((p) => [...p, { method_id: methods[0]?.id ?? "", amount: "" }])} className={btnTiny}><Plus className="h-3 w-3" /> روش دیگر</button>
          </div>
          {payments.map((pay, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <select aria-label="روش پرداخت" value={pay.method_id} onChange={(e) => setPayments((p) => p.map((x, i) => i === idx ? { ...x, method_id: e.target.value } : x))} className={inputCls}>
                {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <input aria-label="مبلغ پرداخت" dir="ltr" inputMode="decimal" placeholder="مبلغ" value={pay.amount} onChange={(e) => setPayments((p) => p.map((x, i) => i === idx ? { ...x, amount: e.target.value } : x))} className={inputCls} />
              <button type="button" aria-label="حذف پرداخت" onClick={() => setPayments((p) => p.length === 1 ? p : p.filter((_, i) => i !== idx))} className={btnTiny}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <p className="text-[11px] text-muted">اگر پرداخت کامل باشد سفارش «پرداخت‌شده» ثبت می‌شود؛ در غیر این صورت باز می‌ماند تا بعداً تسویه شود.</p>
        </div>
      </div>

      <button type="submit" disabled={cart.length === 0} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-50">ثبت سفارش</button>
    </form>
  );
}
