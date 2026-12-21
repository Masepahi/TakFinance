"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Boxes, Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DebouncedSearchInput } from "@/components/ui/debounced-search";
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
const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnTiny = "rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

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
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-foreground">دسته‌بندی</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <Link href="/inventory" className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <Boxes className="h-3.5 w-3.5" /> مشاهده و اصلاح موجودی
          </Link>
        </div>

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
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted">
                    هیچ ماده‌ای با عبارت «{query}» پیدا نشد.
                    <button
                      type="button"
                      onClick={() => {
                        setText("");
                        setQuery("");
                        setCategory("all");
                      }}
                      className="ms-2 text-primary underline hover:text-primary-hover"
                    >
                      پاک کردن جست‌وجو
                    </button>
                  </td>
                </tr>
              ) : null}
              {visible.map((ing) => {
                const low = ing.isActive && ing.threshold > 0 && ing.stock <= ing.threshold;
                const myPacks = packs.filter((p) => p.ingredient_id === ing.id);
                return (
                  <tr key={ing.id} className="border-b border-border align-top last:border-0">
                    <td className="px-3 py-3">
                      <p className="flex items-center gap-2 font-medium">{ing.name} {!ing.isActive ? <Badge tone="neutral">غیرفعال</Badge> : null}</p>
                      <p className="mt-0.5 text-[11px] text-muted">حد هشدار {formatNumber(ing.threshold)} {UNIT_LABELS[ing.unit]}</p>
                    </td>
                    <td className="px-3 py-3 text-xs">{ing.category}</td>
                    <td className="px-3 py-3 text-xs">{UNIT_LABELS[ing.unit] ?? ing.unit}</td>
                    <td className="px-3 py-3">
                      <span className={ing.stock <= 0 ? "font-semibold text-danger" : low ? "font-semibold text-warning" : "font-semibold"}>
                        {formatNumber(ing.stock, { fractionDigits: 3 })}
                      </span>
                      {ing.stock <= 0 ? <p className="text-[11px] text-danger">ناموجود</p> : low ? <p className="text-[11px] text-warning">کم‌موجودی</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs">{formatToman(ing.averageCost)} / {UNIT_LABELS[ing.unit]}</td>
                    <td className="px-3 py-3">{ing.isActive ? <Badge tone="success">فعال</Badge> : <Badge tone="neutral">غیرفعال</Badge>}</td>
                    <td className="px-3 py-3">
                      <details>
                        <summary className="inline-flex cursor-pointer items-center gap-1 text-xs text-primary"><Pencil className="h-3.5 w-3.5" /> ویرایش</summary>
                        <div className="mt-2 w-72 space-y-2 rounded-lg border border-border bg-background p-3">
                          <form action={updateIngredientAction} className="space-y-2">
                            <input type="hidden" name="id" value={ing.id} />
                            <input name="name" defaultValue={ing.name} required className={inputCls} aria-label="نام" />
                            <input name="category" defaultValue={ing.category} list="ingredient-categories" placeholder="دسته‌بندی" className={inputCls} aria-label="دسته‌بندی" />
                            <input name="threshold" defaultValue={ing.threshold} dir="ltr" inputMode="decimal" className={inputCls} aria-label="حد هشدار" />
                            <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="isActive" defaultChecked={ing.isActive} className="accent-[var(--color-primary)]" /> فعال</label>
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
      </CardBody>
    </Card>
  );
}
