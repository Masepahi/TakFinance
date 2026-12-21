import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, Loader2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { getAdminClient } from "@/lib/supabase/admin";
import { addRecipeItemAction, removeRecipeItemAction, saveRecipeAction } from "./actions";

export const metadata = { title: "دستور پخت و بهای تمام‌شده" };

interface ProductRow { id: string; name: string; price: number; cost_cache: number | null; margin_cache: number | null; }
interface IngredientRow { id: string; name: string; unit: string; average_cost: number; }
interface RecipeRow { id: string; product_id: string; yield_quantity: number; notes: string | null; }
interface RecipeItemRow { id: string; recipe_id: string; ingredient_id: string; quantity: number; }

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnPrimary = "inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover";
const btnTiny = "inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

export default function RecipesPage({ searchParams }: PageProps<"/recipes">) {
  return (
    <>
      <PageHeader title="دستور پخت و بهای تمام‌شده" description="ترکیب مواد اولیه هر محصول و محاسبه خودکار بهای تمام‌شده و حاشیه سود" />
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری…</div>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const selectedId = typeof params.product === "string" ? params.product : "";
  const statusKey = typeof params.status === "string" ? params.status : "";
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

  const messages: Record<string, string> = {
    saved: "دستور پخت ذخیره شد.",
    "item-added": "ماده اولیه به دستور پخت اضافه شد.",
    "item-removed": "ماده اولیه حذف شد.",
    "error-invalid": "ورودی نامعتبر است.",
    "error-yield": "مقدار خروجی دستور پخت باید بیشتر از صفر باشد.",
    "error-save": "ذخیره تغییرات ناموفق بود.",
  };
  const statusMsg = messages[statusKey];

  return (
    <div className="space-y-4">
      {statusMsg ? (
        <div className={`rounded-lg border px-3 py-2.5 text-sm ${statusKey.startsWith("error") ? "border-danger/20 bg-danger-soft text-danger" : "border-success/20 bg-success-soft text-success"}`}>{statusMsg}</div>
      ) : null}

      {products.length === 0 ? (
        <Card><CardBody className="text-sm text-muted">ابتدا از صفحه <Link href="/products" className="text-primary underline">محصولات</Link> یک محصول بسازید؛ سپس دستور پخت آن را اینجا تعریف کنید.</CardBody></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card>
            <CardHeader title="محصولات" actions={<BookOpen className="h-4 w-4 text-muted" />} />
            <CardBody>
              <ul className="max-h-[520px] space-y-1 overflow-y-auto">
                {products.map((p) => {
                  const active = selected?.id === p.id;
                  return (
                    <li key={p.id}>
                      <Link href={`/recipes?product=${p.id}`} className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm ${active ? "bg-primary-soft font-semibold text-primary" : "text-muted hover:bg-neutral-100 hover:text-foreground"}`}>
                        <span className="truncate">{p.name}</span>
                        {recipes.some((r) => r.product_id === p.id) ? <Badge tone="success">دارد</Badge> : <Badge tone="neutral">بدون دستور</Badge>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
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

                  <form action={saveRecipeAction} className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-background p-3">
                    <input type="hidden" name="productId" value={selected.id} />
                    <label className="text-xs">
                      <span className="mb-1 block font-medium text-foreground">مقدار خروجی دستور (مثلاً ۱ لیتر)</span>
                      <input name="yieldQuantity" defaultValue={recipe?.yield_quantity ?? 1} dir="ltr" inputMode="decimal" className={`${inputCls} w-32`} />
                    </label>
                    <label className="min-w-[200px] flex-1 text-xs">
                      <span className="mb-1 block font-medium text-foreground">یادداشت</span>
                      <input name="notes" defaultValue={recipe?.notes ?? ""} className={inputCls} />
                    </label>
                    <SubmitButton pendingText="در حال ذخیره…" className={btnPrimary}>ذخیره دستور</SubmitButton>
                  </form>

                  <div>
                    <h3 className="mb-2 text-xs font-semibold text-muted">مواد اولیه ({formatNumber(recipeItems.length)})</h3>
                    {recipeItems.length === 0 ? <p className="text-sm text-muted">هنوز ماده‌ای به دستور پخت اضافه نشده است.</p> : (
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
                                <form action={removeRecipeItemAction}>
                                  <input type="hidden" name="id" value={it.id} />
                                  <input type="hidden" name="productId" value={selected.id} />
                                  <SubmitButton pendingText="در حال حذف…" className={btnTiny}><Trash2 className="h-3.5 w-3.5" /> حذف</SubmitButton>
                                </form>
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
                    <form action={addRecipeItemAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-background p-3">
                      <input type="hidden" name="productId" value={selected.id} />
                      <label className="min-w-[180px] flex-1 text-xs">
                        <span className="mb-1 block font-medium text-foreground">افزودن ماده اولیه</span>
                        <select name="ingredientId" required className={inputCls}>
                          {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({UNIT_LABELS[i.unit] ?? i.unit})</option>)}
                        </select>
                      </label>
                      <label className="text-xs">
                        <span className="mb-1 block font-medium text-foreground">مقدار (به واحد پایه)</span>
                        <input name="quantity" required dir="ltr" inputMode="decimal" className={`${inputCls} w-32`} />
                      </label>
                      <SubmitButton pendingText="در حال افزودن…" className={btnPrimary}><Plus className="h-4 w-4" /> افزودن</SubmitButton>
                    </form>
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
