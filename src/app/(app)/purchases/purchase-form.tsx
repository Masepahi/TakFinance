"use client";

import { useEffect, useMemo, useRef, useState, useActionState, useSyncExternalStore } from "react";
import { ChevronDown, FileText, Pencil, Search, Settings2, ShoppingCart, Trash2, Wheat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { CartPanel } from "@/components/pos/cart-panel";
import { CategoryChips } from "@/components/pos/category-chips";
import { ProductGrid } from "@/components/pos/product-grid";
import { QtyStepper } from "@/components/pos/qty-stepper";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { parseNumberInput } from "@/lib/format/parse";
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
 * آدرس دوباره خوانده شود. شاخهٔ `?status=created`/`?error=` برای سازگاری با
 * لینک‌های قدیمی حفظ شده است؛ جریان جدید خطا/موفقیت را با ActionState می‌گیرد
 * (بدون ناوبری) و پاک‌سازی/بازیابی فرم در همان کامپوننت انجام می‌شود.
 * رندر سرور همیشه null برمی‌گرداند تا هیدریشن با مقدار پیش‌فرض یکی باشد.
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

/** پاک‌کردن پیش‌نویس (پس از ثبت موفق) + بی‌اعتبار کردن کش تا رندر بعدی null بخواند */
function clearPurchaseDraft() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* حالت خصوصی مرورگر */
  }
  draftCacheKey = null;
  draftCacheValue = null;
}

