import { Suspense } from "react";
import { Loader2, Plus, Wheat } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireAdminPage } from "@/lib/auth/guards";
import { getAdminClient } from "@/lib/supabase/admin";
import { createIngredientAction } from "./actions";
import { IngredientsList, type IngredientsListRow, type IngredientsPack } from "./ingredients-list";

export const metadata = { title: "مواد اولیه" };

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnPrimary = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover";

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

  const rows: IngredientsListRow[] = all.map((i) => ({
    id: i.id,
    name: i.name,
    unit: i.unit,
    category: i.category || "عمومی",
    averageCost: Number(i.average_cost),
    threshold: Number(i.low_stock_threshold),
    isActive: i.is_active,
    stock: stockOf(i.id),
  }));
  const packRows: IngredientsPack[] = packs.map((p) => ({
    id: p.id,
    ingredient_id: p.ingredient_id,
    label: p.label,
    base_quantity: Number(p.base_quantity),
  }));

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
              <SubmitButton pendingText="در حال افزودن…" className={btnPrimary}><Plus className="h-4 w-4" /> افزودن ماده</SubmitButton>
            </form>
            <p className="mt-2 text-[11px] text-muted">موجودی اولیه با ثبت خرید یا «اصلاح موجودی» اضافه می‌شود.</p>
          </CardBody>
        </Card>

        <div className="lg:col-span-2">
          <IngredientsList rows={rows} packs={packRows} />
        </div>
      </div>

      <p className="text-[11px] text-muted">
        برای مشاهدهٔ ارزش موجودی و اصلاح موجودی به صفحه «انبار» بروید.
      </p>
    </div>
  );
}
