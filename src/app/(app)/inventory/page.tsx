import { Suspense } from "react";
import { Boxes, Loader2, Plus, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { addPackSizeAction, adjustInventoryAction, createIngredientAction, updateIngredientAction } from "./actions";

export const metadata = { title: "انبار" };

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
const MOVE_LABELS: Record<string, string> = { purchase: "خرید", usage: "مصرف", waste: "ضایعات", adjustment: "اصلاح", return: "برگشت" };

interface IngredientRow { id: string; name: string; unit: string; low_stock_threshold: number; average_cost: number; default_supplier_id: string | null; is_active: boolean; }
interface InvItemRow { id: string; ingredient_id: string; packaging_type: string; quantity: number; unit_count: number; pack_size_id: string | null; expiry_date: string | null; }
interface PackRow { id: string; ingredient_id: string; label: string; base_quantity: number; }
interface SupplierRow { id: string; name: string; }
interface MovementRow { id: string; ingredient_id: string; movement_type: string; quantity: number; unit_cost: number; reference_type: string | null; reason: string | null; created_at: string; }

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnPrimary = "inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover";
const btnTiny = "rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  "ingredient-created": { ok: true, text: "ماده اولیه ثبت شد." },
  "ingredient-updated": { ok: true, text: "مشخصات ماده به‌روزرسانی شد." },
  "pack-added": { ok: true, text: "اندازه بسته‌بندی اضافه شد." },
  adjusted: { ok: true, text: "موجودی اصلاح شد." },
  "error-invalid": { ok: false, text: "ورودی نامعتبر است." },
  "error-duplicate": { ok: false, text: "این اندازه بسته قبلاً ثبت شده است." },
  "error-save": { ok: false, text: "ذخیره تغییرات ناموفق بود." },
};

