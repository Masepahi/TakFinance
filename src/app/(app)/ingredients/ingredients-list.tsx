"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { Boxes, Pencil, Plus } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DebouncedSearchInput } from "@/components/ui/debounced-search";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { SortableTable } from "@/components/ui/sortable-table";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import { addPackSizeAction, updateIngredientAction } from "./actions";

export interface IngredientsListRow {
  id: string;
  name: string;
  unit: string;
  category: string;
  averageCost: number;
  threshold: number;
  isActive: boolean;
  stock: number;
}
export interface IngredientsPack {
  id: string;
  ingredient_id: string;
  label: string;
  base_quantity: number;
}

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };

/** فرم ویرایش مشخصات یک ماده اولیه (نام، دسته، حد هشدار، فعال/غیرفعال). */
function IngredientEditForm({ row }: { row: IngredientsListRow }) {
  const [state, formAction] = useActionState(updateIngredientAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={row.id} />
      <Input name="name" defaultValue={row.name} required aria-label="نام" />
      <Input name="category" defaultValue={row.category} list="ingredient-categories" placeholder="دسته‌بندی" aria-label="دسته‌بندی" />
      <Input name="threshold" defaultValue={row.threshold} dir="ltr" inputMode="decimal" aria-label="حد هشدار" />
      <Label className="flex items-center gap-1 text-xs font-normal">
        <input type="checkbox" name="isActive" defaultChecked={row.isActive} className="accent-[var(--color-primary)]" /> فعال
      </Label>
      <FormError message={state.error} />
      <SubmitButton pendingText="در حال ذخیره…" variant="outline" size="sm">ذخیره مشخصات</SubmitButton>
    </form>
  );
}

/** فرم افزودن اندازه بسته‌بندی برای یک ماده (برای خرید با واحد «بسته»). */
function IngredientPackForm({
  ingredientId,
  unit,
  packs,
}: {
  ingredientId: string;
  unit: string;
  packs: IngredientsPack[];
}) {
  const [state, formAction] = useActionState(addPackSizeAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-2 border-t border-border pt-2">
      <p className="text-[11px] font-semibold text-foreground">اندازه بسته‌بندی</p>
      <input type="hidden" name="ingredientId" value={ingredientId} />
      <div className="grid grid-cols-2 gap-2">
        <Input name="label" placeholder="بسته ۱ کیلویی" required aria-label="نام بسته" />
        <Input name="baseQuantity" placeholder="مقدار پایه" required dir="ltr" inputMode="decimal" aria-label="مقدار پایه" />
      </div>
      <FormError message={state.error} />
      <SubmitButton pendingText="در حال افزودن…" variant="outline" size="sm"><Plus className="size-3" /> افزودن بسته</SubmitButton>
      {packs.length > 0 ? (
        <p className="text-[11px] text-muted">{packs.map((p) => `${p.label} = ${formatNumber(p.base_quantity)} ${UNIT_LABELS[unit]}`).join(" · ")}</p>
      ) : null}
    </form>
  );
}

/**
 * فهرست مواد اولیه با جست‌وجوی زنده (Debounce، بدون Enter و بدون Reload).
 * ویرایش مشخصات و اندازه بسته‌بندی همین‌جا با Server Action انجام می‌شود.
 */
