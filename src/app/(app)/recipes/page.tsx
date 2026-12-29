import Link from "next/link";
import { Suspense } from "react";
import { BookOpen } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { RecipeAddItemForm } from "./recipe-add-item-form";
import { RecipeProductList } from "./product-list";
import { RecipeRemoveItemForm } from "./recipe-remove-item-form";
import { RecipeSaveForm } from "./recipe-save-form";

export const metadata = { title: "دستور پخت و بهای تمام‌شده" };

interface ProductRow { id: string; name: string; price: number; cost_cache: number | null; margin_cache: number | null; }
interface IngredientRow { id: string; name: string; unit: string; average_cost: number; }
interface RecipeRow { id: string; product_id: string; yield_quantity: number; notes: string | null; }
interface RecipeItemRow { id: string; recipe_id: string; ingredient_id: string; quantity: number; }

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };

export default function RecipesPage({ searchParams }: PageProps<"/recipes">) {
  return (
    <>
      <PageHeader title="دستور پخت و بهای تمام‌شده" description="ترکیب مواد اولیه هر محصول و محاسبه خودکار بهای تمام‌شده و حاشیه سود" />
      <Suspense fallback={<SuspenseLoader />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const selectedId = typeof params.product === "string" ? params.product : "";
  const db = getAdminClient();
  const [productsRes, ingredientsRes, recipesRes, itemsRes] = await Promise.all([
    db.from("products").select("id, name, price, cost_cache, margin_cache").is("deleted_at", null).order("name"),
    db.from("ingredients").select("id, name, unit, average_cost").eq("is_active", true).order("name"),
    db.from("recipes").select("id, product_id, yield_quantity, notes"),
    db.from("recipe_items").select("id, recipe_id, ingredient_id, quantity"),
  ]);
  const products = (productsRes.data ?? []) as ProductRow[];
  const ingredients = (ingredientsRes.data ?? []) as IngredientRow[];
  const recipes = (recipesRes.data ?? []) as RecipeRow[];
  const items = (itemsRes.data ?? []) as RecipeItemRow[];
  const selected = products.find((p) => p.id === selectedId) ?? products[0];
  const recipe = selected ? recipes.find((r) => r.product_id === selected.id) : undefined;
  const recipeItems = recipe ? items.filter((i) => i.recipe_id === recipe.id) : [];
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const combinedCost = recipeItems.reduce((s, it) => s + it.quantity * (ingMap.get(it.ingredient_id)?.average_cost ?? 0), 0);
  const yieldQty = recipe?.yield_quantity ?? 1;
  const computedCost = combinedCost / yieldQty;
  const hasUnpricedIngredient = recipeItems.some((it) => (ingMap.get(it.ingredient_id)?.average_cost ?? 0) <= 0);

  return (
    <div className="space-y-4">
      {products.length === 0 ? (
        <EmptyState icon={<BookOpen />}>
          ابتدا از صفحه <Link href="/products" className="text-primary underline">محصولات</Link> یک محصول بسازید؛ سپس دستور پخت آن را اینجا تعریف کنید.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card>
            <CardHeader title="محصولات" actions={<BookOpen className="h-4 w-4 text-muted" />} />
            <CardBody>
              <RecipeProductList
                selectedId={selected?.id ?? ""}
                products={products.map((p) => ({
                  id: p.id,
                  name: p.name,
                  hasRecipe: recipes.some((r) => r.product_id === p.id),
                }))}
              />
            </CardBody>
          </Card>

          {selected ? (
            <div className="space-y-4">
              <Card>
                <CardHeader title={`دستور پخت: ${selected.name}`} description="بهای تمام‌شده از میانگین بهای خرید مواد محاسبه می‌شود." />
                <CardBody className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Metric label="قیمت فروش" value={formatToman(selected.price)} />
                    <Metric label="بهای تمام‌شده" value={selected.cost_cache === null ? "نامشخص" : formatToman(selected.cost_cache)} />
                    <Metric label="حاشیه سود" value={selected.margin_cache === null ? "—" : `${formatNumber(selected.margin_cache, { fractionDigits: 1 })}٪`} />
                    <Metric label="سود هر واحد" value={selected.cost_cache === null ? "—" : formatToman(selected.price - selected.cost_cache)} />
                  </div>

                  <RecipeSaveForm productId={selected.id} yieldQuantity={yieldQty} notes={recipe?.notes ?? null} />

                  <div>
                    <h3 className="mb-2 text-xs font-semibold text-muted">مواد اولیه ({formatNumber(recipeItems.length)})</h3>
                    {recipeItems.length === 0 ? <EmptyState>هنوز ماده‌ای به دستور پخت اضافه نشده است.</EmptyState> : (
                      <SortableTable
                        tableClassName="w-full min-w-[520px] text-sm"
                        headerCellClass="px-2 py-2 text-start font-medium"
                        emptyMessage="ماده‌ای ثبت نشده است."
                        columns={[
                          { key: "name", label: "ماده" },
                          { key: "qty", label: "مقدار" },
                          { key: "cost", label: "بهای سهم" },
                          { key: "actions", label: "", noSort: true },
                        ]}
                        rows={recipeItems.map((it) => {
                          const ing = ingMap.get(it.ingredient_id);
                          return {
                            key: it.id,
                            sort: {
                              name: ing?.name ?? "",
                              qty: Number(it.quantity),
                              cost: Number(it.quantity) * Number(ing?.average_cost ?? 0),
                            },
                            cells: [
                              <td key="name" className="px-2 py-2">{ing?.name ?? "—"} <span className="text-xs text-muted">(میانگین {formatNumber(ing?.average_cost ?? 0)} تومان)</span></td>,
                              <td key="qty" className="px-2 py-2">{formatNumber(it.quantity)} {UNIT_LABELS[ing?.unit ?? "unit"]}</td>,
                              <td key="cost" className="px-2 py-2">{formatToman(it.quantity * (ing?.average_cost ?? 0))}</td>,
                              <td key="actions" className="px-2 py-2">
                                <RecipeRemoveItemForm id={it.id} productId={selected.id} />
                              </td>,
                            ],
                          };
                        })}
                      />
                    )}
                  </div>

                  {ingredients.length === 0 ? (
                    <p className="text-xs text-warning">
                      هنوز ماده اولیه‌ای ثبت نشده است. از صفحه{" "}
                      <Link href="/ingredients" className="underline">مواد اولیه</Link> ماده اضافه کنید.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-muted">افزودن ماده اولیه</h3>
                      <RecipeAddItemForm
                        productId={selected.id}
                        ingredients={ingredients.map((i) => ({ id: i.id, name: i.name, unit: i.unit }))}
                      />
                    </div>
                  )}
                  <p className="text-xs text-muted">جمع مواد برای کل دستور: {formatToman(combinedCost)} · مقدار خروجی: {formatNumber(yieldQty)} · بهای محاسبه‌شده هر واحد: {hasUnpricedIngredient ? "نامشخص (برای برخی مواد قیمت خرید ثبت نشده است)" : formatToman(computedCost)}</p>
                </CardBody>
              </Card>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}
