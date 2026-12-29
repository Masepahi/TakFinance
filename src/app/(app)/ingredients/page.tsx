import { Suspense } from "react";
import { Wheat } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireAdminPage } from "@/lib/auth/guards";
import { getAdminClient } from "@/lib/supabase/admin";
import { IngredientCreateForm } from "./ingredient-create-form";
import { IngredientsList, type IngredientsListRow, type IngredientsPack } from "./ingredients-list";

export const metadata = { title: "مواد اولیه" };

interface IngredientRow {
  id: string; name: string; unit: string; category: string | null;
  average_cost: number; low_stock_threshold: number; is_active: boolean;
}
interface PackRow { id: string; ingredient_id: string; label: string; base_quantity: number; }

export default function IngredientsPage() {
  return (
    <>
      <PageHeader
        title="مواد اولیه"
        description="مدیریت مستقل مواد اولیه: نام، دسته‌بندی، واحد پایه، موجودی، میانگین قیمت خرید و حد هشدار"
      />
      <Suspense fallback={<SuspenseLoader />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireAdminPage();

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
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ماده اولیه جدید" description="این ماده فقط در انبار، خرید و رسپی دیده می‌شود؛ در منوی مشتری نیست." actions={<Wheat className="h-4 w-4 text-muted" />} />
          <CardBody>
            <IngredientCreateForm categories={categories} />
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
