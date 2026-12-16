"use client";

import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Minus, Pencil, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { submitOrderAction } from "./actions";

export interface OrderOption { id: string; name: string; price_delta: number; }
export interface OrderProduct { id: string; name: string; price: number; category_id: string | null; options: OrderOption[]; }
export interface OrderMethod { id: string; name: string; code: string; }
export interface StaffOption { id: string; name: string; }
export interface CategoryOption { id: string; name: string; }

interface CartLine { key: string; product_id: string; quantity: number; note: string; modifiers: string[]; }
interface PaymentLine { method_id: string; amount: string; }

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnTiny = "inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

export function OrderForm({ products, categories, methods, staff, isAdmin, tables }: {
  products: OrderProduct[];
  categories: CategoryOption[];
  methods: OrderMethod[];
  staff: StaffOption[];
  isAdmin: boolean;
  tables: string[];
}) {
  const [categoryId, setCategoryId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [type, setType] = useState<"dine_in" | "takeaway">("dine_in");
  const [tableNo, setTableNo] = useState("");
  const [note, setNote] = useState("");
  const [discount, setDiscount] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [createdBy, setCreatedBy] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [payMode, setPayMode] = useState<"cash" | "card" | "split">("cash");
  const [splitAmounts, setSplitAmounts] = useState<Record<string, string>>({});
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const submittingRef = useRef(false);
  const tokenRef = useRef("");

  const cashMethod = methods.find((m) => m.code === "cash") ?? methods[0];
  const cardMethod = methods.find((m) => m.code === "card") ?? methods.find((m) => m.id !== cashMethod?.id) ?? cashMethod;
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const visibleProducts = useMemo(() => {
    const q = search.trim();
    return products.filter((p) => (categoryId === "all" || p.category_id === categoryId) && (!q || p.name.includes(q)));
  }, [products, categoryId, search]);

  const lineUnitPrice = (line: CartLine) => {
    const p = productMap.get(line.product_id);
    const delta = (p?.options ?? []).filter((o) => line.modifiers.includes(o.id)).reduce((s, o) => s + Number(o.price_delta), 0);
    return (p?.price ?? 0) + delta;
  };
  const subtotal = cart.reduce((s, l) => s + lineUnitPrice(l) * l.quantity, 0);
  const discountNum = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const total = Math.max(subtotal - discountNum, 0);
  const cartCount = cart.reduce((s, l) => s + l.quantity, 0);
  const splitPaid = Object.values(splitAmounts).reduce((s, v) => s + (Number(v) || 0), 0);
  const remaining = total - splitPaid;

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
  const changeQty = (key: string, delta: number) => {
    setCart((cur) => cur.map((l) => (l.key === key ? { ...l, quantity: Math.max(1, l.quantity + delta) } : l)));
  };
  const removeLine = (key: string) => setCart((cur) => cur.filter((l) => l.key !== key));
  const updateLine = (key: string, patch: Partial<CartLine>) =>
    setCart((cur) => cur.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const handleSubmit = () => {
    if (submittingRef.current || pending) return;
    setError("");
    if (cart.length === 0) { setError("سبد سفارش خالی است؛ روی محصولات بزنید."); return; }
    if (type === "dine_in" && !tableNo) { setError("برای سفارش حضوری، میز را انتخاب کنید."); return; }
    let payments: PaymentLine[] = [];
    if (payMode === "cash") { if (cashMethod) payments = [{ method_id: cashMethod.id, amount: String(total) }]; }
    else if (payMode === "card") { if (cardMethod) payments = [{ method_id: cardMethod.id, amount: String(total) }]; }
    else {
      if (total > 0 && Math.abs(remaining) > 0.5) { setError("جمع مبالغ پرداخت ترکیبی باید دقیقاً برابر مبلغ نهایی باشد."); return; }
      payments = Object.entries(splitAmounts).filter(([, v]) => Number(v) > 0).map(([method_id, v]) => ({ method_id, amount: v }));
    }
    if (total > 0 && payments.length === 0) { setError("روش پرداخت را انتخاب کنید."); return; }

    if (!tokenRef.current) tokenRef.current = crypto.randomUUID();
    const token = tokenRef.current;
    submittingRef.current = true;
    startTransition(async () => {
      try {
        const result = await submitOrderAction({
          type, tableNo: type === "dine_in" ? tableNo : "", note, discountAmount: discountNum, discountReason,
          createdBy: isAdmin ? createdBy : "", clientRequestId: token,
          items: cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity, note: l.note, modifiers: l.modifiers })),
          payments: payments.map((p) => ({ method_id: p.method_id, amount: Number(p.amount) })),
        });
        if (result?.error) {
          setError(result.error);
          tokenRef.current = "";
          submittingRef.current = false;
        }
      } catch (e) {
        // در صورت موفقیت، Server Action کاربر را به صفحه سفارش‌ها هدایت می‌کند
        if (e instanceof Error && /NEXT_REDIRECT/.test(e.message)) return;
        setError("ثبت سفارش ناموفق بود؛ دوباره تلاش کنید.");
        tokenRef.current = "";
        submittingRef.current = false;
      }
    });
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
                  <button type="button" aria-label="ویرایش/add-ons" onClick={() => setEditingKey(editing ? null : line.key)} className={btnTiny}><Pencil className="h-3.5 w-3.5" /></button>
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
        <div className="grid grid-cols-2 gap-2">
          <label><span className="mb-1 block font-medium">تخفیف (تومان)</span><input dir="ltr" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className={inputCls} /></label>
          <label><span className="mb-1 block font-medium">دلیل تخفیف</span><input value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} className={inputCls} /></label>
        </div>
        <div className="flex justify-between text-sm font-semibold"><span>مبلغ نهایی</span><span>{formatToman(total)}</span></div>
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs">
        <p className="font-semibold">روش پرداخت</p>
        <div className="grid grid-cols-3 gap-1.5">
          {([["cash", "نقدی"], ["card", "کارت‌خوان"], ["split", "ترکیبی"]] as const).map(([mode, label]) => (
            <button key={mode} type="button" onClick={() => setPayMode(mode)} className={`rounded-lg border px-2 py-2 text-xs font-medium ${payMode === mode ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted hover:text-foreground"}`}>{label}</button>
          ))}
        </div>
        {payMode === "split" ? (
          <div className="space-y-1.5">
            {methods.map((m) => (
              <div key={m.id} className="grid grid-cols-[1fr_1.2fr] items-center gap-2">
                <span>{m.name}</span>
                <input aria-label={`مبلغ ${m.name}`} dir="ltr" inputMode="decimal" placeholder="۰" value={splitAmounts[m.id] ?? ""} onChange={(e) => setSplitAmounts((cur) => ({ ...cur, [m.id]: e.target.value }))} className={inputCls} />
              </div>
            ))}
            <p className={`text-[11px] ${Math.abs(remaining) < 0.5 ? "text-success" : "text-warning"}`}>مانده: {formatToman(remaining)}</p>
          </div>
        ) : (
          <p className="text-[11px] text-muted">{payMode === "cash" ? `پرداخت کامل نقدی: ${formatToman(total)}` : `پرداخت کامل با کارت‌خوان: ${formatToman(total)}`}</p>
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
          {isAdmin && staff.length > 0 ? (
            <select value={createdBy} onChange={(e) => setCreatedBy(e.target.value)} className={`${inputCls} w-auto`} aria-label="کاربر ثبت‌کننده">
              <option value="">ثبت‌کننده: خودم</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          ) : null}
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جستجوی محصول…" className={`${inputCls} pe-8`} />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setCategoryId("all")} className={`rounded-full border px-3 py-1.5 text-xs ${categoryId === "all" ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-foreground"}`}>همه محصولات</button>
          {categories.map((c) => (
            <button key={c.id} type="button" onClick={() => setCategoryId(c.id)} className={`rounded-full border px-3 py-1.5 text-xs ${categoryId === c.id ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-foreground"}`}>{c.name}</button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {visibleProducts.map((p) => (
            <button key={p.id} type="button" onClick={() => addProduct(p.id)} className="flex min-h-[70px] flex-col items-start justify-between gap-1 rounded-xl border border-border bg-surface p-3 text-start shadow-card transition-colors hover:border-primary hover:bg-primary-soft active:scale-[0.99]">
              <span className="line-clamp-2 text-sm font-semibold text-foreground">{p.name}</span>
              <span className="text-xs font-medium text-primary">{formatToman(p.price)}</span>
            </button>
          ))}
          {visibleProducts.length === 0 ? <p className="col-span-full rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted">محصولی یافت نشد.</p> : null}
        </div>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="یادداشت کلی سفارش (اختیاری)" rows={2} className={inputCls} />
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-4 rounded-xl border border-border bg-surface p-3 shadow-card">
          <h3 className="mb-2 flex items-center justify-between text-sm font-bold"><span>سبد سفارش</span><span className="text-xs font-normal text-muted">{formatNumber(cartCount)} قلم · {formatToman(total)}</span></h3>
          {cartPanel}
        </div>
      </aside>

      {/* سبد موبایل: نوار پایین + پنل جمع‌شونده */}
      <div className="fixed inset-x-0 bottom-16 z-30 px-3 lg:hidden">
        {mobileCartOpen ? (
          <div className="max-h-[72vh] overflow-y-auto rounded-t-2xl border border-border bg-surface p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">سبد سفارش ({formatNumber(cartCount)})</h3>
              <button type="button" onClick={() => setMobileCartOpen(false)} className={btnTiny}>بستن <ChevronDown className="h-3.5 w-3.5" /></button>
            </div>
            {cartPanel}
          </div>
        ) : (
          <button type="button" onClick={() => setMobileCartOpen(true)} className="flex w-full items-center justify-between rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-fg shadow-xl">
            <span className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" />سبد سفارش ({formatNumber(cartCount)})</span>
            <span className="flex items-center gap-2">{formatToman(total)} <ChevronUp className="h-4 w-4" /></span>
          </button>
        )}
      </div>
    </div>
  );
}
