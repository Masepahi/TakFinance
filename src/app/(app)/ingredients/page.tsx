import { Suspense } from "react";
import Link from "next/link";
import { Boxes, Loader2, Pencil, Plus, Wheat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { addPackSizeAction, createIngredientAction, updateIngredientAction } from "./actions";

export const metadata = { title: "مواد اولیه" };

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnPrimary = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover";
const btnSecondary = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-border-strong";
const btnTiny = "rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  created: { ok: true, text: "ماده اولیه جدید ثبت شد." },
  updated: { ok: true, text: "مشخصات ماده اولیه به‌روزرسانی شد." },
  "pack-added": { ok: true, text: "اندازه بسته‌بندی اضافه شد." },
  "error-invalid": { ok: false, text: "ورودی نامعتبر است؛ نام، دسته و حد هشدار را بررسی کنید." },
  "error-duplicate": { ok: false, text: "ماده اولیه‌ای با همین نام قبلاً ثبت شده است." },
  "error-save": { ok: false, text: "ذخیره تغییرات ناموفق بود." },
};

interface IngredientRow {
  id: string; name: string; unit: string; category: string | null;
  average_cost: number; low_stock_threshold: number; is_active: boolean;
}
interface PackRow { id: string; ingredient_id: string; label: string; base_quantity: number; }

