import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Layers, Loader2, Pencil, Plus, RefreshCcw, Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  createProductAction,
  recalcCostsAction,
  updateProductAction,
} from "./actions";

export const metadata = { title: "محصولات و منو" };

const STATUS: Record<string, { tone: "success" | "danger"; text: string }> = {
  "product-created": { tone: "success", text: "محصول جدید ساخته شد." },
  "product-updated": { tone: "success", text: "محصول به‌روزرسانی شد." },
  "costs-recalculated": { tone: "success", text: "بهای تمام‌شده همه محصولات بازمحاسبه شد." },
  "error-name": { tone: "danger", text: "نام واردشده کوتاه یا نامعتبر است." },
  "error-price": { tone: "danger", text: "قیمت باید عددی و نامنفی باشد." },
  "error-duplicate": { tone: "danger", text: "نام تکراری است." },
  "error-not-found": { tone: "danger", text: "مورد انتخابی پیدا نشد." },
  "error-invalid": { tone: "danger", text: "ورودی نامعتبر است." },
  "error-save": { tone: "danger", text: "ذخیره تغییرات ناموفق بود." },
};

interface CategoryRow { id: string; name: string; description: string | null; is_active: boolean; sort_order: number; }
interface ProductRow {
  id: string; category_id: string | null; name: string; description: string | null; price: number;
  cost_cache: number | null; margin_cache: number | null; is_active: boolean; size_label: string | null;
  is_seasonal: boolean; season_note: string | null;
}
interface PriceHistRow { id: string; product_id: string; old_price: number | null; new_price: number; changed_at: string; }

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <>
      <PageHeader title="محصولات و منو" description="مدیریت محصولات، دسته‌بندی، قیمت و حاشیه سود" />
      <Suspense fallback={<Fallback />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function Fallback() {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted">
      <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> در حال بارگذاری…
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const statusKey = typeof params.status === "string" ? params.status : "";
  const categoryFilter = typeof params.category === "string" ? params.category : "";
  const msg = STATUS[statusKey];
  const db = getAdminClient();

  const [catsRes, prodsRes, histRes, costHistRes] = await Promise.all([
    db.from("categories").select("id, name, description, is_active, sort_order").order("sort_order").order("name"),
    db.from("products").select("id, category_id, name, description, price, cost_cache, margin_cache, is_active, size_label, is_seasonal, season_note").is("deleted_at", null).order("name"),
    db.from("product_price_history").select("id, product_id, old_price, new_price, changed_at").order("changed_at", { ascending: false }).limit(15),
    db.from("audit_logs").select("id, entity_id, before, after, created_at").eq("action", "cost_update").eq("entity_type", "product").order("created_at", { ascending: false }).limit(12),
  ]);

  if (catsRes.error || prodsRes.error) {
    return <ErrorCard />;
  }
  const categories = (catsRes.data ?? []) as CategoryRow[];
  const allProducts = (prodsRes.data ?? []) as ProductRow[];
  const products = categoryFilter ? allProducts.filter((p) => p.category_id === categoryFilter) : allProducts;
  const filteredCategory = categoryFilter ? categories.find((c) => c.id === categoryFilter) : undefined;
  const history = (histRes.data ?? []) as PriceHistRow[];
  const costHistory = (costHistRes.data ?? []) as Array<{ id: string; entity_id: string | null; before: { cost?: number | null } | null; after: { cost?: number | null; reason?: string } | null; created_at: string }>;
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const prodName = new Map(products.map((p) => [p.id, p.name]));
  const lowMarginCount = products.filter((p) => p.is_active && p.margin_cache !== null && p.margin_cache < 30).length;

  return (
    <div className="space-y-4">
      {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
      {filteredCategory ? (
        <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-sm">
          <span>نمایش محصولات دسته «{filteredCategory.name}» ({formatNumber(products.length)} محصول)</span>
          <Link href="/products" className="text-xs font-medium text-primary hover:underline">نمایش همه</Link>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ساخت محصول جدید" description="قیمت فروش؛ بهای تمام‌شده پس از ساخت دستور پخت محاسبه می‌شود." />
          <CardBody>
            <form action={createProductAction} className="space-y-3">
              <Field label="نام محصول"><input name="name" required maxLength={100} className={inputCls} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="دسته‌بندی">
                  <select name="categoryId" className={inputCls}>
                    <option value="">بدون دسته</option>
                    {categories.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
                <Field label="قیمت فروش (تومان)"><input name="price" inputMode="decimal" required dir="ltr" className={inputCls} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="اندازه (اختیاری)"><input name="sizeLabel" maxLength={40} placeholder="مثلاً بزرگ" className={inputCls} /></Field>
                <div className="flex items-end gap-3 pb-2 text-xs">
                  <label className="flex items-center gap-1.5"><input type="checkbox" name="isActive" defaultChecked className="accent-[var(--color-primary)]" /> فعال</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" name="isSeasonal" className="accent-[var(--color-primary)]" /> فصلی</label>
                </div>
              </div>
              <Field label="توضیحات (اختیاری)"><input name="description" maxLength={300} className={inputCls} /></Field>
              <SubmitButton pendingText="در حال افزودن…" type="submit" className={btnPrimary}><Plus className="h-4 w-4" /> افزودن محصول</SubmitButton>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="دسته‌بندی‌ها" description={`${categories.length} دسته`} actions={<Tag className="h-4 w-4 text-muted" />} />
          <CardBody className="space-y-3">
            <p className="text-xs text-muted">دسته‌بندی محصولات منو در صفحه اختصاصی «دسته‌بندی‌ها» مدیریت می‌شود: افزودن، ویرایش نام، ترتیب نمایش و فعال/غیرفعال.</p>
            <ul className="flex flex-wrap gap-1.5">
              {categories.slice(0, 12).map((c) => (
                <li key={c.id}>
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${c.is_active ? "border-border bg-surface text-muted" : "border-border bg-background text-muted line-through"}`}>
                    {c.name}
                  </span>
                </li>
              ))}
              {categories.length === 0 ? <li className="text-xs text-muted">دسته‌بندی ثبت نشده است.</li> : null}
            </ul>
            <Link href="/categories" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              مدیریت دسته‌بندی‌ها <ArrowLeft className="h-3 w-3" />
            </Link>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="خلاصه و ابزارها" description="وضعیت منو در یک نگاه" />
          <CardBody className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-muted">محصولات فعال</span><span className="font-semibold">{formatNumber(products.filter((p) => p.is_active).length)} از {formatNumber(products.length)}</span></div>
            <div className="flex justify-between"><span className="text-muted">محصولات کم‌حاشیه (زیر ۳۰٪)</span><span className={lowMarginCount > 0 ? "font-semibold text-danger" : "font-semibold"}>{formatNumber(lowMarginCount)}</span></div>
            <form action={recalcCostsAction}>
              <SubmitButton pendingText="در حال بازمحاسبه…" className={btnSecondary}><RefreshCcw className="h-4 w-4" /> بازمحاسبه بهای تمام‌شده</SubmitButton>
            </form>
            <div>
              <h3 className="mb-1.5 text-xs font-semibold text-muted">آخرین تغییرات قیمت فروش</h3>
              <ul className="space-y-1 text-xs text-muted">
                {history.length === 0 ? <li>تغییری ثبت نشده است.</li> : null}
                {history.map((h) => (
                  <li key={h.id} className="flex flex-wrap justify-between gap-2 rounded border border-border bg-background px-2 py-1.5">
                    <span className="text-foreground">{prodName.get(h.product_id) ?? "محصول"}</span>
                    <span dir="rtl">{h.old_price !== null ? formatNumber(h.old_price) : "—"} ← {formatNumber(h.new_price)} تومان</span>
                    <span>{formatJalali(h.changed_at, { style: "short" })}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-1.5 text-xs font-semibold text-muted">آخرین تغییرات بهای تمام‌شده</h3>
              <ul className="space-y-1 text-xs text-muted">
                {costHistory.length === 0 ? <li>تغییری ثبت نشده است.</li> : null}
                {costHistory.map((h) => (
                  <li key={h.id} className="rounded border border-border bg-background px-2 py-1.5">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-foreground">{prodName.get(h.entity_id ?? "") ?? "محصول"}</span>
                      <span dir="rtl">{h.before?.cost != null ? formatNumber(h.before.cost) : "—"} ← {h.after?.cost != null ? formatNumber(h.after.cost) : "نامشخص"} تومان</span>
                    </div>
                    <div className="mt-0.5 flex justify-between gap-2 text-[11px]">
                      <span>{h.after?.reason ?? "به‌روزرسانی بهای تمام‌شده"}</span>
                      <span>{formatJalali(h.created_at, { style: "short" })}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={`فهرست محصولات (${formatNumber(products.length)})`} description="قیمت، بهای تمام‌شده، حاشیه سود و ویرایش محصول" actions={<Layers className="h-4 w-4 text-muted" />} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-background text-xs text-muted">
                <th className="px-3 py-2.5 text-start font-medium">محصول</th>
                <th className="px-3 py-2.5 text-start font-medium">قیمت فروش</th>
                <th className="px-3 py-2.5 text-start font-medium">بهای تمام‌شده</th>
                <th className="px-3 py-2.5 text-start font-medium">حاشیه سود</th>
                <th className="px-3 py-2.5 text-start font-medium">وضعیت</th>
                <th className="px-3 py-2.5 text-start font-medium">ویرایش</th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-sm text-muted">هنوز محصولی ثبت نشده است.</td></tr>
              ) : null}
              {products.map((p) => {
                const margin = p.margin_cache;
                const low = margin !== null && margin < 30;
                return (
                  <tr key={p.id} className="border-b border-border align-top last:border-0">
                    <td className="px-3 py-3">
                      <p className="font-medium text-foreground">{p.name}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {catName.get(p.category_id ?? "") ?? "بدون دسته"}
                        {p.size_label ? ` · ${p.size_label}` : ""}
                        {p.is_seasonal ? " · فصلی" : ""}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">{formatToman(p.price)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">
                      {p.cost_cache === null ? (
                        <span className="text-warning" title="رسپی معتبر یا قیمت خرید مواد کامل نیست">نامشخص</span>
                      ) : (
                        `${formatNumber(p.cost_cache)} تومان`
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {margin === null ? <span className="text-muted">—</span> : (
                        <Badge tone={low ? "warning" : "success"}>{formatNumber(margin, { fractionDigits: 1 })}٪</Badge>
                      )}
                      {low ? <p className="mt-1 text-[11px] text-warning">کم‌حاشیه</p> : null}
                    </td>
                    <td className="px-3 py-3">{p.is_active ? <Badge tone="success">فعال</Badge> : <Badge tone="neutral">غیرفعال</Badge>}</td>
                    <td className="px-3 py-3">
                      <details>
                        <summary className="inline-flex cursor-pointer items-center gap-1 text-xs text-primary"><Pencil className="h-3.5 w-3.5" /> ویرایش</summary>
                        <form action={updateProductAction} className="mt-2 w-64 space-y-2 rounded-lg border border-border bg-background p-3">
                          <input type="hidden" name="id" value={p.id} />
                          <input name="name" defaultValue={p.name} required className={inputCls} aria-label="نام" />
                          <select name="categoryId" defaultValue={p.category_id ?? ""} className={inputCls} aria-label="دسته">
                            <option value="">بدون دسته</option>
                            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                          <input name="price" defaultValue={p.price} dir="ltr" className={inputCls} aria-label="قیمت" />
                          <input name="sizeLabel" defaultValue={p.size_label ?? ""} placeholder="اندازه" className={inputCls} aria-label="اندازه" />
                          <input name="description" defaultValue={p.description ?? ""} placeholder="توضیحات" className={inputCls} aria-label="توضیحات" />
                          <div className="flex gap-3 text-xs">
                            <label className="flex items-center gap-1"><input type="checkbox" name="isActive" defaultChecked={p.is_active} className="accent-[var(--color-primary)]" /> فعال</label>
                            <label className="flex items-center gap-1"><input type="checkbox" name="isSeasonal" defaultChecked={p.is_seasonal} className="accent-[var(--color-primary)]" /> فصلی</label>
                          </div>
                          <SubmitButton pendingText="در حال ذخیره…" className={btnPrimary}>ذخیره</SubmitButton>
                        </form>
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
  );
}

function ErrorCard() {
  return (
    <Card className="mx-auto max-w-lg"><CardBody className="text-sm text-danger">خواندن محصولات ناموفق بود. تنظیمات اتصال Supabase را بررسی کنید.</CardBody></Card>
  );
}

function Notice({ tone, text }: { tone: "success" | "danger"; text: string }) {
  return (
    <div role="status" className={`rounded-lg border px-3 py-2.5 text-sm ${tone === "success" ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>
      {text}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-foreground">{label}</span>
      {children}
    </label>
  );
}

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnPrimary = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover";
const btnSecondary = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-border-strong";
