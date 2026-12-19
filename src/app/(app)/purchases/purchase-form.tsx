"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Minus, Plus, Search, ShoppingCart, Trash2, Wheat } from "lucide-react";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { parseNumberInput } from "@/lib/format/parse";
import {
  addIngredientToCart,
  changeCartLineQuantity,
  removeCartLine,
  type PurchaseCartLine,
} from "@/lib/purchases/cart";
import {
  allowedPurchaseUnits,
  preparePurchaseLine,
  type BaseUnit,
  type PurchaseUnit,
} from "@/lib/purchases/convert";
import { createPurchaseAction, quickCreateIngredientAction } from "./actions";

export interface PurchaseIngredient {
  id: string;
  name: string;
  unit: BaseUnit;
  category: string;
  averageCost: number;
}
export interface PurchaseFormOption { id: string; name: string; }

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnTiny = "inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";
const UNIT_LABEL: Record<string, string> = { g: "گرم", kg: "کیلوگرم", ml: "میلی‌لیتر", L: "لیتر", unit: "عدد", pack: "بسته" };

export function PurchaseForm({
  ingredients,
  paymentMethods,
  packSizesByIngredient,
  today,
}: {
  ingredients: PurchaseIngredient[];
  paymentMethods: PurchaseFormOption[];
  packSizesByIngredient: Record<string, Array<{ id: string; label: string; base_quantity: number }>>;
  today: string;
}) {
  const [category, setCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<PurchaseCartLine[]>([]);
  const [shipping, setShipping] = useState("");
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState("");
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // افزودن سریع قلم جدید (در همان لحظه خرید)
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const [quick, setQuick] = useState({ name: "", category: "", unit: "g" as BaseUnit, quantity: "", unitPrice: "", threshold: "" });
  const [extra, setExtra] = useState<PurchaseIngredient[]>([]);

  const allIngredients = useMemo(() => [...ingredients, ...extra], [ingredients, extra]);
  const ingMap = useMemo(() => new Map(allIngredients.map((i) => [i.id, i])), [allIngredients]);
  const categories = useMemo(
    () => [...new Set(allIngredients.map((i) => i.category || "عمومی"))],
    [allIngredients],
  );
  const visible = useMemo(() => {
    const q = search.trim();
    return allIngredients.filter(
      (i) => (category === "all" || (i.category || "عمومی") === category) && (!q || i.name.includes(q)),
    );
  }, [allIngredients, category, search]);

  const addIngredient = (ing: PurchaseIngredient) => {
    setLines((cur) => addIngredientToCart(cur, ing, `${ing.id}-${Date.now()}-${cur.length}`));
  };

  /** ثبت سریع قلم جدید و افزودن فوری آن به سبد خرید */
  const submitQuick = async () => {
    if (quickSaving) return;
    setQuickError("");
    const quantity = parseNumberInput(quick.quantity);
    const unitPrice = parseNumberInput(quick.unitPrice);
    const threshold = quick.threshold.trim() === "" ? 0 : parseNumberInput(quick.threshold);
    if (quick.name.trim().length < 2) { setQuickError("نام قلم را وارد کنید."); return; }
    if (!Number.isFinite(quantity) || quantity <= 0) { setQuickError("مقدار اولیه باید بزرگ‌تر از صفر باشد."); return; }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) { setQuickError("قیمت خرید را وارد کنید."); return; }
    if (!Number.isFinite(threshold) || threshold < 0) { setQuickError("حد هشدار نامعتبر است."); return; }

    setQuickSaving(true);
    try {
      const res = await quickCreateIngredientAction({
        name: quick.name,
        category: quick.category,
        unit: quick.unit,
        quantity,
        unitPrice,
        threshold,
      });
      if (!res.ok) { setQuickError(res.error); return; }
      const ing = res.ingredient;
      setExtra((cur) => [...cur, ing]);
      setLines((cur) => {
        const key = `${ing.id}-${Date.now()}-new`;
        const base = addIngredientToCart(cur, ing, key);
        return base.map((l) => (l.key === key ? { ...l, quantity: String(quantity), unit_price: String(unitPrice) } : l));
      });
      setQuick((cur) => ({ ...cur, name: "", quantity: "", unitPrice: "" }));
      setQuickOpen(false);
    } catch {
      setQuickError("ثبت قلم جدید ناموفق بود؛ دوباره تلاش کنید.");
    } finally {
      setQuickSaving(false);
    }
  };
  const updateLine = (key: string, patch: Partial<PurchaseCartLine>) =>
    setLines((cur) => cur.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const changeQty = (key: string, delta: number) =>
    setLines((cur) => changeCartLineQuantity(cur, key, delta));
  const removeLine = (key: string) => setLines((cur) => removeCartLine(cur, key));

  const converted = lines.map((line) => {
    const ing = ingMap.get(line.ingredient_id);
    const pack = (packSizesByIngredient[line.ingredient_id] ?? []).find((p) => p.id === line.pack_size_id);
    const priceMissing = String(line.unit_price).trim() === "";
    const res = !ing
      ? { quantity: 0, unit_price: 0, line_total: 0, error: "قلم نامعتبر است." }
      : priceMissing
        ? { quantity: 0, unit_price: 0, line_total: 0, error: "قیمت واحد را وارد کنید." }
        : preparePurchaseLine({
            quantity: Number(line.quantity),
            unitPrice: Number(line.unit_price),
            unit: line.unit,
            baseUnit: ing.unit,
            packBaseQuantity: pack?.base_quantity ?? null,
          });
    return { line, ing, pack, res };
  });
  const validLines = converted.filter((x) => !x.res.error && x.res.quantity > 0);
  const invalidCount = converted.filter((x) => Boolean(x.res.error)).length;
  const itemsTotal = validLines.reduce((s, x) => s + x.res.line_total, 0);
  const shippingNum = Math.max(Number(shipping) || 0, 0);
  const discountNum = Math.max(Number(discount) || 0, 0);
  const finalTotal = Math.max(Math.round((itemsTotal + shippingNum - discountNum) * 100) / 100, 0);

  const payload = validLines.map((x) => ({
    ingredient_id: x.line.ingredient_id,
    quantity: x.res.quantity,
    unit_price: x.res.unit_price,
    pack_size_id: x.line.unit === "pack" ? x.line.pack_size_id : null,
    package_count: Math.max(parseInt(x.line.package_count, 10) || 1, 1),
  }));

  const cartPanel: ReactNode = (
    <div className="flex max-h-[78vh] flex-col gap-3 overflow-y-auto lg:max-h-[calc(100vh-9rem)]">
      <div className="space-y-1.5">
        {lines.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted">
            برای شروع، روی اقلام خرید کلیک کنید.
          </p>
        ) : null}
        {converted.map(({ line, ing, pack, res }) => {
          const baseUnit = ing?.unit ?? "g";
          const units = allowedPurchaseUnits(baseUnit);
          const packs = packSizesByIngredient[line.ingredient_id] ?? [];
          return (
            <div key={line.key} className="rounded-lg border border-border bg-background p-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{ing?.name ?? "قلم"}</p>
                  <p className={`text-[11px] ${res.error ? "text-danger" : "text-muted"}`}>
                    {res.error
                      ? res.error
                      : `${formatNumber(res.quantity, { fractionDigits: 3 })} ${UNIT_LABEL[baseUnit]} × ${formatToman(res.unit_price)} = ${formatToman(res.line_total)}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" aria-label="کاهش تعداد" onClick={() => changeQty(line.key, -1)} className="rounded-md border border-border bg-surface p-1.5 text-muted hover:text-foreground"><Minus className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label="افزایش تعداد" onClick={() => changeQty(line.key, 1)} className="rounded-md border border-border bg-surface p-1.5 text-muted hover:text-foreground"><Plus className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label="حذف" onClick={() => removeLine(line.key)} className={btnTiny}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                <label><span className="mb-1 block">مقدار ({UNIT_LABEL[line.unit]})</span>
                  <input dir="ltr" inputMode="decimal" value={line.quantity} onChange={(e) => updateLine(line.key, { quantity: e.target.value })} className={inputCls} />
                </label>
                <label><span className="mb-1 block">قیمت هر {UNIT_LABEL[line.unit]}</span>
                  <input dir="ltr" inputMode="decimal" value={line.unit_price} onChange={(e) => updateLine(line.key, { unit_price: e.target.value })} className={inputCls} />
                </label>
                <label><span className="mb-1 block">واحد</span>
                  <select value={line.unit} onChange={(e) => updateLine(line.key, { unit: e.target.value as PurchaseUnit, pack_size_id: e.target.value === "pack" ? line.pack_size_id : "" })} className={inputCls}>
                    {units.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
                  </select>
                </label>
                <label><span className="mb-1 block">بسته‌بندی</span>
                  <select value={line.pack_size_id} onChange={(e) => updateLine(line.key, { pack_size_id: e.target.value, unit: e.target.value ? "pack" : baseUnit })} className={inputCls}>
                    <option value="">{line.unit === "pack" ? "انتخاب بسته (الزامی)" : "بدون بسته"}</option>
                    {packs.map((p) => <option key={p.id} value={p.id}>{p.label} ({formatNumber(p.base_quantity)} {UNIT_LABEL[baseUnit]})</option>)}
                  </select>
                </label>
                {line.unit === "pack" ? (
                  <label className="col-span-2"><span className="mb-1 block">تعداد بسته</span>
                    <input dir="ltr" inputMode="numeric" value={line.package_count} onChange={(e) => updateLine(line.key, { package_count: e.target.value })} className={inputCls} />
                    {pack ? <span className="mt-0.5 block text-muted">هر بسته {formatNumber(pack.base_quantity)} {UNIT_LABEL[baseUnit]}</span> : null}
                  </label>
                ) : null}
              </div>
            </div>
          );
        })}
        {invalidCount > 0 ? (
          <p className="text-[11px] text-danger">
            {formatNumber(invalidCount)} قلم ناقص است؛ مقدار و قیمت واحد را کامل کنید.
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-background p-3 text-xs">
        <label><span className="mb-1 block font-medium">هزینه ارسال</span><input dir="ltr" inputMode="decimal" value={shipping} onChange={(e) => setShipping(e.target.value)} placeholder="۰" className={inputCls} /></label>
        <label><span className="mb-1 block font-medium">تخفیف فاکتور</span><input dir="ltr" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="۰" className={inputCls} /></label>
      </div>

      <div className="space-y-1 rounded-lg border border-border bg-background p-3 text-xs">
        <div className="flex justify-between"><span>جمع اقلام</span><span>{formatToman(itemsTotal)}</span></div>
        <div className="flex justify-between"><span>ارسال</span><span>{formatToman(shippingNum)}</span></div>
        <div className="flex justify-between"><span>تخفیف</span><span className="text-danger">{formatToman(discountNum)}</span></div>
        <div className="flex justify-between text-sm font-semibold"><span>مبلغ نهایی</span><span>{formatToman(finalTotal)}</span></div>
      </div>

      <button type="submit" disabled={payload.length === 0 || invalidCount > 0} className="sticky bottom-0 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50">
        <ShoppingCart className="h-4 w-4" />{payload.length === 0 ? "اقلام خرید را انتخاب کنید" : `ثبت خرید و افزایش موجودی — ${formatToman(finalTotal)}`}
      </button>
    </div>
  );

  return (
    <form action={createPurchaseAction} className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <input type="hidden" name="items" value={JSON.stringify(payload)} />
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-xs"><span className="mb-1 block font-medium">تاریخ خرید</span><input name="purchaseDate" type="date" defaultValue={today} className={inputCls} /></label>
          <label className="text-xs"><span className="mb-1 block font-medium">شماره فاکتور</span><input name="invoiceNo" maxLength={60} className={inputCls} /></label>
          <div className="relative text-xs">
            <span className="mb-1 block font-medium">جستجوی قلم</span>
            <Search className="pointer-events-none absolute end-2.5 top-[2.1rem] h-4 w-4 text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="نام ماده اولیه…" className={`${inputCls} pe-8`} />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setCategory("all")} className={`rounded-full border px-3 py-1.5 text-xs ${category === "all" ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-foreground"}`}>همه اقلام</button>
          {categories.map((c) => (
            <button key={c} type="button" onClick={() => setCategory(c)} className={`rounded-full border px-3 py-1.5 text-xs ${category === c ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-foreground"}`}>{c}</button>
          ))}
        </div>

        <div className="rounded-lg border border-dashed border-border p-2.5">
          {!quickOpen ? (
            <button
              type="button"
              onClick={() => { setQuickOpen(true); setQuickError(""); }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <Wheat className="h-4 w-4" /> افزودن قلم جدید (اگر در فهرست نیست)
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-semibold">قلم جدید — ماده اولیه</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="text-[11px]"><span className="mb-1 block">نام قلم</span>
                  <input value={quick.name} onChange={(e) => setQuick((c) => ({ ...c, name: e.target.value }))} placeholder="مثلاً خامه صبحانه" className={inputCls} />
                </label>
                <label className="text-[11px]"><span className="mb-1 block">دسته‌بندی</span>
                  <input list="purchase-ingredient-categories" value={quick.category} onChange={(e) => setQuick((c) => ({ ...c, category: e.target.value }))} placeholder="مثلاً لبنیات" className={inputCls} />
                </label>
                <datalist id="purchase-ingredient-categories">
                  {categories.map((c) => <option key={c} value={c} />)}
                </datalist>
                <label className="text-[11px]"><span className="mb-1 block">واحد پایه</span>
                  <select value={quick.unit} onChange={(e) => setQuick((c) => ({ ...c, unit: e.target.value as BaseUnit }))} className={inputCls}>
                    <option value="g">گرم</option>
                    <option value="ml">میلی‌لیتر</option>
                    <option value="unit">عدد</option>
                  </select>
                </label>
                <label className="text-[11px]"><span className="mb-1 block">مقدار اولیه (در واحد خرید)</span>
                  <input dir="ltr" inputMode="decimal" value={quick.quantity} onChange={(e) => setQuick((c) => ({ ...c, quantity: e.target.value }))} placeholder="مثلاً 2" className={inputCls} />
                </label>
                <label className="text-[11px]"><span className="mb-1 block">قیمت خرید (تومان)</span>
                  <input dir="ltr" inputMode="decimal" value={quick.unitPrice} onChange={(e) => setQuick((c) => ({ ...c, unitPrice: e.target.value }))} placeholder="مثلاً 450000" className={inputCls} />
                </label>
                <label className="text-[11px]"><span className="mb-1 block">حد هشدار موجودی</span>
                  <input dir="ltr" inputMode="decimal" value={quick.threshold} onChange={(e) => setQuick((c) => ({ ...c, threshold: e.target.value }))} placeholder="اختیاری" className={inputCls} />
                </label>
              </div>
              {quickError ? <p className="text-[11px] text-danger">{quickError}</p> : null}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={submitQuick} disabled={quickSaving} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-50">
                  <Wheat className="h-3.5 w-3.5" /> {quickSaving ? "در حال ثبت…" : "ثبت و افزودن به سبد"}
                </button>
                <button type="button" onClick={() => { setQuickOpen(false); setQuickError(""); }} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-muted hover:text-foreground">انصراف</button>
              </div>
              <p className="text-[10px] text-muted">نام تکراری پذیرفته نمی‌شود؛ موجودی با ثبت همین فاکتور خرید افزایش می‌یابد.</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {visible.map((ing) => (
            <button key={ing.id} type="button" onClick={() => addIngredient(ing)} className="flex min-h-[64px] flex-col items-start justify-between gap-1 rounded-xl border border-border bg-surface p-3 text-start shadow-card transition-colors hover:border-primary hover:bg-primary-soft active:scale-[0.99]">
              <span className="line-clamp-2 text-sm font-semibold text-foreground">{ing.name}</span>
              <span className="text-[11px] text-muted">واحد پایه: {UNIT_LABEL[ing.unit] ?? ing.unit}{ing.averageCost > 0 ? ` · ${formatToman(ing.averageCost)}` : ""}</span>
            </button>
          ))}
          {visible.length === 0 ? <p className="col-span-full rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted">قلمی یافت نشد.</p> : null}
        </div>

        <label className="block text-xs"><span className="mb-1 block font-medium">یادداشت خرید (اختیاری)</span><input name="note" maxLength={300} className={inputCls} /></label>

        <div className="grid gap-2 rounded-lg border border-border bg-background p-3 text-xs sm:grid-cols-3">
          <label><span className="mb-1 block font-medium">روش پرداخت</span>
            <select name="paymentMethodId" className={inputCls}>
              <option value="">بدون پرداخت (نسیه)</option>
              {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <label><span className="mb-1 block font-medium">مبلغ پرداختی (تومان)</span>
            <input name="paidAmount" dir="ltr" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={formatNumber(finalTotal)} className={inputCls} />
          </label>
          <label><span className="mb-1 block font-medium">توضیح پرداخت / یادداشت فاکتور</span><input name="paymentNote" maxLength={200} className={inputCls} /></label>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-4 rounded-xl border border-border bg-surface p-3 shadow-card">
          <h3 className="mb-2 flex items-center justify-between text-sm font-bold"><span>سبد خرید</span><span className="text-xs font-normal text-muted">{formatNumber(lines.length)} قلم · {formatToman(finalTotal)}</span></h3>
          {cartPanel}
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-16 z-30 px-3 lg:hidden">
        {mobileCartOpen ? (
          <div className="max-h-[72vh] overflow-y-auto rounded-t-2xl border border-border bg-surface p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">سبد خرید ({formatNumber(lines.length)})</h3>
              <button type="button" onClick={() => setMobileCartOpen(false)} className={btnTiny}>بستن <ChevronDown className="h-3.5 w-3.5" /></button>
            </div>
            {cartPanel}
          </div>
        ) : (
          <button type="button" onClick={() => setMobileCartOpen(true)} className="flex w-full items-center justify-between rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-fg shadow-xl">
            <span className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" />سبد خرید ({formatNumber(lines.length)})</span>
            <span className="flex items-center gap-2">{formatToman(finalTotal)} <ChevronUp className="h-4 w-4" /></span>
          </button>
        )}
      </div>
    </form>
  );
}