export default function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  return (
    <>
      <PageHeader title="انبار" description="موجودی مواد اولیه، بسته‌بندی فیزیکی، حد هشدار و تاریخچه حرکت‌ها" />
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری…</div>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const statusKey = typeof params.status === "string" ? params.status : "";
  const errorMsg = typeof params.error === "string" ? params.error : "";
  const status = errorMsg ? { ok: false, text: errorMsg } : MESSAGES[statusKey] ?? (statusKey.startsWith("error-") ? { ok: false, text: "عملیات ناموفق بود؛ موجودی یا ورودی را بررسی کنید." } : null);
  const db = getAdminClient();
  const [ingRes, invRes, packRes, supRes, movRes] = await Promise.all([
    db.from("ingredients").select("id, name, unit, low_stock_threshold, average_cost, default_supplier_id, is_active").order("name"),
    db.from("inventory_items").select("id, ingredient_id, packaging_type, quantity, unit_count, pack_size_id, expiry_date"),
    db.from("ingredient_pack_sizes").select("id, ingredient_id, label, base_quantity"),
    db.from("suppliers").select("id, name").eq("is_active", true).order("name"),
    db.from("inventory_movements").select("id, ingredient_id, movement_type, quantity, unit_cost, reference_type, reason, created_at").order("created_at", { ascending: false }).limit(40),
  ]);
  const ingredients = (ingRes.data ?? []) as IngredientRow[];
  const invItems = (invRes.data ?? []) as InvItemRow[];
  const packs = (packRes.data ?? []) as PackRow[];
  const suppliers = (supRes.data ?? []) as SupplierRow[];
  const movements = (movRes.data ?? []) as MovementRow[];
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const supMap = new Map(suppliers.map((s) => [s.id, s.name]));
  const stockFor = (id: string) => invItems.filter((x) => x.ingredient_id === id && x.quantity > 0);
  const totalValue = ingredients.reduce((sum, ing) => sum + stockFor(ing.id).reduce((s, x) => s + x.quantity, 0) * ing.average_cost, 0);
  const lowStock = ingredients.filter((i) => i.is_active && i.low_stock_threshold > 0 && stockFor(i.id).reduce((s, x) => s + x.quantity, 0) <= i.low_stock_threshold);
  const expiring = invItems.filter((x) => x.expiry_date && x.quantity > 0).sort((a, b) => (a.expiry_date ?? "").localeCompare(b.expiry_date ?? "")).slice(0, 8);

  return (
    <div className="space-y-4">
      {status ? <div className={`rounded-lg border px-3 py-2.5 text-sm ${status.ok ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>{status.text}</div> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardBody><p className="text-xs text-muted">ارزش کل موجودی انبار</p><p className="mt-1 text-lg font-bold">{formatToman(totalValue)}</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-muted">مواد زیر حد هشدار</p><p className={`mt-1 text-lg font-bold ${lowStock.length > 0 ? "text-danger" : ""}`}>{formatNumber(lowStock.length)}</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-muted">تعداد مواد اولیه فعال</p><p className="mt-1 text-lg font-bold">{formatNumber(ingredients.filter((i) => i.is_active).length)}</p></CardBody></Card>
      </div>

      {lowStock.length > 0 ? (
        <div className="flex flex-wrap items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs leading-5 text-warning">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>کمبود موجودی: {lowStock.map((i) => i.name).join("، ")}</span>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ماده اولیه جدید" description="واحد پایه برای موجودی و دستور پخت استفاده می‌شود." />
          <CardBody>
            <form action={createIngredientAction} className="space-y-2.5">
              <input name="name" required placeholder="نام ماده (مثلاً دانه قهوه)" className={inputCls} />
              <div className="grid grid-cols-2 gap-2">
                <select name="unit" className={inputCls} aria-label="واحد پایه">
                  <option value="g">گرم (g)</option><option value="ml">میلی‌لیتر (ml)</option><option value="unit">عدد (unit)</option>
                </select>
                <input name="threshold" placeholder="حد هشدار" inputMode="decimal" dir="ltr" className={inputCls} />
              </div>
              <select name="supplierId" className={inputCls} aria-label="تأمین‌کننده پیش‌فرض">
                <option value="">بدون تأمین‌کننده پیش‌فرض</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <button className={btnPrimary}><Plus className="h-4 w-4" /> افزودن ماده</button>
            </form>
            <p className="mt-2 text-[11px] text-muted">موجودی اولیه را می‌توانید از طریق «اصلاح موجودی» یا ثبت خرید اضافه کنید.</p>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={`موجودی مواد (${formatNumber(ingredients.length)})`} description="موجودی کل، بسته‌های بسته/باز، میانگین بهای خرید و عملیات" actions={<Boxes className="h-4 w-4 text-muted" />} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b border-border bg-background text-xs text-muted"><th className="px-3 py-2.5 text-start font-medium">ماده</th><th className="px-3 py-2.5 text-start font-medium">موجودی کل</th><th className="px-3 py-2.5 text-start font-medium">بسته‌ها (بسته/باز)</th><th className="px-3 py-2.5 text-start font-medium">میانگین بها</th><th className="px-3 py-2.5 text-start font-medium">عملیات</th></tr></thead>
              <tbody>
                {ingredients.length === 0 ? <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">ماده اولیه‌ای ثبت نشده است.</td></tr> : null}
                {ingredients.map((ing) => {
                  const rows = stockFor(ing.id);
                  const qty = rows.reduce((s, x) => s + x.quantity, 0);
                  const sealed = rows.filter((x) => x.packaging_type === "sealed").reduce((s, x) => s + x.unit_count, 0);
                  const opened = rows.filter((x) => x.packaging_type === "opened").reduce((s, x) => s + x.unit_count, 0);
                  const low = ing.is_active && ing.low_stock_threshold > 0 && qty <= ing.low_stock_threshold;
                  const myPacks = packs.filter((p) => p.ingredient_id === ing.id);
                  return (
                    <tr key={ing.id} className="border-b border-border align-top last:border-0">
                      <td className="px-3 py-3">
                        <p className="flex items-center gap-2 font-medium">{ing.name} {!ing.is_active ? <Badge tone="neutral">غیرفعال</Badge> : null}</p>
                        <p className="text-xs text-muted">{supMap.get(ing.default_supplier_id ?? "") ?? "بدون تأمین‌کننده"} · حد هشدار {formatNumber(ing.low_stock_threshold)} {UNIT_LABELS[ing.unit]}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span className={low ? "font-semibold text-danger" : "font-semibold"}>{formatNumber(qty)} {UNIT_LABELS[ing.unit]}</span>
                        {low ? <p className="text-[11px] text-danger">کمبود موجودی</p> : null}
                      </td>
                      <td className="px-3 py-3 text-xs">{formatNumber(sealed)} بسته · {formatNumber(opened)} باز</td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs">{formatNumber(ing.average_cost, { fractionDigits: 2 })} تومان / {UNIT_LABELS[ing.unit]}</td>
                      <td className="px-3 py-3">
                        <details>
                          <summary className="inline-flex cursor-pointer items-center gap-1 text-xs text-primary"><SlidersHorizontal className="h-3.5 w-3.5" /> مدیریت</summary>
                          <div className="mt-2 w-72 space-y-3 rounded-lg border border-border bg-background p-3">
                            <form action={adjustInventoryAction} className="space-y-2">
                              <p className="text-[11px] font-semibold text-foreground">اصلاح موجودی (+ افزایش / − کاهش)</p>
                              <input type="hidden" name="ingredientId" value={ing.id} />
                              <div className="grid grid-cols-2 gap-2">
                                <input name="delta" placeholder="مقدار ±" required dir="ltr" className={inputCls} />
                                <select name="packagingType" className={inputCls} aria-label="نوع بسته"><option value="opened">باز</option><option value="sealed">بسته</option></select>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <input name="unitCount" placeholder="تعداد بسته" defaultValue={1} dir="ltr" className={inputCls} />
                                <input name="expiryDate" type="date" className={inputCls} aria-label="تاریخ انقضا" />
                              </div>
                              {myPacks.length > 0 ? <select name="packSizeId" className={inputCls} aria-label="اندازه بسته"><option value="">بدون اندازه بسته</option>{myPacks.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select> : null}
                              <input name="reason" placeholder="دلیل اصلاح (الزامی)" required className={inputCls} />
                              <button className={btnPrimary}>ثبت اصلاح</button>
                            </form>
                            <form action={updateIngredientAction} className="space-y-2 border-t border-border pt-2">
                              <input type="hidden" name="id" value={ing.id} />
                              <input name="name" defaultValue={ing.name} className={inputCls} aria-label="نام" />
                              <div className="grid grid-cols-2 gap-2">
                                <input name="threshold" defaultValue={ing.low_stock_threshold} dir="ltr" className={inputCls} aria-label="حد هشدار" />
                                <select name="supplierId" defaultValue={ing.default_supplier_id ?? ""} className={inputCls} aria-label="تأمین‌کننده"><option value="">بدون تأمین‌کننده</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                              </div>
                              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="isActive" defaultChecked={ing.is_active} className="accent-[var(--color-primary)]" /> فعال</label>
                              <button className={btnTiny}>ذخیره مشخصات</button>
                            </form>
                            <form action={addPackSizeAction} className="space-y-2 border-t border-border pt-2">
                              <p className="text-[11px] font-semibold text-foreground">افزودن اندازه بسته‌بندی</p>
                              <input type="hidden" name="ingredientId" value={ing.id} />
                              <div className="grid grid-cols-2 gap-2">
                                <input name="label" placeholder="مثلاً بسته ۱ کیلویی" required className={inputCls} />
                                <input name="baseQuantity" placeholder="مقدار پایه" required dir="ltr" className={inputCls} />
                              </div>
                              <button className={btnTiny}><Plus className="h-3 w-3" /> افزودن بسته</button>
                              {myPacks.length > 0 ? <p className="text-[11px] text-muted">{myPacks.map((p) => `${p.label} = ${formatNumber(p.base_quantity)} ${UNIT_LABELS[ing.unit]}`).join(" · ")}</p> : null}
                            </form>
                          </div>
                        </details>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="اقلام نزدیک به انقضا" description="بر اساس تاریخ انقضای ثبت‌شده در بسته‌ها" />
          <CardBody>
            {expiring.length === 0 ? <p className="text-xs text-muted">تاریخ انقضایی ثبت نشده است.</p> : (
              <ul className="space-y-1.5 text-xs">
                {expiring.map((x) => (
                  <li key={x.id} className="flex justify-between gap-2 rounded border border-border bg-background px-2 py-1.5">
                    <span>{ingMap.get(x.ingredient_id)?.name ?? "—"}</span>
                    <span className="text-muted">{formatNumber(x.quantity)} {UNIT_LABELS[ingMap.get(x.ingredient_id)?.unit ?? "unit"]} · {formatJalali(`${x.expiry_date}T12:00:00Z`, { style: "short" })}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="آخرین حرکت‌های موجودی" description="هر تغییر با دلیل و نوع ثبت می‌شود" />
          <CardBody>
            {movements.length === 0 ? <p className="text-xs text-muted">حرکتی ثبت نشده است.</p> : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border text-muted"><th className="px-2 py-1.5 text-start font-medium">ماده</th><th className="px-2 py-1.5 text-start font-medium">نوع</th><th className="px-2 py-1.5 text-start font-medium">مقدار</th><th className="px-2 py-1.5 text-start font-medium">بهای واحد</th><th className="px-2 py-1.5 text-start font-medium">دلیل</th><th className="px-2 py-1.5 text-start font-medium">زمان</th></tr></thead>
                  <tbody>
                    {movements.map((m) => (
                      <tr key={m.id} className="border-b border-border last:border-0">
                        <td className="px-2 py-1.5">{ingMap.get(m.ingredient_id)?.name ?? "—"}</td>
                        <td className="px-2 py-1.5">{MOVE_LABELS[m.movement_type] ?? m.movement_type}</td>
                        <td className={`px-2 py-1.5 ${m.quantity < 0 ? "text-danger" : "text-success"}`}>{formatNumber(m.quantity, { fractionDigits: 3 })}</td>
                        <td className="px-2 py-1.5">{formatNumber(m.unit_cost, { fractionDigits: 2 })}</td>
                        <td className="px-2 py-1.5 text-muted">{m.reason ?? "—"}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-muted">{formatJalali(m.created_at, { style: "short" })} {formatJalali(m.created_at, { style: "short" }) ? "" : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
