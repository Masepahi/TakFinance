"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Minus, Pencil, Plus, Search, ShoppingCart, Trash2, Wheat } from "lucide-react";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { parseNumberInput } from "@/lib/format/parse";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  addIngredientToCart,
  changeCartLineQuantity,
  linePriceFromTotal,
  lineTotalFromPrice,
  removeCartLine,
  type PurchaseCartLine,
} from "@/lib/purchases/cart";
import {
  allowedPurchaseUnits,
  preparePurchaseLine,
  type BaseUnit,
  type PurchaseUnit,
} from "@/lib/purchases/convert";
import { createPurchaseAction, quickCreateIngredientAction, quickUpdateIngredientAction } from "./actions";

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

/** کلید ذخیره پیش‌نویس سبد خرید در sessionStorage (حفاظت از اطلاعات هنگام خطای سرور) */
const DRAFT_KEY = "tak.purchase.draft";

interface PurchaseDraft {
  lines?: PurchaseCartLine[];
  shipping?: string;
  discount?: string;
  invoiceNo?: string;
  note?: string;
  paymentNote?: string;
  purchaseDateKey?: string;
}

interface RestoredPurchaseState extends PurchaseDraft {
  error?: string;
}

/**
 * خواندن پیش‌نویس از sessionStorage/آدرس — با کلید `location.search` کش می‌شود
 * تا هر بار رندر مقدار پایدار بدهد (شرط useSyncExternalStore) و با جابه‌جایی
 * آدرس (redirect سرور پس از خطا/موفقیت) دوباره خوانده شود. رندر سرور همیشه
 * null برمی‌گرداند تا هیدریشن با مقدار پیش‌فرض یکی باشد.
 */
let draftCacheKey: string | null = null;
let draftCacheValue: RestoredPurchaseState | null = null;

function readPurchaseDraft(): RestoredPurchaseState | null {
  const key = typeof window === "undefined" ? "" : window.location.search;
  if (draftCacheKey === key) return draftCacheValue;
  let value: RestoredPurchaseState | null = null;
  try {
    const params = new URLSearchParams(key);
    const status = params.get("status");
    const urlError = params.get("error");
    if (status === "created") {
      // ثبت موفق: پیش‌نویس پاک می‌شود
      window.sessionStorage.removeItem(DRAFT_KEY);
    } else {
      const raw = window.sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PurchaseDraft;
        if (parsed && typeof parsed === "object") value = { ...parsed };
      }
      if (urlError) value = { ...(value ?? {}), error: urlError };
    }
  } catch {
    value = null;
  }
  draftCacheKey = key;
  draftCacheValue = value;
  return value;
}