export function IngredientsList({
  rows,
  packs,
}: {
  rows: IngredientsListRow[];
  packs: IngredientsPack[];
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const categories = useMemo(
    () => [...new Set(rows.map((r) => r.category))].sort((a, b) => a.localeCompare(b, "fa")),
    [rows],
  );
  const visible = useMemo(() => {
    const q = query.trim();
    return rows.filter(
      (r) => (category === "all" || r.category === category) && (!q || r.name.includes(q)),
    );
  }, [rows, query, category]);

  return (
    <Card>
      <CardHeader
        title={`فهرست مواد اولیه (${formatNumber(visible.length)} از ${formatNumber(rows.length)})`}
        description="جست‌وجو هنگام تایپ اعمال می‌شود؛ مقادیر موجودی از بخش انبار محاسبه می‌شود"
        actions={<Boxes className="h-4 w-4 text-muted" />}
      />
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-start gap-2">
          <DebouncedSearchInput
            value={text}
            committed={query}
            onChange={setText}
            onCommit={setQuery}
            label="جست‌وجوی نام ماده"
            placeholder="مثلاً دانه قهوه، شیر…"
            className="min-w-[220px] flex-1 pb-5"
          />
          <Label className="block text-xs font-normal">
            <span className="mb-1 block font-medium text-foreground">دسته‌بندی</span>
            <NativeSelect
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="w-full"
            >
              <NativeSelectOption value="all">همه دسته‌ها</NativeSelectOption>
              {categories.map((c) => (
                <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>
              ))}
            </NativeSelect>
          </Label>
          <Link href="/inventory" className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <Boxes className="h-3.5 w-3.5" /> مشاهده و اصلاح موجودی
          </Link>
        </div>

        <SortableTable
          tableClassName="w-full min-w-[720px] text-sm"
          rowClassName="border-b border-border align-top last:border-0"
          emptyMessage="هیچ ماده‌ای با این عبارت پیدا نشد."
          columns={[
            { key: "name", label: "ماده" },
            { key: "category", label: "دسته" },
            { key: "unit", label: "واحد" },
            { key: "stock", label: "موجودی" },
            { key: "avg", label: "میانگین خرید" },
            { key: "status", label: "وضعیت" },
            { key: "actions", label: "مدیریت", noSort: true },
          ]}
          rows={visible.map((ing) => {
            const low = ing.isActive && ing.threshold > 0 && ing.stock <= ing.threshold;
            const myPacks = packs.filter((p) => p.ingredient_id === ing.id);
            return {
              key: ing.id,
              sort: {
                name: ing.name,
                category: ing.category,
                unit: UNIT_LABELS[ing.unit] ?? ing.unit,
                stock: ing.stock,
                avg: ing.averageCost,
                status: ing.isActive ? (ing.stock <= 0 ? 2 : low ? 1 : 0) : 3,
              },
              cells: [
                <td key="name" className="px-3 py-3">
                  <p className="flex items-center gap-2 font-medium">{ing.name} {!ing.isActive ? <Badge tone="neutral">غیرفعال</Badge> : null}</p>
                  <p className="mt-0.5 text-[11px] text-muted">حد هشدار {formatNumber(ing.threshold)} {UNIT_LABELS[ing.unit]}</p>
                </td>,
                <td key="cat" className="px-3 py-3 text-xs">{ing.category}</td>,
                <td key="unit" className="px-3 py-3 text-xs">{UNIT_LABELS[ing.unit] ?? ing.unit}</td>,
                <td key="stock" className="px-3 py-3">
                  <span className={ing.stock <= 0 ? "font-semibold text-danger" : low ? "font-semibold text-warning" : "font-semibold"}>
                    {formatNumber(ing.stock, { fractionDigits: 3 })}
                  </span>
                  {ing.stock <= 0 ? <p className="text-[11px] text-danger">ناموجود</p> : low ? <p className="text-[11px] text-warning">کم‌موجودی</p> : null}
                </td>,
                <td key="avg" className="whitespace-nowrap px-3 py-3 text-xs">{formatToman(ing.averageCost)} / {UNIT_LABELS[ing.unit]}</td>,
                <td key="status" className="px-3 py-3">{ing.isActive ? <Badge tone="success">فعال</Badge> : <Badge tone="neutral">غیرفعال</Badge>}</td>,
                <td key="actions" className="px-3 py-3">
                  <details>
                    <summary className="inline-flex cursor-pointer items-center gap-1 text-xs text-primary"><Pencil className="h-3.5 w-3.5" /> ویرایش</summary>
                    <div className="mt-2 w-72 space-y-2 rounded-lg border border-border bg-background p-3">
                      <IngredientEditForm row={ing} />
                      <IngredientPackForm ingredientId={ing.id} unit={ing.unit} packs={myPacks} />
                    </div>
                  </details>
                </td>,
              ],
            };
          })}
        />
        {visible.length === 0 && (query || category !== "all") ? (
          <p className="text-center text-xs text-muted">
            جست‌وجو/فیلتر فعلی نتیجه‌ای ندارد.{" "}
            <button
              type="button"
              onClick={() => {
                setText("");
                setQuery("");
                setCategory("all");
              }}
              className="text-primary underline hover:text-primary-hover"
            >
              پاک کردن جست‌وجو
            </button>
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}
