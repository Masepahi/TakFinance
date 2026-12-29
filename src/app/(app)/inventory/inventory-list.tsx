"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Truck, Wheat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DebouncedSearchInput } from "@/components/ui/debounced-search";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { formatNumber, formatToman } from "@/lib/format/numbers";

export interface InventoryListRow {
  id: string;
  name: string;
  unit: string;
  category: string;
  averageCost: number;
  threshold: number;
  isActive: boolean;
  qty: number;
  value: number;
}

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };

/**
 * فهرست موجودی انبار به‌صورت ردیف‌های لیستی فشرده (بجای جدول) با جست‌وجوی
 * زنده (Debounce، بدون Enter و بدون Reload). حجم داده (حدود ۱۶۰ ماده) کوچک است؛
 * فیلتر نام/دسته کاملاً سمت کلاینت و بدون هیچ درخواست به Supabase انجام می‌شود.
 */
export function InventoryList({
  rows,
  className,
}: {
  rows: InventoryListRow[];
  className?: string;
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

  const statusBadge = (r: InventoryListRow) => {
    if (!r.isActive) return <Badge tone="neutral">غیرفعال</Badge>;
    if (r.qty <= 0) return <Badge tone="danger">ناموجود</Badge>;
    if (r.threshold > 0 && r.qty <= r.threshold) return <Badge tone="warning">کم‌موجودی</Badge>;
    return <Badge tone="success">مناسب</Badge>;
  };

  return (
    <Card className={className}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <h2 className="text-sm font-semibold text-foreground">
          فهرست موجودی ({formatNumber(visible.length)} از {formatNumber(rows.length)})
        </h2>
        <Link href="/ingredients" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <Wheat aria-hidden className="h-3.5 w-3.5" /> مدیریت مشخصات
        </Link>
      </div>
      <div className="space-y-2 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-start gap-2">
          <DebouncedSearchInput
            value={text}
            committed={query}
            onChange={setText}
            onCommit={setQuery}
            placeholder="جست‌وجوی نام ماده…"
            className="min-w-[220px] flex-1 pb-5"
          />
          <div className="text-xs">
            <Label htmlFor="inventory-category" className="mb-1 block">دسته‌بندی</Label>
            <NativeSelect
              id="inventory-category"
              className="w-44"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState>
            {rows.length === 0 ? (
              "ماده‌ای ثبت نشده است."
            ) : (
              <span className="flex flex-wrap items-center justify-center gap-1.5">
                هیچ ماده‌ای با این عبارت پیدا نشد.{" "}
                <button
                  type="button"
                  onClick={() => {
                    setText("");
                    setQuery("");
                    setCategory("all");
                  }}
                  className="font-medium text-primary underline hover:text-primary-hover"
                >
                  پاک کردن جست‌وجو
                </button>
              </span>
            )}
          </EmptyState>
        ) : (
          <ul className="max-h-[480px] divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {visible.map((r) => {
              const qtyTone =
                !r.isActive
                  ? "text-muted"
                  : r.qty <= 0
                    ? "text-danger"
                    : r.threshold > 0 && r.qty <= r.threshold
                      ? "text-warning"
                      : "text-foreground";
              return (
                <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{r.name}</p>
                    <p className="truncate text-[11px] text-muted">
                      {r.category} · {formatToman(r.averageCost)}/{UNIT_LABELS[r.unit] ?? r.unit}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    {r.isActive ? (
                      <Link
                        href={`/purchases?add=${r.id}`}
                        title="ثبت خرید این ماده"
                        className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary-soft"
                      >
                        <Truck aria-hidden className="h-3 w-3" /> خرید
                      </Link>
                    ) : null}
                    <span className={`text-sm font-semibold tabular-nums ${qtyTone}`}>
                      {formatNumber(r.qty, { fractionDigits: 3 })}
                      <span className="text-[11px] font-normal text-muted"> {UNIT_LABELS[r.unit] ?? r.unit}</span>
                    </span>
                    {statusBadge(r)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