function subscribePurchaseDraft(): () => void {
  // ناوبری Next باعث رندر مجدد صفحه می‌شود؛ هنگام خروج از صفحه کش پاک می‌شود
  // تا در بازگشت، جدیدترین پیش‌نویس از storage خوانده شود.
  return () => {
    draftCacheKey = null;
    draftCacheValue = null;
  };
}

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
  // پیش‌نویس بازیابی‌شده (فقط سمت کلاینت)؛ رندر سرور null می‌بیند
  const restored = useSyncExternalStore(subscribePurchaseDraft, readPurchaseDraft, () => null);
  const [linesState, setLines] = useState<PurchaseCartLine[] | null>(null);
  const lines = useMemo(() => linesState ?? restored?.lines ?? [], [linesState, restored]);
  const [shippingState, setShipping] = useState<string | null>(null);
  const shipping = shippingState ?? restored?.shipping ?? "";
  const [discountState, setDiscount] = useState<string | null>(null);
  const discount = discountState ?? restored?.discount ?? "";
  const [invoiceState, setInvoiceNo] = useState<string | null>(null);
  const invoiceNo = invoiceState ?? restored?.invoiceNo ?? "";
  const [noteState, setNote] = useState<string | null>(null);
  const note = noteState ?? restored?.note ?? "";
  const [paymentNoteState, setPaymentNote] = useState<string | null>(null);
  const paymentNote = paymentNoteState ?? restored?.paymentNote ?? "";
  const [dateState, setPurchaseDateKey] = useState<string | null>(null);
  const purchaseDateKey = dateState ?? restored?.purchaseDateKey ?? today;
  const [errorState, setError] = useState("");
  // خطای سرور (از آدرس) تا زمان خطای جدید/موفقیت نمایش داده می‌شود
  const error = errorState || restored?.error || "";
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  // روش پرداخت: پیش‌فرض اولین روش فهرست (کارت‌خوان طبق ترتیب جدید)
  const [methodId, setMethodId] = useState(paymentMethods[0]?.id ?? "");
  const formRef = useRef<HTMLFormElement | null>(null);
  // شمارنده کلید ردیف‌های سبد (به‌جای Date.now تا رندر خالص بماند)
  const keyCounter = useRef(0);
  const nextLineKey = (prefix: string) => `${prefix}-${(keyCounter.current += 1)}`;

  // ذخیره پیش‌نویس در هر تغییر؛ با ثبت موفق (status=created) در readPurchaseDraft پاک می‌شود
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ lines, shipping, discount, invoiceNo, note, paymentNote, purchaseDateKey }),
      );
    } catch {
      /* حالت خصوصی مرورگر */
    }
  }, [lines, shipping, discount, invoiceNo, note, paymentNote, purchaseDateKey]);

  // افزودن سریع قلم جدید (در همان لحظه خرید)
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const [quick, setQuick] = useState({ name: "", category: "", unit: "g" as BaseUnit, quantity: "", unitPrice: "", threshold: "" });
  const [extra, setExtra] = useState<PurchaseIngredient[]>([]);
  // اصلاح سریع مشخصات قلم (نام/دسته/واحد پایه) از داخل سبد خرید
  const [overrides, setOverrides] = useState<Record<string, { name: string; category: string; unit: BaseUnit }>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState({ name: "", category: "", unit: "g" as BaseUnit });
  const [editError, setEditError] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const allIngredients = useMemo(() => {
    const merged = [...ingredients, ...extra].map((i) => {
      const override = overrides[i.id];
      return override ? { ...i, name: override.name, category: override.category, unit: override.unit } : i;
    });
    return merged;
  }, [ingredients, extra, overrides]);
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
    // آپدیت تابعی تا دو کلیک پشت‌سرهم، مقدار قبلی را از دست ندهد
    setLines((cur) => addIngredientToCart(cur ?? restored?.lines ?? [], ing, nextLineKey(ing.id)));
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
      const key = nextLineKey(ing.id);
      const base = addIngredientToCart(lines, ing, key);
      setLines(base.map((l) => (l.key === key ? { ...l, quantity: String(quantity), unit_price: String(unitPrice) } : l)));
      setQuick((cur) => ({ ...cur, name: "", quantity: "", unitPrice: "" }));
      setQuickOpen(false);
    } catch {
      setQuickError("ثبت قلم جدید ناموفق بود؛ دوباره تلاش کنید.");
    } finally {
      setQuickSaving(false);
    }
  };
  /** باز کردن فرم ویرایش مشخصات قلم (نام/دسته/واحد پایه) روی یک ردیف سبد */
  const openEdit = (ing: PurchaseIngredient) => {
    setEditingId(ing.id);
    setEdit({ name: ing.name, category: ing.category, unit: ing.unit });
    setEditError("");
  };

  /** ذخیرهٔ ویرایش قلم از داخل سبد خرید (RPC مشترک با اعتبارسنجی سمت سرور) */
  const saveEdit = async () => {
    if (editSaving || !editingId) return;
    setEditError("");
    if (edit.name.trim().length < 2) {
      setEditError("نام قلم را وارد کنید (حداقل ۲ حرف).");
      return;
    }
    const beforeUnit = allIngredients.find((i) => i.id === editingId)?.unit;
    setEditSaving(true);
    try {
      const res = await quickUpdateIngredientAction({
        id: editingId,
        name: edit.name,
        category: edit.category,
        unit: edit.unit,
      });
      if (!res.ok) {
        setEditError(res.error);
        return;
      }
      const updated = res.ingredient;
      setOverrides((cur) => ({
        ...cur,
        [updated.id]: { name: updated.name, category: updated.category, unit: updated.unit },
      }));
      // اگر واحد پایه عوض شد، قلم‌های سبد به واحد جدید برمی‌گردند و بسته انتخابی پاک می‌شود
      if (beforeUnit && updated.unit !== beforeUnit) {
        setLines((cur) =>
          (cur ?? lines).map((l) => (l.ingredient_id === updated.id ? { ...l, unit: updated.unit, pack_size_id: "" } : l)),
        );
      }
      setEditingId(null);
    } catch {
      setEditError("ویرایش ناموفق بود؛ دوباره تلاش کنید.");
    } finally {
      setEditSaving(false);
    }
  };

  /** با تغییر مقدار، مبلغ کل قلم از قیمت واحد فعلی بازمحاسبه می‌شود */
  const recomputeLineTotal = (line: PurchaseCartLine): PurchaseCartLine => {
    const total = lineTotalFromPrice(parseNumberInput(line.unit_price), Number(line.quantity));
    return total !== null ? { ...line, line_total: String(total) } : line;
  };

  const updateLine = (key: string, patch: Partial<PurchaseCartLine>) => {    const next = lines.map((l) => (l.key === key ? { ...l, ...patch } : l));
    // با تغییر مقدار، مبلغ کل قلم از قیمت واحد بازمحاسبه می‌شود
    setLines(
      patch.quantity === undefined
        ? next
        : next.map((l) => (l.key === key ? recomputeLineTotal(l) : l)),
    );
  };
  const changeQty = (key: string, delta: number) => {
    const next = changeCartLineQuantity(lines, key, delta);
    setLines(next.map((l) => (l.key === key ? recomputeLineTotal(l) : l)));
  };
  const removeLine = (key: string) => setLines(removeCartLine(lines, key));

  /** با تغییر قیمت واحد، مبلغ کل قلم خودکار به‌روز می‌شود */
  const updateLinePrice = (key: string, raw: string) => {
    setLines(
      lines.map((l) => {
        if (l.key !== key) return l;
        const total = lineTotalFromPrice(parseNumberInput(raw), Number(l.quantity));
        return { ...l, unit_price: raw, ...(total !== null ? { line_total: String(total) } : {}) };
      }),
    );
  };

  /** با ورود «مبلغ کل قلم»، قیمت هر واحد خودکار حساب می‌شود (مبلغ ÷ مقدار) */
  const updateLineTotal = (key: string, raw: string) => {
    setLines(
      lines.map((l) => {
        if (l.key !== key) return l;
        const price = linePriceFromTotal(parseNumberInput(raw), Number(l.quantity));
        return { ...l, line_total: raw, ...(price !== null ? { unit_price: String(price) } : {}) };
      }),
    );
  };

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
  /** جمع مقدار انتخاب‌شدهٔ هر قلم در سبد (بر حسب واحد پایه) — برای نشان تعداد روی کارت */
  const selectedQty = new Map<string, number>();
  for (const x of converted) {
    const qty = x.res.error ? Number(x.line.quantity) || 0 : x.res.quantity;
    if (qty > 0) selectedQty.set(x.line.ingredient_id, (selectedQty.get(x.line.ingredient_id) ?? 0) + qty);
  }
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

  // مبلغ پرداختی: به‌صورت خودکار از مبلغ خرید پیروی می‌کند؛ با تغییر مبلغ/روش
  // به مقدار خودکار برمی‌گردد. (تنظیم در حین رندر — الگوی پیشنهادی React)
  const [paidOverride, setPaidOverride] = useState<string | null>(null);
  const [paidContext, setPaidContext] = useState<{ total: number; method: string }>({
    total: finalTotal,
    method: methodId,
  });
  if (paidContext.total !== finalTotal || paidContext.method !== methodId) {
    setPaidContext({ total: finalTotal, method: methodId });
    setPaidOverride(null);
  }
  const paid = paidOverride ?? (methodId ? String(finalTotal) : "0");
  const setPaid = (value: string) => setPaidOverride(value);

  /** اعتبارسنجی سمت کلاینت سپس ارسال فرم به Server Action */
  const handleSubmit = () => {
    setError("");
    if (payload.length === 0) {
      setError("سبد خرید خالی است؛ روی اقلام خرید کلیک کنید.");
      return;
    }
    if (invalidCount > 0) {
      setError("برخی اقلام ناقص‌اند؛ مقدار و قیمت واحد را کامل کنید.");
      return;
    }
    const paidNum = parseNumberInput(paid) || 0;
    if (!methodId && paidNum > 0) {
      setError("برای پرداخت، روش پرداخت را انتخاب کنید یا «بدون پرداخت» را بگذارید.");
      return;
    }
    if (methodId && Math.abs(paidNum - finalTotal) > 0.01) {
      setError("مبلغ پرداختی باید برابر مبلغ نهایی فاکتور باشد.");
      return;
    }
    formRef.current?.requestSubmit();
  };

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
                  {ing ? (
                    <button type="button" aria-label="ویرایش مشخصات قلم" title="ویرایش نام، دسته‌بندی و واحد پایه" onClick={() => (editingId === ing.id ? setEditingId(null) : openEdit(ing))} className={`${btnTiny} ${editingId === ing.id ? "border-primary text-primary" : ""}`}><Pencil className="h-3.5 w-3.5" /></button>
                  ) : null}
                  <button type="button" aria-label="حذف" onClick={() => removeLine(line.key)} className={btnTiny}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              {editingId === line.ingredient_id && ing ? (
                <div className="mt-2 space-y-2 rounded-lg border border-primary/40 bg-primary-soft/40 p-2 text-[11px]">
                  <p className="font-semibold text-foreground">ویرایش مشخصات «{ing.name}»</p>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block"><span className="mb-1 block">نام قلم</span>
                      <input value={edit.name} onChange={(e) => setEdit((c) => ({ ...c, name: e.target.value }))} maxLength={80} className={inputCls} />
                    </label>
                    <label className="block"><span className="mb-1 block">دسته‌بندی</span>
                      <input list="purchase-ingredient-categories" value={edit.category} onChange={(e) => setEdit((c) => ({ ...c, category: e.target.value }))} placeholder="مثلاً لبنیات" className={inputCls} />
                    </label>
                    <label className="block"><span className="mb-1 block">واحد پایه</span>
                      <select value={edit.unit} onChange={(e) => setEdit((c) => ({ ...c, unit: e.target.value as BaseUnit }))} className={inputCls}>
                        <option value="g">گرم</option>
                        <option value="ml">میلی‌لیتر</option>
                        <option value="unit">عدد</option>
                      </select>
                    </label>
                  </div>
                  {editError ? <p className="text-danger">{editError}</p> : null}
                  <p className="text-muted">نام و دسته همیشه قابل تغییر است؛ واحد پایه فقط قبل از اولین خرید و ورود به دستور پخت.</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={saveEdit}
                      disabled={editSaving}
                      className="rounded-lg bg-primary px-3 py-1.5 font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-60"
                    >
                      {editSaving ? "در حال ذخیره…" : "ذخیره مشخصات"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setEditingId(null); setEditError(""); }}
                      className="rounded-lg border border-border bg-surface px-3 py-1.5 text-muted hover:text-foreground"
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              ) : null}
              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                <label className="rounded-md border border-primary/30 bg-primary-soft/40 px-1.5 py-1"><span className="mb-1 block font-medium">مبلغ کل قلم (تومان)</span>
                  <input
                    dir="ltr"
                    inputMode="decimal"
                    value={line.line_total ?? (res.error ? "" : String(res.line_total))}
                    onChange={(e) => updateLineTotal(line.key, e.target.value)}
                    placeholder="مثلاً 1800000"
                    className={inputCls}
                  />
                </label>
                <label><span className="mb-1 block">قیمت هر {UNIT_LABEL[line.unit]}</span>
                  <input dir="ltr" inputMode="decimal" value={line.unit_price} onChange={(e) => updateLinePrice(line.key, e.target.value)} placeholder="خودکار از مبلغ ÷ مقدار" className={inputCls} />
                </label>
                <label><span className="mb-1 block">مقدار ({UNIT_LABEL[line.unit]})</span>
                  <input dir="ltr" inputMode="decimal" value={line.quantity} onChange={(e) => updateLine(line.key, { quantity: e.target.value })} className={inputCls} />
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

      {error ? (
        <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}

      <SubmitButton
        type="button"
        onClick={handleSubmit}
        disabled={payload.length === 0}
        pendingText="در حال ثبت…"
        className="sticky bottom-0 w-full rounded-xl bg-primary px-4 py-3.5 text-sm font-bold text-primary-fg shadow-lg ring-2 ring-primary/25 hover:bg-primary-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:ring-0"
      >
        <ShoppingCart className="h-4 w-4" />
        {payload.length === 0 ? "اقلام خرید را انتخاب کنید" : `ثبت خرید و افزایش موجودی — ${formatToman(finalTotal)}`}
      </SubmitButton>
    </div>
  );

  return (
    <form ref={formRef} action={createPurchaseAction} className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <input type="hidden" name="items" value={JSON.stringify(payload)} />
      <datalist id="purchase-ingredient-categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <JalaliDateInput
            key={purchaseDateKey}
            name="purchaseDate"
            defaultValue={purchaseDateKey}
            label="تاریخ خرید"
            onKeyChange={(key) => {
              if (key) setPurchaseDateKey(key);
            }}
          />
          <label className="text-xs"><span className="mb-1 block font-medium">شماره فاکتور</span><input name="invoiceNo" maxLength={60} value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className={inputCls} /></label>
          <div className="text-xs">
            <span className="mb-1 block font-medium">جستجوی قلم</span>
            <div className="relative">
              <Search className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="نام ماده اولیه…" className={`${inputCls} pe-8`} />
            </div>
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
          {visible.map((ing) => {
            const selectedQtyValue = selectedQty.get(ing.id) ?? 0;
            const selected = selectedQtyValue > 0;
            return (
              <button
                key={ing.id}
                type="button"
                onClick={() => addIngredient(ing)}
                className={`relative flex min-h-[64px] flex-col items-start justify-between gap-1 rounded-xl border p-3 text-start shadow-card transition-colors active:scale-[0.99] ${selected ? "border-primary bg-primary-soft ring-1 ring-primary/40" : "border-border bg-surface hover:border-primary hover:bg-primary-soft"}`}
              >
                {selected ? (
                  <span className="absolute top-1.5 end-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-4 text-primary-fg">
                    {formatNumber(selectedQtyValue, { fractionDigits: 3 })} {UNIT_LABEL[ing.unit] ?? ing.unit}
                  </span>
                ) : null}
                <span className="line-clamp-2 pe-9 text-sm font-semibold text-foreground">{ing.name}</span>
                <span className="text-[11px] text-muted">واحد پایه: {UNIT_LABEL[ing.unit] ?? ing.unit}{ing.averageCost > 0 ? ` · ${formatToman(ing.averageCost)}` : ""}</span>
              </button>
            );
          })}
          {visible.length === 0 ? <p className="col-span-full rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted">قلمی یافت نشد.</p> : null}
        </div>

        <label className="block text-xs"><span className="mb-1 block font-medium">یادداشت خرید (اختیاری)</span><input name="note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} /></label>

        <div className="grid gap-2 rounded-lg border border-border bg-background p-3 text-xs sm:grid-cols-3">
          <label><span className="mb-1 block font-medium">روش پرداخت</span>
            <select name="paymentMethodId" value={methodId} onChange={(e) => setMethodId(e.target.value)} className={inputCls}>
              <option value="">بدون پرداخت (نسیه)</option>
              {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <label><span className="mb-1 block font-medium">مبلغ پرداختی (تومان)</span>
            <input name="paidAmount" dir="ltr" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={formatNumber(finalTotal)} className={inputCls} />
          </label>
          <label><span className="mb-1 block font-medium">توضیح پرداخت / یادداشت فاکتور</span><input name="paymentNote" maxLength={200} value={paymentNote} onChange={(e) => setPaymentNote(e.target.value)} className={inputCls} /></label>
        </div>
      </div>

      {lines.length === 0 ? null : (
        <aside className="hidden lg:block">
          <div className="sticky top-4 rounded-xl border border-border bg-surface p-3 shadow-card">
            <h3 className="mb-2 flex items-center justify-between text-sm font-bold"><span>سبد خرید</span><span className="text-xs font-normal text-muted">{formatNumber(lines.length)} قلم · {formatToman(finalTotal)}</span></h3>
            {cartPanel}
          </div>
        </aside>
      )}

      <div className="fixed inset-x-0 bottom-16 z-30 px-3 lg:hidden">
        {mobileCartOpen && lines.length > 0 ? (
          <div className="max-h-[72vh] overflow-y-auto rounded-t-2xl border border-border bg-surface p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">سبد خرید ({formatNumber(lines.length)})</h3>
              <button type="button" onClick={() => setMobileCartOpen(false)} className={btnTiny}>بستن <ChevronDown className="h-3.5 w-3.5" /></button>
            </div>
            {cartPanel}
          </div>
        ) : lines.length > 0 ? (
          <button type="button" onClick={() => setMobileCartOpen(true)} className="flex w-full items-center justify-between rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-fg shadow-xl">
            <span className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" />سبد خرید ({formatNumber(lines.length)})</span>
            <span className="flex items-center gap-2">{formatToman(finalTotal)} <ChevronUp className="h-4 w-4" /></span>
          </button>
        ) : null}
      </div>
    </form>
  );
}
