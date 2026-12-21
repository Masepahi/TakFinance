"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Boxes, Wheat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DebouncedSearchInput } from "@/components/ui/debounced-search";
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
 * فهرست موجودی انبار با جست‌وجوی زنده (Debounce، بدون Enter و بدون Reload).
 * حجم داده (حدود ۱۶۰ ماده) کوچک است؛ فیلتر نام/دسته کاملاً سمت کلاینت و
 * بدون هیچ درخواست به Supabase انجام می‌شود.
 */
export function InventoryList({ rows }: { rows: InventoryListRow[] }) {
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
    <Card>
      <CardHeader
        title={`فهرست موجودی (${formatNumber(visible.length)} از ${formatNumber(rows.length)})`}
        description="جست‌وجو هنگام تایپ اعمال می‌شود؛ بدون نیاز به Enter و بدون بازبارگذاری صفحه"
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
            placeholder="مثلاً شیر، شکر، قهوه…"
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
          <Link href="/ingredients" className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <Wheat className="h-3.5 w-3.5" /> مدیریت مشخصات
          </Link>
        </div>

        <div className="max-h-[520px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-background text-xs text-muted">
                <th className="px-2 py-2 text-start font-medium">ماده</th>
                <th className="px-2 py-2 text-start font-medium">موجودی</th>
                <th className="px-2 py-2 text-start font-medium">ارزش</th>
                <th className="px-2 py-2 text-start font-medium">وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-8 text-center text-xs text-muted">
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
              {visible.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="px-2 py-2">
                    <p className="text-sm font-medium">{r.name}</p>
                    <p className="text-[11px] text-muted">{r.category} · {formatToman(r.averageCost)}/{UNIT_LABELS[r.unit] ?? r.unit}</p>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-sm">
                    <span className={r.qty <= 0 ? "font-semibold text-danger" : r.threshold > 0 && r.qty <= r.threshold ? "font-semibold text-warning" : "font-semibold"}>
                      {formatNumber(r.qty, { fractionDigits: 3 })}
                    </span>
                    <span className="text-[11px] text-muted"> {UNIT_LABELS[r.unit] ?? r.unit}</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs text-muted">{formatToman(r.value)}</td>
                  <td className="px-2 py-2">{statusBadge(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardBody>
    </Card>
  );
}
