"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Boxes, Wheat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DebouncedSearchInput } from "@/components/ui/debounced-search";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SortableTable } from "@/components/ui/sortable-table";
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
  const statusRank = (r: InventoryListRow) =>
    !r.isActive ? 3 : r.qty <= 0 ? 2 : r.threshold > 0 && r.qty <= r.threshold ? 1 : 0;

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
          <div className="text-xs">
            <Label htmlFor="inventory-category" className="mb-1 block">دسته‌بندی</Label>
            <NativeSelect
              id="inventory-category"
              className="w-full"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </NativeSelect>
          </div>
          <Link href="/ingredients" className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <Wheat className="h-3.5 w-3.5" /> مدیریت مشخصات
          </Link>
        </div>

        <SortableTable
          className="max-h-[520px]"
          tableClassName="w-full text-sm"
          emptyMessage="هیچ ماده‌ای با این عبارت پیدا نشد."
          headerCellClass="px-2 py-2 text-start font-medium"
          columns={[
            { key: "name", label: "ماده" },
            { key: "qty", label: "موجودی" },
            { key: "value", label: "ارزش" },
            { key: "status", label: "وضعیت" },
          ]}
          rows={visible.map((r) => ({
            key: r.id,
            sort: { name: r.name, qty: r.qty, value: r.value, status: statusRank(r) },
            cells: [
              <td key="name" className="px-2 py-2">
                <p className="text-sm font-medium">{r.name}</p>
                <p className="text-[11px] text-muted">{r.category} · {formatToman(r.averageCost)}/{UNIT_LABELS[r.unit] ?? r.unit}</p>
              </td>,
              <td key="qty" className="whitespace-nowrap px-2 py-2 text-sm">
                <span className={r.qty <= 0 ? "font-semibold text-danger" : r.threshold > 0 && r.qty <= r.threshold ? "font-semibold text-warning" : "font-semibold"}>
                  {formatNumber(r.qty, { fractionDigits: 3 })}
                </span>
                <span className="text-[11px] text-muted"> {UNIT_LABELS[r.unit] ?? r.unit}</span>
              </td>,
              <td key="value" className="whitespace-nowrap px-2 py-2 text-xs text-muted">{formatToman(r.value)}</td>,
              <td key="status" className="px-2 py-2">{statusBadge(r)}</td>,
            ],
          }))}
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
