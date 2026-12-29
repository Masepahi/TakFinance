"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { ChevronDown, Copy, Pencil, Search, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ChipGroup } from "@/components/ui/chip-group";
import { Textarea } from "@/components/ui/textarea";
import { CartPanel } from "@/components/pos/cart-panel";
import { CategoryChips } from "@/components/pos/category-chips";
import { ProductGrid } from "@/components/pos/product-grid";
import { QtyStepper } from "@/components/pos/qty-stepper";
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
  /** روش پرداخت پیش‌فرض «کارت‌خوان» — پرتکرارترین عملیات بدون انتخاب تکراری انجام می‌شود. */
  const [payMode, setPayMode] = useState<"cash" | "card" | "transfer" | "split">("card");
  /** بخش «گزینه‌های بیشتر» سبد (تخفیف، دنگی، تاریخ، یادداشت) — پیش‌فرض بسته */
  const [advancedOpen, setAdvancedOpen] = useState(false);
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
    const plan = resolvePayments({ mode: payMode, total, methods, splitAmounts });
    if (plan.error) { setError(plan.error); return; }
    if (total > 0 && plan.payments.length === 0) { setError("روش پرداخت در دسترس نیست؛ از مدیر بخواهید روش‌های پرداخت را در تنظیمات بررسی کند."); return; }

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
          toast.error(result.error);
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
          if (info.includes("status=created")) {
            toast.success("سفارش با موفقیت ثبت شد.");
            resetFormAfterSuccess();
          }
          return;
        }
        setError("ثبت سفارش ناموفق بود؛ دوباره تلاش کنید.");
        toast.error("ثبت سفارش ناموفق بود؛ دوباره تلاش کنید.");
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
    setPayMode("card");
    setAdvancedOpen(false);
    setSplitAmounts({});
    setSplitEnabled(false);
    setSplitPeople("2");
    setCopied(false);
    setMobileCartOpen(false);
    setError("");
    tokenRef.current = "";
    submittingRef.current = false;
  };

  /**
   * محتوای سبد — هم‌زمان در کارت چسبان دسکتاپ و شیت موبایل رندر می‌شود؛
   * `surface` برای یکتا ماندن شناسهٔ کنترل‌ها (Checkbox/Label) است.
   */
  const renderCartContent = (surface: "desktop" | "mobile") => {
    const domId = (id: string) => `${surface}-${id}`;
    return (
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
                    <QtyStepper
                      onDecrement={() => changeQty(line.key, -1)}
                      onIncrement={() => changeQty(line.key, 1)}
                    >
                      {formatNumber(line.quantity)}
                    </QtyStepper>
                    <Button type="button" variant="outline" size="xs" aria-label="ویرایش و افزودنی‌ها" onClick={() => setEditingKey(editing ? null : line.key)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" variant="outline" size="xs" aria-label="حذف" onClick={() => removeLine(line.key)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                {editing ? (
                  <div className="mt-2 space-y-2 border-t border-border pt-2">
                    {(p?.options ?? []).length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {(p?.options ?? []).map((o) => (
                          <div key={o.id} className="flex items-center gap-1.5">
                            <Checkbox
                              id={domId(`${line.key}-${o.id}`)}
                              checked={line.modifiers.includes(o.id)}
                              onCheckedChange={(checked) => updateLine(line.key, {
                                modifiers: checked === true
                                  ? [...line.modifiers, o.id]
                                  : line.modifiers.filter((x) => x !== o.id),
                              })}
                            />
                            <Label htmlFor={domId(`${line.key}-${o.id}`)} className="text-[11px] font-normal text-muted">
                              {o.name}{Number(o.price_delta) > 0 ? ` (+${formatNumber(o.price_delta)})` : ""}
                            </Label>
                          </div>
                        ))}
                      </div>
                    ) : <p className="text-[11px] text-muted">این محصول افزودنی ندارد.</p>}
                    <Input value={line.note} onChange={(e) => updateLine(line.key, { note: e.target.value })} placeholder="یادداشت این قلم (مثلاً کم شیر)" />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* خلاصهٔ مبلغ — همیشه نمایان؛ دکمهٔ «گزینه‌های بیشتر» تخفیف/دنگی/تاریخ/یادداشت را باز می‌کند */}
        <div className="space-y-1.5 rounded-lg border border-border bg-background p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold">جمع سفارش</span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
            >
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${advancedOpen ? "rotate-180" : ""}`} />
              {advancedOpen ? "بستن گزینه‌ها" : "گزینه‌های بیشتر"}
            </Button>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between"><span>جمع اقلام</span><span>{formatToman(subtotal)}</span></div>
            {discountNum > 0 ? (
              <div className="flex justify-between"><span>مبلغ تخفیف</span><span className="text-danger">{formatToman(discountNum)}</span></div>
            ) : null}
            <div className="flex justify-between text-sm font-semibold"><span>مبلغ نهایی</span><span>{formatToman(total)}</span></div>
          </div>
        </div>

        {advancedOpen ? (
          <div className="space-y-3">
            {/* تخفیف — گزینهٔ پیشرفته */}
            <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">تخفیف</span>
                <ChipGroup
                  size="sm"
                  ariaLabel="حالت تخفیف"
                  value={discountMode}
                  onValueChange={(mode) => { if (mode !== discountMode) { setDiscountMode(mode); setDiscountValue(""); } }}
                  options={[
                    { value: "amount", label: "تخفیف مبلغی" },
                    { value: "percent", label: "تخفیف درصدی" },
                  ]}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="mb-1 block font-medium">{discountMode === "percent" ? "درصد تخفیف (۰ تا ۱۰۰)" : "مبلغ تخفیف (تومان)"}</span>
                  <Input dir="ltr" inputMode="decimal" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} placeholder="۰" />
                </label>
                <label><span className="mb-1 block font-medium">دلیل تخفیف (اختیاری)</span><Input value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} /></label>
              </div>
              {discountCalc.error ? <p className="text-[11px] text-danger">{discountCalc.error}</p> : null}
            </div>

            {/* تقسیم دنگی — گزینهٔ پیشرفته */}
            <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
              <div className="flex items-center gap-2">
                <Checkbox id={domId("split-bill")} checked={splitEnabled} onCheckedChange={(checked) => setSplitEnabled(checked === true)} />
                <Label htmlFor={domId("split-bill")} className="text-xs font-semibold">
                  تقسیم دنگی صورت‌حساب
                </Label>
              </div>
              {splitEnabled ? (
                <div className="space-y-2">
                  <div className="flex items-end gap-2">
                    <label className="text-[11px]"><span className="mb-1 block">تعداد نفرات</span>
                      <Input dir="ltr" inputMode="numeric" value={splitPeople} onChange={(e) => setSplitPeople(e.target.value)} className="w-24" />
                    </label>
                    <Button type="button" variant="outline" size="xs" onClick={copyShares} disabled={splitResult.shares.length === 0}>
                      <Copy className="h-3.5 w-3.5" />{copied ? "کپی شد" : "کپی سهم‌ها"}
                    </Button>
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

            {/* تاریخ و یادداشت سفارش — گزینهٔ پیشرفته */}
            <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
              <p className="font-semibold">تاریخ و یادداشت سفارش</p>
              <JalaliDateInput
                key={placedDateKey}
                name="placedDate"
                defaultValue={placedDateKey}
                ariaLabel="تاریخ سفارش"
                onKeyChange={(key) => {
                  if (key) setPlacedDateKey(key);
                }}
              />
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="یادداشت کلی سفارش (اختیاری)" rows={2} />
            </div>
          </div>
        ) : null}

        <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
          <p className="font-semibold">روش پرداخت</p>
          <ChipGroup
            size="lg"
            className="grid grid-cols-2 gap-1.5"
            ariaLabel="روش پرداخت"
            value={payMode}
            onValueChange={(mode) => setPayMode(mode)}
            options={([["cash", "نقدی"], ["card", "کارت‌خوان"], ["transfer", "کارت به کارت"], ["split", "ترکیبی"]] as const).map(([mode, label]) => ({ value: mode, label }))}
          />
          {payMode === "split" ? (
            <div className="space-y-1.5">
              {methods.map((m) => (
                <div key={m.id} className="grid grid-cols-[1fr_1.2fr] items-center gap-2">
                  <span>{m.name}</span>
                  <Input aria-label={`مبلغ ${m.name}`} dir="ltr" inputMode="decimal" placeholder="۰" value={splitAmounts[m.id] ?? ""} onChange={(e) => setSplitAmounts((cur) => ({ ...cur, [m.id]: e.target.value }))} />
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

        <FormError message={error} />

        <Button
          type="button"
          size="lg"
          className="sticky bottom-0 h-11 w-full"
          onClick={handleSubmit}
          disabled={pending || cart.length === 0}
        >
          <ShoppingCart className="h-4 w-4" />{pending ? "در حال ثبت سفارش…" : "تأیید پرداخت و ثبت سفارش"}
        </Button>
      </div>
    );
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,220px)_1fr]">
          <div>
            {/* نوع سفارش و میز در یک سلکت: بیرون‌بر یا حضوری روی یک میز */}
            <NativeSelect
              aria-label="نوع سفارش"
              value={type === "takeaway" ? "takeaway" : tableNo ? `dine:${tableNo}` : ""}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "takeaway") {
                  setType("takeaway");
                  setTableNo("");
                } else if (v.startsWith("dine:")) {
                  setType("dine_in");
                  setTableNo(v.slice("dine:".length));
                } else {
                  setType("dine_in");
                  setTableNo("");
                }
              }}
            >
              <option value="">حضوری — انتخاب میز</option>
              <option value="takeaway">بیرون‌بر</option>
              {tables.map((t) => (
                <option key={t} value={`dine:${t}`}>میز {t}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جستجوی محصول…" className="pe-8" />
          </div>
        </div>

        <CategoryChips
          ariaLabel="دسته‌بندی محصولات"
          value={categoryId}
          onValueChange={(value) => setCategoryId(value)}
          options={[
            { value: "all", label: "همه محصولات" },
            { value: "top", label: "پرفروش‌ها" },
            ...categories.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />

        <ProductGrid
          items={visibleProducts}
          selectedQty={selectedQty}
          selectedLabel={(_product, qty) => formatNumber(qty)}
          onSelect={(p) => addProduct(p.id)}
          emptyMessage={categoryId === "top" && topSellers.length === 0 ? "هنوز فروش کافی برای نمایش پرفروش‌ها ثبت نشده است." : "محصولی یافت نشد."}
          footer={(p) => (
            <span className="text-xs font-medium text-primary">{formatToman(p.price)}</span>
          )}
        />
      </div>

      <CartPanel
        open={mobileCartOpen}
        onOpenChange={setMobileCartOpen}
        title="سبد سفارش"
        count={cartCount}
        total={total}
        onQuickSubmit={handleSubmit}
        quickSubmitLabel="ثبت با کارت‌خوان"
        quickSubmitPending={pending}
      >
        {(surface) => renderCartContent(surface)}
      </CartPanel>
    </div>
  );
}