export default function IngredientsPage({ searchParams }: PageProps<"/ingredients">) {
  return (
    <>
      <PageHeader
        title="مواد اولیه"
        description="مدیریت مستقل مواد اولیه: نام، دسته‌بندی، واحد پایه، موجودی، میانگین قیمت خرید و حد هشدار"
      />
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
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const catFilter = typeof params.cat === "string" ? params.cat : "";
  const status = statusKey
    ? MESSAGES[statusKey] ?? (statusKey.startsWith("error-") ? { ok: false, text: "عملیات ناموفق بود؛ ورودی را بررسی کنید." } : null)
    : null;

  const db = getAdminClient();
  const [ingRes, invRes, packRes] = await Promise.all([
    db.from("ingredients").select("id, name, unit, category, average_cost, low_stock_threshold, is_active").order("name"),
    db.from("inventory_items").select("ingredient_id, quantity").gt("quantity", 0),
    db.from("ingredient_pack_sizes").select("id, ingredient_id, label, base_quantity"),
  ]);
  if (ingRes.error) {
    return <Card><CardBody className="text-sm text-danger">خواندن مواد اولیه ناموفق بود.</CardBody></Card>;
  }
  const all = (ingRes.data ?? []) as IngredientRow[];
  const invItems = (invRes.data ?? []) as Array<{ ingredient_id: string; quantity: number }>;
  const packs = (packRes.data ?? []) as PackRow[];
  const categories = [...new Set(all.map((i) => i.category || "عمومی"))].sort((a, b) => a.localeCompare(b, "fa"));

  const stockOf = (id: string) => invItems.filter((x) => x.ingredient_id === id).reduce((s, x) => s + Number(x.quantity), 0);
  const visible = all.filter(
    (i) =>
      (!query || i.name.includes(query)) &&
      (!catFilter || (i.category || "عمومی") === catFilter),
  );

  return (
    <div className="space-y-4">
      {status ? (
        <div className={`rounded-lg border px-3 py-2.5 text-sm ${status.ok ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>{status.text}</div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ماده اولیه جدید" description="این ماده فقط در انبار، خرید و رسپی دیده می‌شود؛ در منوی مشتری نیست." actions={<Wheat className="h-4 w-4 text-muted" />} />
          <CardBody>
            <form action={createIngredientAction} className="space-y-2.5">
              <label className="block text-xs"><span className="mb-1 block font-medium">نام ماده</span>
                <input name="name" required maxLength={80} placeholder="مثلاً شیر کم‌چرب" className={inputCls} />
              </label>
              <label className="block text-xs"><span className="mb-1 block font-medium">دسته‌بندی</span>
                <input name="category" list="ingredient-categories" maxLength={40} placeholder="مثلاً لبنیات" className={inputCls} />
              </label>
              <datalist id="ingredient-categories">
                {categories.map((c) => <option key={c} value={c} />)}
              </datalist>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs"><span className="mb-1 block font-medium">واحد پایه</span>
                  <select name="unit" className={inputCls}>
                    <option value="g">گرم</option>
                    <option value="ml">میلی‌لیتر</option>
                    <option value="unit">عدد</option>
                  </select>
                </label>
                <label className="text-xs"><span className="mb-1 block font-medium">حد هشدار</span>
                  <input name="threshold" dir="ltr" inputMode="decimal" placeholder="مثلاً 500" className={inputCls} />
                </label>
              </div>
              <button className={btnPrimary}><Plus className="h-4 w-4" /> افزودن ماده</button>
            </form>
            <p className="mt-2 text-[11px] text-muted">موجودی اولیه با ثبت خرید یا «اصلاح موجودی» اضافه می‌شود.</p>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title={`فهرست مواد اولیه (${formatNumber(visible.length)})`}
            description="جست‌وجو و فیلتر دسته‌بندی؛ مقادیر موجودی از بخش انبار محاسبه می‌شود"
            actions={<Boxes className="h-4 w-4 text-muted" />}
          />
          <CardBody className="space-y-3">
            <form method="get" className="flex flex-wrap gap-2">
              <input name="q" defaultValue={query} placeholder="جست‌وجوی نام…" className={`${inputCls} w-48 flex-1`} />
              <select name="cat" defaultValue={catFilter} className={`${inputCls} w-40`}>
                <option value="">همه دسته‌ها</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <button className={btnSecondary}>اعمال</button>
              {query || catFilter ? <Link href="/ingredients" className={btnSecondary}>پاک‌سازی</Link> : null}
            </form>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-background text-xs text-muted">
                    <th className="px-3 py-2.5 text-start font-medium">ماده</th>
                    <th className="px-3 py-2.5 text-start font-medium">دسته</th>
                    <th className="px-3 py-2.5 text-start font-medium">واحد</th>
                    <th className="px-3 py-2.5 text-start font-medium">موجودی</th>
                    <th className="px-3 py-2.5 text-start font-medium">میانگین خرید</th>
                    <th className="px-3 py-2.5 text-start font-medium">وضعیت</th>
                    <th className="px-3 py-2.5 text-start font-medium">مدیریت</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-6 text-center text-sm text-muted">ماده‌ای یافت نشد.</td></tr>
                  ) : null}
                  {visible.map((ing) => {
                    const qty = stockOf(ing.id);
                    const low = ing.is_active && ing.low_stock_threshold > 0 && qty <= ing.low_stock_threshold;
                    const myPacks = packs.filter((p) => p.ingredient_id === ing.id);
                    return (
                      <tr key={ing.id} className="border-b border-border align-top last:border-0">
                        <td className="px-3 py-3">
                          <p className="font-medium text-foreground">{ing.name}</p>
                          <p className="mt-0.5 text-[11px] text-muted">حد هشدار {formatNumber(ing.low_stock_threshold)} {UNIT_LABELS[ing.unit]}</p>
                        </td>
                        <td className="px-3 py-3 text-xs">{ing.category || "عمومی"}</td>
                        <td className="px-3 py-3 text-xs">{UNIT_LABELS[ing.unit] ?? ing.unit}</td>
                        <td className="px-3 py-3">
                          <span className={low ? "font-semibold text-danger" : "font-semibold"}>{formatNumber(qty, { fractionDigits: 3 })}</span>
                          {qty <= 0 ? <p className="text-[11px] text-danger">ناموجود</p> : low ? <p className="text-[11px] text-warning">کم‌موجودی</p> : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs">{formatToman(ing.average_cost)} / {UNIT_LABELS[ing.unit]}</td>
                        <td className="px-3 py-3">{ing.is_active ? <Badge tone="success">فعال</Badge> : <Badge tone="neutral">غیرفعال</Badge>}</td>
                        <td className="px-3 py-3">
                          <details>
                            <summary className="inline-flex cursor-pointer items-center gap-1 text-xs text-primary"><Pencil className="h-3.5 w-3.5" /> ویرایش</summary>
                            <div className="mt-2 w-72 space-y-2 rounded-lg border border-border bg-background p-3">
                              <form action={updateIngredientAction} className="space-y-2">
                                <input type="hidden" name="id" value={ing.id} />
                                <input name="name" defaultValue={ing.name} required className={inputCls} aria-label="نام" />
                                <input name="category" defaultValue={ing.category ?? ""} list="ingredient-categories" placeholder="دسته‌بندی" className={inputCls} aria-label="دسته‌بندی" />
                                <input name="threshold" defaultValue={ing.low_stock_threshold} dir="ltr" inputMode="decimal" className={inputCls} aria-label="حد هشدار" />
                                <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="isActive" defaultChecked={ing.is_active} className="accent-[var(--color-primary)]" /> فعال</label>
                                <button className={btnTiny}>ذخیره مشخصات</button>
                              </form>
                              <form action={addPackSizeAction} className="space-y-2 border-t border-border pt-2">
                                <p className="text-[11px] font-semibold text-foreground">اندازه بسته‌بندی</p>
                                <input type="hidden" name="ingredientId" value={ing.id} />
                                <div className="grid grid-cols-2 gap-2">
                                  <input name="label" placeholder="بسته ۱ کیلویی" required className={inputCls} aria-label="نام بسته" />
                                  <input name="baseQuantity" placeholder="مقدار پایه" required dir="ltr" inputMode="decimal" className={inputCls} aria-label="مقدار پایه" />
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
            <Link href="/inventory" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              <Boxes className="h-3.5 w-3.5" /> مشاهده و اصلاح موجودی در انبار
            </Link>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
