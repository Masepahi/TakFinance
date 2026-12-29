"use client";

import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Copy, Minus, Pencil, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { computeOrderDiscount, type DiscountMode } from "@/lib/orders/discount";
import { resolvePayments } from "@/lib/orders/payment-plan";
import { splitBill } from "@/lib/orders/split-bill";
import { submitOrderAction } from "./actions";

export interface OrderOption { id: string; name: string; price_delta: number; }
export interface OrderProduct { id: string; name: string; price: number; category_id: string | null; options: OrderOption[]; }
export interface OrderMethod { id: string; name: string; code: string; }
export interface CategoryOption { id: string; name: string; }
export interface TopSeller { product_id: string; name: string; quantity: number; }

interface CartLine { key: string; product_id: string; quantity: number; note: string; modifiers: string[]; }

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnTiny = "inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

export function OrderForm({ products, categories, methods, tables, topSellers, today }: {
  products: OrderProduct[];
  categories: CategoryOption[];
  methods: OrderMethod[];
  tables: string[];
  topSellers: TopSeller[];
  /** کلید میلادی امروز (از سرور) برای پیش‌فرض تاریخ سفارش */
  today: string;
}) {
  const [categoryId, setCategoryId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [type, setType] = useState<"dine_in" | "takeaway">("dine_in");
  const [tableNo, setTableNo] = useState("");
  const [placedDateKey, setPlacedDateKey] = useState(today);
  const [note, setNote] = useState("");
  const [discountMode, setDiscountMode] = useState<DiscountMode>("amount");
  const [discountValue, setDiscountValue] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [payMode, setPayMode] = useState<"cash" | "card" | "transfer" | "split" | null>(null);
  const [splitAmounts, setSplitAmounts] = useState<Record<string, string>>({});
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitPeople, setSplitPeople] = useState("2");
  const [copied, setCopied] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const submittingRef = useRef(false);
  const tokenRef = useRef("");

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const visibleProducts = useMemo(() => {
    const q = search.trim();
    if (categoryId === "top") {
      const topIds = topSellers.map((t) => t.product_id);
      return topIds
        .map((id) => productMap.get(id))
        .filter((p): p is OrderProduct => Boolean(p) && (!q || p!.name.includes(q)));
    }
    return products.filter((p) => (categoryId === "all" || p.category_id === categoryId) && (!q || p.name.includes(q)));
  }, [products, productMap, categoryId, search, topSellers]);

  const lineUnitPrice = (line: CartLine) => {
    const p = productMap.get(line.product_id);
    const delta = (p?.options ?? []).filter((o) => line.modifiers.includes(o.id)).reduce((s, o) => s + Number(o.price_delta), 0);
    return (p?.price ?? 0) + delta;
  };
  const subtotal = cart.reduce((s, l) => s + lineUnitPrice(l) * l.quantity, 0);
  const discountText = discountValue.trim();
  const rawDiscountValue = discountText === "" ? 0 : Number(discountText);
  const discountCalc = computeOrderDiscount({ subtotal, mode: discountMode, value: rawDiscountValue });
  const discountNum = discountCalc.discount;
  const total = discountCalc.total;
  const cartCount = cart.reduce((s, l) => s + l.quantity, 0);
  /** جمع تعداد انتخاب‌شدهٔ هر محصول در سبد — برای نشان تعداد روی کارت محصول */
  const selectedQty = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of cart) map.set(l.product_id, (map.get(l.product_id) ?? 0) + l.quantity);
    return map;
  }, [cart]);
  const splitPaid = Object.values(splitAmounts).reduce((s, v) => s + (Number(v) || 0), 0);
  const remaining = total - splitPaid;
  const topQty = useMemo(() => new Map(topSellers.map((t) => [t.product_id, t.quantity])), [topSellers]);

  const people = /^\d+$/.test(splitPeople.trim()) ? Number(splitPeople) : Number.NaN;
  const splitResult = splitEnabled ? splitBill(total, people) : { shares: [] as number[] };

  const addProduct = (productId: string) => {
    setError("");
    setCart((cur) => {
      const baseIdx = cur.findIndex((l) => l.product_id === productId && l.modifiers.length === 0 && !l.note);
      if (baseIdx >= 0) {
        return cur.map((l, i) => (i === baseIdx ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...cur, { key: `${productId}-${Date.now()}-${cur.length}`, product_id: productId, quantity: 1, note: "", modifiers: [] }];
    });
  };
  const changeQty = (key: string, delta: number) =>
    setCart((cur) => cur.map((l) => (l.key === key ? { ...l, quantity: Math.max(1, l.quantity + delta) } : l)));
  const removeLine = (key: string) => setCart((cur) => cur.filter((l) => l.key !== key));
  const updateLine = (key: string, patch: Partial<CartLine>) =>
    setCart((cur) => cur.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const copyShares = async () => {
    if (splitResult.shares.length === 0) return;
    const text = splitResult.shares.map((s, i) => `نفر ${formatNumber(i + 1)}: ${formatToman(s)}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("کپی سهم‌ها در این مرورگر ممکن نبود.");
    }
  };

  const handleSubmit = () => {
    if (submittingRef.current || pending) return;
    setError("");
    if (cart.length === 0) { setError("سبد سفارش خالی است؛ روی محصولات بزنید."); return; }
    if (type === "dine_in" && !tableNo) { setError("برای سفارش حضوری، میز را انتخاب کنید."); return; }
    if (placedDateKey > today) { setError("تاریخ سفارش نمی‌تواند برای آینده باشد."); return; }
    if (discountCalc.error) { setError(discountCalc.error); return; }
    // روش پرداخت نباید از قبل انتخاب شده باشد؛ عدم انتخاب = خطا
    if (total > 0 && !payMode) { setError("روش پرداخت را انتخاب کنید."); return; }
    const plan = payMode
      ? resolvePayments({ mode: payMode, total, methods, splitAmounts })
      : { payments: [] as Array<{ method_id: string; amount: number }>, error: undefined as string | undefined };
    if (plan.error) { setError(plan.error); return; }
    if (total > 0 && plan.payments.length === 0) { setError("روش پرداخت را انتخاب کنید."); return; }

    if (!tokenRef.current) tokenRef.current = crypto.randomUUID();
    const token = tokenRef.current;
    submittingRef.current = true;
    startTransition(async () => {
      try {
        const result = await submitOrderAction({
          type, tableNo: type === "dine_in" ? tableNo : "", note,
          placedDate: placedDateKey,
          discountMode, discountValue: rawDiscountValue, discountReason,
          clientRequestId: token,
          items: cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity, note: l.note, modifiers: l.modifiers })),
          payments: plan.payments.map((p) => ({ method_id: p.method_id, amount: p.amount })),
        });
        if (result?.error) {
          setError(result.error);
          tokenRef.current = "";
          submittingRef.current = false;
        }
      } catch (e) {
        // هدایت موفق (redirect) = ثبت سفارش انجام شده؛ سبد به حالت اول برمی‌گردد
        // تا سفارش بعدی اشتباً با همان سبد/توکن ثبت نشود.
        const info = `${e instanceof Error ? e.message : ""} ${
          e && typeof e === "object" && "digest" in e ? String((e as { digest?: unknown }).digest) : ""
        }`;
        if (info.includes("NEXT_REDIRECT")) {
          if (info.includes("status=created")) resetFormAfterSuccess();
          return;
        }
        setError("ثبت سفارش ناموفق بود؛ دوباره تلاش کنید.");
        tokenRef.current = "";
        submittingRef.current = false;
      }
    });
  };

  /** بازگرداندن کامل فرم POS به حالت اولیه پس از ثبت موفق سفارش */
  const resetFormAfterSuccess = () => {
    setCart([]);
    setEditingKey(null);
    setCategoryId("all");
    setSearch("");
    setType("dine_in");
    setTableNo("");
    setPlacedDateKey(today);
    setNote("");
    setDiscountMode("amount");
    setDiscountValue("");
    setDiscountReason("");
    setPayMode(null);
    setSplitAmounts({});
    setSplitEnabled(false);
    setSplitPeople("2");
    setCopied(false);
    setMobileCartOpen(false);
    setError("");
    tokenRef.current = "";
    submittingRef.current = false;
  };

  const cartPanel: ReactNode = (
    <div className="flex max-h-[78vh] flex-col gap-3 overflow-y-auto lg:max-h-[calc(100vh-9rem)]">
      <div className="space-y-1.5">
        {cart.length === 0 ? <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted">برای شروع، روی دکمه محصولات کلیک کنید.</p> : null}
        {cart.map((line) => {
          const p = productMap.get(line.product_id);
          const unit = lineUnitPrice(line);
          const editing = editingKey === line.key;
          return (
            <div key={line.key} className="rounded-lg border border-border bg-background p-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p?.name ?? "محصول"}</p>
                  <p className="text-[11px] text-muted">{formatToman(unit)} × {formatNumber(line.quantity)} = {formatToman(unit * line.quantity)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" aria-label="کاهش تعداد" onClick={() => changeQty(line.key, -1)} className="rounded-md border border-border bg-surface p-1.5 text-muted hover:text-foreground"><Minus className="h-3.5 w-3.5" /></button>
                  <span className="w-6 text-center text-sm font-semibold">{formatNumber(line.quantity)}</span>
                  <button type="button" aria-label="افزایش تعداد" onClick={() => changeQty(line.key, 1)} className="rounded-md border border-border bg-surface p-1.5 text-muted hover:text-foreground"><Plus className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label="ویرایش و افزودنی‌ها" onClick={() => setEditingKey(editing ? null : line.key)} className={btnTiny}><Pencil className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label="حذف" onClick={() => removeLine(line.key)} className={btnTiny}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              {editing ? (
                <div className="mt-2 space-y-2 border-t border-border pt-2">
                  {(p?.options ?? []).length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {(p?.options ?? []).map((o) => (
                        <label key={o.id} className="flex items-center gap-1 text-[11px]">
                          <input type="checkbox" checked={line.modifiers.includes(o.id)} onChange={(e) => updateLine(line.key, { modifiers: e.target.checked ? [...line.modifiers, o.id] : line.modifiers.filter((x) => x !== o.id) })} className="accent-[var(--color-primary)]" />
                          {o.name}{Number(o.price_delta) > 0 ? ` (+${formatNumber(o.price_delta)})` : ""}
                        </label>
                      ))}
                    </div>
                  ) : <p className="text-[11px] text-muted">این محصول افزودنی ندارد.</p>}
                  <input value={line.note} onChange={(e) => updateLine(line.key, { note: e.target.value })} placeholder="یادداشت این قلم (مثلاً کم شیر)" className={inputCls} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold">تخفیف</span>
          <div className="flex gap-1">
            <button type="button" onClick={() => { if (discountMode !== "amount") { setDiscountMode("amount"); setDiscountValue(""); } }} className={`rounded-md border px-2 py-1 text-[11px] ${discountMode === "amount" ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted"}`}>تخفیف مبلغی</button>
            <button type="button" onClick={() => { if (discountMode !== "percent") { setDiscountMode("percent"); setDiscountValue(""); } }} className={`rounded-md border px-2 py-1 text-[11px] ${discountMode === "percent" ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted"}`}>تخفیف درصدی</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className="mb-1 block font-medium">{discountMode === "percent" ? "درصد تخفیف (۰ تا ۱۰۰)" : "مبلغ تخفیف (تومان)"}</span>
            <input dir="ltr" inputMode="decimal" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} placeholder="۰" className={inputCls} />
          </label>
          <label><span className="mb-1 block font-medium">دلیل تخفیف (اختیاری)</span><input value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} className={inputCls} /></label>
        </div>
        {discountCalc.error ? <p className="text-[11px] text-danger">{discountCalc.error}</p> : null}
        <div className="space-y-1 border-t border-border pt-2">
          <div className="flex justify-between"><span>جمع اقلام</span><span>{formatToman(subtotal)}</span></div>
          <div className="flex justify-between"><span>مبلغ تخفیف</span><span className="text-danger">{formatToman(discountNum)}</span></div>
          <div className="flex justify-between text-sm font-semibold"><span>مبلغ نهایی</span><span>{formatToman(total)}</span></div>
        </div>
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" checked={splitEnabled} onChange={(e) => setSplitEnabled(e.target.checked)} className="accent-[var(--color-primary)]" />
          تقسیم دنگی صورت‌حساب
        </label>
        {splitEnabled ? (
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <label className="text-[11px]"><span className="mb-1 block">تعداد نفرات</span>
                <input dir="ltr" inputMode="numeric" value={splitPeople} onChange={(e) => setSplitPeople(e.target.value)} className={`${inputCls} w-24`} />
              </label>
              <button type="button" onClick={copyShares} disabled={splitResult.shares.length === 0} className={btnTiny}><Copy className="h-3.5 w-3.5" />{copied ? "کپی شد" : "کپی سهم‌ها"}</button>
            </div>
            {splitResult.error ? <p className="text-[11px] text-danger">{splitResult.error}</p> : (
              <ul className="grid max-h-32 grid-cols-2 gap-1 overflow-y-auto text-[11px]">
                {splitResult.shares.map((share, i) => (
                  <li key={i} className="flex justify-between rounded border border-border bg-surface px-2 py-1"><span>نفر {formatNumber(i + 1)}</span><span>{formatToman(share)}</span></li>
                ))}
              </ul>
            )}
            <p className="text-[10px] text-muted">این بخش فقط برای محاسبه سهم هر نفر است و سفارش یا پرداخت جداگانه‌ای ایجاد نمی‌کند.</p>
          </div>
        ) : null}
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
        <p className="font-semibold">روش پرداخت</p>
        <div className="grid grid-cols-2 gap-1.5">
          {([["cash", "نقدی"], ["card", "کارت‌خوان"], ["transfer", "کارت به کارت"], ["split", "ترکیبی"]] as const).map(([mode, label]) => (
            <button key={mode} type="button" onClick={() => setPayMode(mode)} className={`rounded-lg border px-2 py-2 text-xs font-medium ${payMode === mode ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted hover:text-foreground"}`}>{label}</button>
          ))}
        </div>
        {payMode === null ? (
          <p className="text-[11px] font-medium text-warning">روش پرداخت را انتخاب کنید.</p>
        ) : payMode === "split" ? (
          <div className="space-y-1.5">
            {methods.map((m) => (
              <div key={m.id} className="grid grid-cols-[1fr_1.2fr] items-center gap-2">
                <span>{m.name}</span>
                <input aria-label={`مبلغ ${m.name}`} dir="ltr" inputMode="decimal" placeholder="۰" value={splitAmounts[m.id] ?? ""} onChange={(e) => setSplitAmounts((cur) => ({ ...cur, [m.id]: e.target.value }))} className={inputCls} />
              </div>
            ))}
            <p className={`text-[11px] ${Math.abs(remaining) < 0.001 ? "text-success" : "text-warning"}`}>مانده: {formatToman(remaining)}</p>
          </div>
        ) : (
          <p className="text-[11px] text-muted">
            {payMode === "cash" ? `پرداخت کامل نقدی: ${formatToman(total)}`
              : payMode === "transfer" ? `پرداخت کامل کارت به کارت: ${formatToman(total)}`
              : `پرداخت کامل با کارت‌خوان: ${formatToman(total)}`}
          </p>
        )}
      </div>

      {error ? <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p> : null}

      <button type="button" onClick={handleSubmit} disabled={pending || cart.length === 0} className="sticky bottom-0 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50">
        <ShoppingCart className="h-4 w-4" />{pending ? "در حال ثبت سفارش…" : "تأیید پرداخت و ثبت سفارش"}
      </button>
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <select value={type} onChange={(e) => setType(e.target.value as "dine_in" | "takeaway")} className={`${inputCls} w-auto`} aria-label="نوع سفارش">
            <option value="dine_in">حضوری (میز)</option>
            <option value="takeaway">بیرون‌بر</option>
          </select>
          {type === "dine_in" ? (
            <select value={tableNo} onChange={(e) => setTableNo(e.target.value)} className={`${inputCls} w-auto`} aria-label="شماره میز">
              <option value="">انتخاب میز</option>
              {tables.map((t) => <option key={t} value={t}>میز {t}</option>)}
            </select>
          ) : null}
          <div className="min-w-[168px]">
            <JalaliDateInput
              key={placedDateKey}
              name="placedDate"
              defaultValue={placedDateKey}
              label="تاریخ سفارش"
              onKeyChange={(key) => {
                if (key) setPlacedDateKey(key);
              }}
            />
          </div>
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جستجوی محصول…" className={`${inputCls} pe-8`} />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setCategoryId("all")} className={`rounded-full border px-3 py-1.5 text-xs ${categoryId === "all" ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-foreground"}`}>همه محصولات</button>
          <button type="button" onClick={() => setCategoryId("top")} className={`rounded-full border px-3 py-1.5 text-xs ${categoryId === "top" ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-foreground"}`}>پرفروش‌ها</button>
          {categories.map((c) => (
            <button key={c.id} type="button" onClick={() => setCategoryId(c.id)} className={`rounded-full border px-3 py-1.5 text-xs ${categoryId === c.id ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-foreground"}`}>{c.name}</button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {visibleProducts.map((p) => {
            const selectedQtyValue = selectedQty.get(p.id) ?? 0;
            const selected = selectedQtyValue > 0;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => addProduct(p.id)}
                className={`relative flex min-h-[70px] flex-col items-start justify-between gap-1 rounded-xl border p-3 text-start shadow-card transition-colors active:scale-[0.99] ${selected ? "border-primary bg-primary-soft ring-1 ring-primary/40" : "border-border bg-surface hover:border-primary hover:bg-primary-soft"}`}
              >
                {selected ? (
                  <span className="absolute top-1.5 end-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-4 text-primary-fg">
                    {formatNumber(selectedQtyValue)}
                  </span>
                ) : null}
                <span className="line-clamp-2 pe-9 text-sm font-semibold text-foreground">{p.name}</span>
                <span className="flex w-full items-center justify-between gap-1 text-xs font-medium text-primary">
                  <span>{formatToman(p.price)}</span>
                  {categoryId === "top" && topQty.get(p.id) ? <span className="text-[10px] font-normal text-muted">{formatNumber(topQty.get(p.id) ?? 0)} فروش</span> : null}
                </span>
              </button>
            );
          })}
          {visibleProducts.length === 0 ? (
            <p className="col-span-full rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted">
              {categoryId === "top" && topSellers.length === 0 ? "هنوز فروش کافی برای نمایش پرفروش‌ها ثبت نشده است." : "محصولی یافت نشد."}
            </p>
          ) : null}
        </div>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="یادداشت کلی سفارش (اختیاری)" rows={2} className={inputCls} />
      </div>

      {cart.length === 0 ? null : (
        <aside className="hidden lg:block">
          <div className="sticky top-4 rounded-xl border border-border bg-surface p-3 shadow-card">
            <h3 className="mb-2 flex items-center justify-between text-sm font-bold"><span>سبد سفارش</span><span className="text-xs font-normal text-muted">{formatNumber(cartCount)} قلم · {formatToman(total)}</span></h3>
            {cartPanel}
          </div>
        </aside>
      )}

      <div className="fixed inset-x-0 bottom-16 z-30 px-3 lg:hidden">
        {mobileCartOpen && cart.length > 0 ? (
          <div className="max-h-[72vh] overflow-y-auto rounded-t-2xl border border-border bg-surface p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">سبد سفارش ({formatNumber(cartCount)})</h3>
              <button type="button" onClick={() => setMobileCartOpen(false)} className={btnTiny}>بستن <ChevronDown className="h-3.5 w-3.5" /></button>
            </div>
            {cartPanel}
          </div>
        ) : cart.length > 0 ? (
          <button type="button" onClick={() => setMobileCartOpen(true)} className="flex w-full items-center justify-between rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-fg shadow-xl">
            <span className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" />سبد سفارش ({formatNumber(cartCount)})</span>
            <span className="flex items-center gap-2">{formatToman(total)} <ChevronUp className="h-4 w-4" /></span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
