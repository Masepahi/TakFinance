import { Suspense } from "react";
import Link from "next/link";
import { Tag, Tags } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatNumber } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { CategoryCreateForm } from "./category-create-form";
import { CategoryEditRow } from "./category-edit-row";
import { CategoryToggleForm } from "./category-toggle-form";

export const metadata = { title: "دسته‌بندی‌ها" };

interface CategoryRow { id: string; name: string; description: string | null; is_active: boolean; sort_order: number; }

export default function CategoriesPage() {
  return (
    <>
      <PageHeader title="دسته‌بندی‌ها" description="دسته‌بندی محصولات منو: افزودن، ویرایش، ترتیب نمایش و فعال/غیرفعال" />
      <Suspense fallback={<SuspenseLoader />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireAdminPage();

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
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="دسته‌بندی جدید" actions={<Tag className="h-4 w-4 text-muted" />} />
          <CardBody>
            <CategoryCreateForm />
            <p className="mt-2 text-[11px] text-muted">حذفی وجود ندارد تا داده تاریخی محصولات حفظ شود؛ دسته را می‌توانید غیرفعال کنید.</p>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={`دسته‌بندی‌های منو (${formatNumber(categories.length)})`} description="روی هر دسته برای ویرایش نام و توضیحات کلیک کنید" actions={<Tags className="h-4 w-4 text-muted" />} />
          <CardBody>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {categories.length === 0 ? (
                <li className="list-none"><EmptyState icon={<Tags />}>دسته‌بندی ثبت نشده است.</EmptyState></li>
              ) : null}
              {categories.map((c) => (
                <li key={c.id} className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm">
                      <span className="font-medium">{c.name}</span>
                      <span className="text-[11px] text-muted">{formatNumber(countOf(c.id))} محصول</span>
                      {c.is_active ? <Badge tone="success">فعال</Badge> : <Badge tone="neutral">غیرفعال</Badge>}
                    </span>
                    <div className="flex items-center gap-2">
                      <CategoryToggleForm id={c.id} isActive={c.is_active} />
                      <Link href={`/products?category=${c.id}`} className="inline-flex items-center rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground">محصولات این دسته</Link>
                    </div>
                  </div>
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[11px] text-primary">ویرایش</summary>
                    <CategoryEditRow category={c} />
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
