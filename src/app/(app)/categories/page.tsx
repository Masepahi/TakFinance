import { Suspense } from "react";
import Link from "next/link";
import { Loader2, Plus, Tag, Tags } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatNumber } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { createCategoryAction, toggleCategoryAction, updateCategoryAction } from "./actions";

export const metadata = { title: "دسته‌بندی‌ها" };

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnPrimary = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover";
const btnTiny = "rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  created: { ok: true, text: "دسته‌بندی جدید ساخته شد." },
  updated: { ok: true, text: "دسته‌بندی به‌روزرسانی شد." },
  "error-name": { ok: false, text: "نام دسته کوتاه یا نامعتبر است." },
  "error-invalid": { ok: false, text: "ورودی نامعتبر است." },
  "error-duplicate": { ok: false, text: "دسته‌بندی با همین نام قبلاً ثبت شده است." },
  "error-not-found": { ok: false, text: "دسته‌بندی انتخابی پیدا نشد." },
  "error-save": { ok: false, text: "ذخیره تغییرات ناموفق بود." },
};

interface CategoryRow { id: string; name: string; description: string | null; is_active: boolean; sort_order: number; }

export default function CategoriesPage({ searchParams }: PageProps<"/categories">) {
  return (
    <>
      <PageHeader title="دسته‌بندی‌ها" description="دسته‌بندی محصولات منو: افزودن، ویرایش، ترتیب نمایش و فعال/غیرفعال" />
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
  const status = statusKey
    ? MESSAGES[statusKey] ?? (statusKey.startsWith("error-") ? { ok: false, text: "عملیات ناموفق بود؛ ورودی را بررسی کنید." } : null)
    : null;

  const db = getAdminClient();
  const [catsRes, prodsRes] = await Promise.all([
    db.from("categories").select("id, name, description, is_active, sort_order").order("sort_order").order("name"),
    db.from("products").select("id, category_id").is("deleted_at", null),
  ]);
  if (catsRes.error) {
    return <Card><CardBody className="text-sm text-danger">خواندن دسته‌بندی‌ها ناموفق بود.</CardBody></Card>;
  }
  const categories = (catsRes.data ?? []) as CategoryRow[];
  const products = (prodsRes.data ?? []) as Array<{ id: string; category_id: string | null }>;
  const countOf = (id: string) => products.filter((p) => p.category_id === id).length;

  return (
    <div className="space-y-4">
      {status ? (
        <div className={`rounded-lg border px-3 py-2.5 text-sm ${status.ok ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>{status.text}</div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="دسته‌بندی جدید" actions={<Tag className="h-4 w-4 text-muted" />} />
          <CardBody>
            <form action={createCategoryAction} className="space-y-2.5">
              <label className="block text-xs"><span className="mb-1 block font-medium">نام دسته</span>
                <input name="name" required maxLength={60} placeholder="مثلاً قهوه‌های گرم" className={inputCls} />
              </label>
              <label className="block text-xs"><span className="mb-1 block font-medium">توضیح (اختیاری)</span>
                <input name="description" maxLength={200} className={inputCls} />
              </label>
              <label className="block text-xs"><span className="mb-1 block font-medium">ترتیب نمایش</span>
                <input name="sortOrder" dir="ltr" inputMode="numeric" placeholder="مثلاً 10" className={inputCls} />
              </label>
              <SubmitButton pendingText="در حال افزودن…" className={btnPrimary}><Plus className="h-4 w-4" /> افزودن دسته</SubmitButton>
            </form>
            <p className="mt-2 text-[11px] text-muted">حذفی وجود ندارد تا داده تاریخی محصولات حفظ شود؛ دسته را می‌توانید غیرفعال کنید.</p>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={`دسته‌بندی‌های منو (${formatNumber(categories.length)})`} description="روی هر دسته برای ویرایش نام و توضیحات کلیک کنید" actions={<Tags className="h-4 w-4 text-muted" />} />
          <CardBody>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {categories.length === 0 ? <li className="px-3 py-3 text-xs text-muted">دسته‌بندی ثبت نشده است.</li> : null}
              {categories.map((c) => (
                <li key={c.id} className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm">
                      <span className="font-medium">{c.name}</span>
                      <span className="text-[11px] text-muted">{formatNumber(countOf(c.id))} محصول</span>
                      {c.is_active ? <Badge tone="success">فعال</Badge> : <Badge tone="neutral">غیرفعال</Badge>}
                    </span>
                    <div className="flex items-center gap-2">
                      <form action={toggleCategoryAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <SubmitButton pendingText="در حال تغییر…" className={btnTiny}>{c.is_active ? "غیرفعال‌سازی" : "فعال‌سازی"}</SubmitButton>
                      </form>
                      <Link href={`/products?category=${c.id}`} className={btnTiny}>محصولات این دسته</Link>
                    </div>
                  </div>
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[11px] text-primary">ویرایش</summary>
                    <form action={updateCategoryAction} className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-border bg-background p-2.5">
                      <input type="hidden" name="id" value={c.id} />
                      <label className="text-[11px]"><span className="mb-1 block">نام</span><input name="name" defaultValue={c.name} required className={`${inputCls} w-44`} /></label>
                      <label className="text-[11px]"><span className="mb-1 block">توضیح</span><input name="description" defaultValue={c.description ?? ""} className={`${inputCls} w-56`} /></label>
                      <label className="text-[11px]"><span className="mb-1 block">ترتیب</span><input name="sortOrder" defaultValue={c.sort_order} dir="ltr" inputMode="numeric" className={`${inputCls} w-20`} /></label>
                      <SubmitButton pendingText="در حال ذخیره…" className={btnTiny}>ذخیره</SubmitButton>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
            <Link href="/products" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">بازگشت به محصولات منو</Link>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
