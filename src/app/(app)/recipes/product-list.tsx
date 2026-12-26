"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DebouncedSearchInput } from "@/components/ui/debounced-search";

export interface RecipeProductOption {
  id: string;
  name: string;
  hasRecipe: boolean;
}

/**
 * فهرست محصولات منو در کنار ویرایشگر رسپی — با جست‌وجوی زنده
 * (Debounce، بدون Enter و بدون Reload؛ فیلتر سمت کلاینت روی داده دریافتی).
 */
export function RecipeProductList({
  products,
  selectedId,
}: {
  products: RecipeProductOption[];
  selectedId: string;
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim();
    if (!q) return products;
    return products.filter((p) => p.name.includes(q));
  }, [products, query]);

  return (
    <div className="space-y-2">
      <DebouncedSearchInput
        value={text}
        committed={query}
        onChange={setText}
        onCommit={setQuery}
        label="جست‌وجوی محصول"
        placeholder="مثلاً لاته، کیک…"
        className="pb-5"
      />
      <ul className="max-h-[520px] space-y-1 overflow-y-auto">
        {visible.length === 0 ? (
          <li className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-xs text-muted">
            هیچ محصولی با عبارت «{query}» پیدا نشد.
            <button
              type="button"
              onClick={() => {
                setText("");
                setQuery("");
              }}
              className="ms-1 text-primary underline hover:text-primary-hover"
            >
              پاک کردن جست‌وجو
            </button>
          </li>
        ) : null}
        {visible.map((p) => {
          const active = selectedId === p.id;
          return (
            <li key={p.id}>
              <Link
                href={`/recipes?product=${p.id}`}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm ${
                  active
                    ? "bg-primary-soft font-semibold text-primary"
                    : "text-muted hover:bg-neutral-100 hover:text-foreground"
                }`}
              >
                <span className="truncate">{p.name}</span>
                {p.hasRecipe ? <Badge tone="success">دارد</Badge> : <Badge tone="neutral">بدون دستور</Badge>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