export function PurchaseForm({
  ingredients,
  paymentMethods,
  packSizesByIngredient,
  today,
  presetIngredientId,
}: {
  ingredients: PurchaseIngredient[];
  paymentMethods: PurchaseFormOption[];
  packSizesByIngredient: Record<string, Array<{ id: string; label: string; base_quantity: number }>>;
  today: string;
  /** از لینک «خرید این ماده» در انبار — در بار اول به سبد اضافه می‌شود */
  presetIngredientId?: string;
}) {
  const [category, setCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  // پیش‌نویس بازیابی‌شده (فقط سمت کلاینت)؛ رندر سرور null می‌بیند
  const restored = useSyncExternalStore(subscribePurchaseDraft, readPurchaseDraft, () => null);
  const [linesState, setLines] = useState<PurchaseCartLine[] | null>(null);
  /** قلم پریست از لینک «خرید این ماده» در انبار (?add=) — در جلوی سبد می‌نشیند. */
  const presetIng = useMemo(
    () => (presetIngredientId ? ingredients.find((i) => i.id === presetIngredientId) ?? null : null),
    [presetIngredientId, ingredients],
  );
  const presetLine = useMemo<PurchaseCartLine | null>(() => {
    if (!presetIng) return null;
    return {
      key: `${presetIng.id}-preset`,
      ingredient_id: presetIng.id,
      quantity: "1",
      unit: presetIng.unit,
      unit_price: presetIng.averageCost > 0 ? String(presetIng.averageCost) : "",
      pack_size_id: "",
      package_count: "1",
    };
  }, [presetIng]);
  const [presetRemoved, setPresetRemoved] = useState(false);
  const lines = useMemo(() => {
    const base = linesState ?? restored?.lines ?? [];
    // قلم پریست جلوی سبد می‌نشیند و با حذف دستی دیگر برنمی‌گردد
    if (!presetLine || presetRemoved || base.some((l) => l.key === presetLine.key)) return base;
    return [presetLine, ...base];
  }, [linesState, restored, presetLine, presetRemoved]);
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
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  /** فیلدهای پیشرفته هر ردیف سبد (قیمت واحد، واحد، بسته‌بندی) — پیش‌فرض بسته */
  const [advancedRows, setAdvancedRows] = useState<Record<string, boolean>>({});
  const toggleRowAdvanced = (key: string) =>
    setAdvancedRows((cur) => ({ ...cur, [key]: !cur[key] }));
  /** بخش «جزئیات فاکتور» (شماره فاکتور، ارسال، تخفیف، یادداشت‌ها) — پیش‌فرض بسته */
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  // روش پرداخت: پیش‌فرض اولین روش فهرست (کارت‌خوان طبق ترتیب جدید)
  const [methodId, setMethodId] = useState(paymentMethods[0]?.id ?? "");
  const formRef = useRef<HTMLFormElement | null>(null);
  // شمارنده کلید ردیف‌های سبد (به‌جای Date.now تا رندر خالص بماند)
  const keyCounter = useRef(0);
  const nextLineKey = (prefix: string) => `${prefix}-${(keyCounter.current += 1)}`;

  /**
   * اکشن فرم ثبت خرید — پس از موفقیت، پیش‌نویس پاک و فرم POS به حالت اولیه
   * برمی‌گردد (بدون ناوبری؛ با toast از useActionToast اطلاع داده می‌شود).
   */
  const submitPurchase = async (prev: ActionState, formData: FormData): Promise<ActionState> => {
    const result = await createPurchaseAction(prev, formData);
    if (result.success) {
      clearPurchaseDraft();
      setLines([]);
      setShipping(null);
      setDiscount(null);
      setInvoiceNo(null);
      setNote(null);
      setPaymentNote(null);
      setPurchaseDateKey(null);
      setError("");
      setMobileCartOpen(false);
    }
    return result;
  };
  const [actionState, formAction] = useActionState(submitPurchase, initialActionState);
  useActionToast(actionState);
  // خطای سرور (از آدرس/ActionState) تا زمان خطای جدید/موفقیت نمایش داده می‌شود
  const error = errorState || restored?.error || actionState.error || "";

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

  const updateLine = (key: string, patch: Partial<PurchaseCartLine>) => {
    const next = lines.map((l) => (l.key === key ? { ...l, ...patch } : l));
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
  const removeLine = (key: string) => {
    if (presetLine && key === presetLine.key) setPresetRemoved(true);
    setLines(removeCartLine(lines, key));
  };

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

  /**
   * محتوای سبد — هم‌زمان در کارت چسبان دسکتاپ و شیت موبایل رندر می‌شود؛
   * کنترل‌ها شناسه یکتا لازم ندارند (بدون Checkbox) و مقادیر هر دو نسخه یکی است.
   */
  const renderCartContent = () => (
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
                  <QtyStepper
                    onDecrement={() => changeQty(line.key, -1)}
                    onIncrement={() => changeQty(line.key, 1)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    aria-label="تنظیمات ردیف"
                    title="واحد، بسته‌بندی و قیمت واحد"
                    aria-expanded={Boolean(advancedRows[line.key])}
                    onClick={() => toggleRowAdvanced(line.key)}
                    className={advancedRows[line.key] ? "border-primary text-primary" : undefined}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </Button>
                  {ing ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      aria-label="ویرایش مشخصات قلم"
                      title="ویرایش نام، دسته‌بندی و واحد پایه"
                      onClick={() => (editingId === ing.id ? setEditingId(null) : openEdit(ing))}
                      className={editingId === ing.id ? "border-primary text-primary" : undefined}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                  <Button type="button" variant="outline" size="xs" aria-label="حذف" onClick={() => removeLine(line.key)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              {editingId === line.ingredient_id && ing ? (
                <div className="mt-2 space-y-2 rounded-lg border border-primary/40 bg-primary-soft/40 p-2 text-[11px]">
                  <p className="font-semibold text-foreground">ویرایش مشخصات «{ing.name}»</p>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block"><span className="mb-1 block">نام قلم</span>
                      <Input value={edit.name} onChange={(e) => setEdit((c) => ({ ...c, name: e.target.value }))} maxLength={80} />
                    </label>
                    <label className="block"><span className="mb-1 block">دسته‌بندی</span>
                      <Input list="purchase-ingredient-categories" value={edit.category} onChange={(e) => setEdit((c) => ({ ...c, category: e.target.value }))} placeholder="مثلاً لبنیات" />
                    </label>
                    <label className="block"><span className="mb-1 block">واحد پایه</span>
                      <NativeSelect value={edit.unit} onChange={(e) => setEdit((c) => ({ ...c, unit: e.target.value as BaseUnit }))} className="w-full">
                        <option value="g">گرم</option>
                        <option value="ml">میلی‌لیتر</option>
                        <option value="unit">عدد</option>
                      </NativeSelect>
                    </label>
                  </div>
                  <FormError message={editError} />
                  <p className="text-muted">نام و دسته همیشه قابل تغییر است؛ واحد پایه فقط قبل از اولین خرید و ورود به دستور پخت.</p>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" onClick={saveEdit} disabled={editSaving}>
                      {editSaving ? "در حال ذخیره…" : "ذخیره مشخصات"}
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => { setEditingId(null); setEditError(""); }}>
                      انصراف
                    </Button>
                  </div>
                </div>
              ) : null}
              {/* فیلدهای اصلی هر ردیف — مقدار + مبلغ کل (قیمت واحد خودکار حساب می‌شود)؛
                  واحد/بسته‌بندی/قیمت واحد پشت دکمهٔ تنظیمات ردیف */}
              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                <label className="rounded-md border border-primary/30 bg-primary-soft/40 px-1.5 py-1"><span className="mb-1 block font-medium">مبلغ کل قلم (تومان)</span>
                  <Input
                    dir="ltr"
                    inputMode="decimal"
                    value={line.line_total ?? (res.error ? "" : String(res.line_total))}
                    onChange={(e) => updateLineTotal(line.key, e.target.value)}
                    placeholder="مثلاً 1800000"
                  />
                </label>
                <label><span className="mb-1 block">مقدار ({UNIT_LABEL[line.unit]})</span>
                  <Input dir="ltr" inputMode="decimal" value={line.quantity} onChange={(e) => updateLine(line.key, { quantity: e.target.value })} />
                </label>
              </div>
              {advancedRows[line.key] ? (
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-md border border-border bg-surface p-2 text-[11px]">
                  <label><span className="mb-1 block">قیمت هر {UNIT_LABEL[line.unit]}</span>
                    <Input dir="ltr" inputMode="decimal" value={line.unit_price} onChange={(e) => updateLinePrice(line.key, e.target.value)} placeholder="خودکار از مبلغ ÷ مقدار" />
                  </label>
                  <label><span className="mb-1 block">واحد</span>
                    <NativeSelect value={line.unit} onChange={(e) => updateLine(line.key, { unit: e.target.value as PurchaseUnit, pack_size_id: e.target.value === "pack" ? line.pack_size_id : "" })} className="w-full">
                      {units.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
                    </NativeSelect>
                  </label>
                  <label><span className="mb-1 block">بسته‌بندی</span>
                    <NativeSelect value={line.pack_size_id} onChange={(e) => updateLine(line.key, { pack_size_id: e.target.value, unit: e.target.value ? "pack" : baseUnit })} className="w-full">
                      <option value="">{line.unit === "pack" ? "انتخاب بسته (الزامی)" : "بدون بسته"}</option>
                      {packs.map((p) => <option key={p.id} value={p.id}>{p.label} ({formatNumber(p.base_quantity)} {UNIT_LABEL[baseUnit]})</option>)}
                    </NativeSelect>
                  </label>
                  {line.unit === "pack" ? (
                    <label><span className="mb-1 block">تعداد بسته</span>
                      <Input dir="ltr" inputMode="numeric" value={line.package_count} onChange={(e) => updateLine(line.key, { package_count: e.target.value })} />
                      {pack ? <span className="mt-0.5 block text-muted">هر بسته {formatNumber(pack.base_quantity)} {UNIT_LABEL[baseUnit]}</span> : null}
                    </label>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
        {invalidCount > 0 ? (
          <p className="text-[11px] text-danger">
            {formatNumber(invalidCount)} قلم ناقص است؛ مقدار و قیمت واحد را کامل کنید.
          </p>
        ) : null}
      </div>

      <div className="space-y-1 rounded-lg border border-border bg-background p-3 text-xs">
        <div className="flex justify-between"><span>جمع اقلام</span><span>{formatToman(itemsTotal)}</span></div>
        {shippingNum > 0 ? <div className="flex justify-between"><span>ارسال</span><span>{formatToman(shippingNum)}</span></div> : null}
        {discountNum > 0 ? <div className="flex justify-between"><span>تخفیف</span><span className="text-danger">{formatToman(discountNum)}</span></div> : null}
        <div className="flex justify-between text-sm font-semibold"><span>مبلغ نهایی</span><span>{formatToman(finalTotal)}</span></div>
      </div>

      <FormError message={error} />

      <SubmitButton
        type="button"
        onClick={handleSubmit}
        disabled={payload.length === 0}
        pendingText="در حال ثبت…"
        size="lg"
        className="sticky bottom-0 h-11 w-full shadow-lg"
      >
        <ShoppingCart className="h-4 w-4" />
        {payload.length === 0 ? "اقلام خرید را انتخاب کنید" : `ثبت خرید و افزایش موجودی — ${formatToman(finalTotal)}`}
      </SubmitButton>
    </div>
  );

  return (
    <form ref={formRef} action={formAction} className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <input type="hidden" name="items" value={JSON.stringify(payload)} />
      <datalist id="purchase-ingredient-categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <JalaliDateInput
            key={purchaseDateKey}
            name="purchaseDate"
            defaultValue={purchaseDateKey}
            label="تاریخ خرید"
            onKeyChange={(key) => {
              if (key) setPurchaseDateKey(key);
            }}
          />
          <div className="text-xs">
            <span className="mb-1 block font-medium">جستجوی قلم</span>
            <div className="relative">
              <Search className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="نام ماده اولیه…" className="pe-8" />
            </div>
          </div>
        </div>

        <CategoryChips
          ariaLabel="دسته‌بندی اقلام خرید"
          value={category}
          onValueChange={(value) => setCategory(value)}
          options={[
            { value: "all", label: "همه اقلام" },
            ...categories.map((c) => ({ value: c, label: c })),
          ]}
        />

        <div className="rounded-lg border border-dashed border-border p-2.5">
          {!quickOpen ? (
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => { setQuickOpen(true); setQuickError(""); }}
              className="gap-1.5 p-0"
            >
              <Wheat className="h-4 w-4" /> افزودن قلم جدید (اگر در فهرست نیست)
            </Button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-semibold">قلم جدید — ماده اولیه</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="text-[11px]"><span className="mb-1 block">نام قلم</span>
                  <Input value={quick.name} onChange={(e) => setQuick((c) => ({ ...c, name: e.target.value }))} placeholder="مثلاً خامه صبحانه" />
                </label>
                <label className="text-[11px]"><span className="mb-1 block">دسته‌بندی</span>
                  <Input list="purchase-ingredient-categories" value={quick.category} onChange={(e) => setQuick((c) => ({ ...c, category: e.target.value }))} placeholder="مثلاً لبنیات" />
                </label>
                <label className="text-[11px]"><span className="mb-1 block">واحد پایه</span>
                  <NativeSelect value={quick.unit} onChange={(e) => setQuick((c) => ({ ...c, unit: e.target.value as BaseUnit }))} className="w-full">
                    <option value="g">گرم</option>
                    <option value="ml">میلی‌لیتر</option>
                    <option value="unit">عدد</option>
                  </NativeSelect>
                </label>
                <label className="text-[11px]"><span className="mb-1 block">مقدار اولیه (در واحد خرید)</span>
                  <Input dir="ltr" inputMode="decimal" value={quick.quantity} onChange={(e) => setQuick((c) => ({ ...c, quantity: e.target.value }))} placeholder="مثلاً 2" />
                </label>
                <label className="text-[11px]"><span className="mb-1 block">قیمت خرید (تومان)</span>
                  <Input dir="ltr" inputMode="decimal" value={quick.unitPrice} onChange={(e) => setQuick((c) => ({ ...c, unitPrice: e.target.value }))} placeholder="مثلاً 450000" />
                </label>
                <label className="text-[11px]"><span className="mb-1 block">حد هشدار موجودی</span>
                  <Input dir="ltr" inputMode="decimal" value={quick.threshold} onChange={(e) => setQuick((c) => ({ ...c, threshold: e.target.value }))} placeholder="اختیاری" />
                </label>
              </div>
              <FormError message={quickError} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={submitQuick} disabled={quickSaving}>
                  <Wheat className="h-3.5 w-3.5" /> {quickSaving ? "در حال ثبت…" : "ثبت و افزودن به سبد"}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => { setQuickOpen(false); setQuickError(""); }}>انصراف</Button>
              </div>
              <p className="text-[10px] text-muted">نام تکراری پذیرفته نمی‌شود؛ موجودی با ثبت همین فاکتور خرید افزایش می‌یابد.</p>
            </div>
          )}
        </div>

        <ProductGrid
          items={visible}
          selectedQty={selectedQty}
          selectedLabel={(ing, qty) => `${formatNumber(qty, { fractionDigits: 3 })} ${UNIT_LABEL[ing.unit] ?? ing.unit}`}
          onSelect={(ing) => addIngredient(ing)}
          emptyMessage="قلمی یافت نشد."
          itemClassName="min-h-[64px]"
          footer={(ing) => (
            <span className="text-[11px] text-muted">
              واحد پایه: {UNIT_LABEL[ing.unit] ?? ing.unit}{ing.averageCost > 0 ? ` · ${formatToman(ing.averageCost)}` : ""}
            </span>
          )}
        />

        <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
          <span className="block font-medium">روش پرداخت</span>
          <input type="hidden" name="paymentMethodId" value={methodId} />
          <ChipGroup
            ariaLabel="روش پرداخت خرید"
            value={methodId}
            onValueChange={(v) => setMethodId(v)}
            options={[
              { value: "", label: "بدون پرداخت (نسیه)" },
              ...paymentMethods.map((m) => ({ value: m.id, label: m.name })),
            ]}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <label><span className="mb-1 block font-medium">مبلغ پرداختی (تومان)</span>
              <Input name="paidAmount" dir="ltr" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={formatNumber(finalTotal)} />
            </label>
            <p className="flex items-end text-[11px] text-muted">
              {methodId
                ? `پرداخت کامل به‌صورت خودکار پیشنهاد می‌شود: ${formatToman(finalTotal)}`
                : "بدون ثبت پرداخت — فاکتور نسیه ثبت می‌شود."}
            </p>
          </div>
        </div>

        {/* جزئیات فاکتور — فیلدهای کم‌استفاده جمع‌شده؛ با hidden در DOM می‌مانند
            تا مقادیر نام‌دار (name) در ارسال فرم از دست نروند */}
        <div className="rounded-lg border border-border bg-background">
          <button
            type="button"
            className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold"
            aria-expanded={invoiceOpen}
            onClick={() => setInvoiceOpen((v) => !v)}
          >
            <span className="flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" /> جزئیات فاکتور
            </span>
            <ChevronDown className={`h-4 w-4 transition-transform ${invoiceOpen ? "rotate-180" : ""}`} />
          </button>
          <div className="space-y-2 border-t border-border p-3 text-xs" hidden={!invoiceOpen}>
            <div className="grid grid-cols-2 gap-2">
              <label><span className="mb-1 block font-medium">شماره فاکتور</span><Input name="invoiceNo" maxLength={60} value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} /></label>
              <label><span className="mb-1 block font-medium">هزینه ارسال</span><Input dir="ltr" inputMode="decimal" name="shippingAmount" value={shipping} onChange={(e) => setShipping(e.target.value)} placeholder="۰" /></label>
              <label><span className="mb-1 block font-medium">تخفیف فاکتور</span><Input dir="ltr" inputMode="decimal" name="discountAmount" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="۰" /></label>
              <label><span className="mb-1 block font-medium">یادداشت خرید</span><Input name="note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            </div>
            <label className="block"><span className="mb-1 block font-medium">توضیح پرداخت / یادداشت فاکتور</span><Input name="paymentNote" maxLength={200} value={paymentNote} onChange={(e) => setPaymentNote(e.target.value)} /></label>
          </div>
        </div>
      </div>

      <CartPanel
        open={mobileCartOpen}
        onOpenChange={setMobileCartOpen}
        title="سبد خرید"
        count={lines.length}
        total={finalTotal}
      >
        {() => renderCartContent()}
      </CartPanel>
    </form>
  );
}
