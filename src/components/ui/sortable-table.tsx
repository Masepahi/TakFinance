"use client";

import { Fragment, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";

/**
 * جدول مرتب‌شدنی — الگوی یکپارچه برای همه جدول‌های برنامه.
 *
 * - سرستون‌ها با کلیک مرتب می‌شوند (صعودی ⇄ نزولی) با نشانگر و `aria-sort`.
 * - مقادیر مرتب‌سازی به‌صورت خام (string/number) از سمت سرور/والد می‌آیند؛
 *   بنابراین اعداد عددی واقعی و تاریخ‌های ISO مرتب‌سازی درست می‌شوند.
 * - متن‌های فارسی با `localeCompare("fa")` و اعداد با مقایسه عددی مرتب می‌شوند.
 * - سلول‌ها (cells) JSX سمت سرور ساخته و فقط جابه‌جا می‌شوند؛ محتوا/رفتار
 *   دکمه‌ها و فرم‌های داخل سلول‌ها دست‌نخورده می‌ماند.
 */

export interface SortableColumn {
  key: string;
  label: string;
  /** کلاس سلول سرستون (برای جدول‌های فشرده) */
  className?: string;
  /** ستون‌های عملیاتی/جزئیات مرتب نمی‌شوند */
  noSort?: boolean;
}

export interface SortableRow {
  key: string;
  /** مقدار خام مرتب‌سازی برای هر کلید ستون */
  sort: Record<string, string | number | null | undefined>;
  cells: ReactNode[];
}

/** مقایسه دو مقدار: اعداد عددی، بقیه متن (فارسی)؛ null/خالی ابتدای فهرست */
export function compareSortValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): number {
  const aNum = typeof a === "number" && Number.isFinite(a);
  const bNum = typeof b === "number" && Number.isFinite(b);
  if (aNum && bNum) return (a as number) - (b as number);
  const as = a === null || a === undefined ? "" : String(a);
  const bs = b === null || b === undefined ? "" : String(b);
  return as.localeCompare(bs, "fa");
}

/** مرتب‌سازی خالص ردیف‌ها (بدون تغییر آرایه اصلی) */
export function sortRowsBy(
  rows: SortableRow[],
  key: string,
  dir: 1 | -1,
): SortableRow[] {
  return [...rows].sort((ra, rb) => compareSortValues(ra.sort[key], rb.sort[key]) * dir);
}

export function SortableTable({
  columns,
  rows,
  emptyMessage,
  className = "",
  tableClassName = "w-full text-sm",
  rowClassName = "border-b border-border last:border-0",
  headerCellClass = "px-3 py-2.5 text-start font-medium",
}: {
  columns: SortableColumn[];
  rows: SortableRow[];
  emptyMessage: string;
  /** کلاس wrapper (مثلاً محدودیت ارتفاع اسکرول) */
  className?: string;
  tableClassName?: string;
  rowClassName?: string;
  headerCellClass?: string;
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = sort ? sortRowsBy(rows, sort.key, sort.dir) : rows;

  const toggle = (key: string) =>
    setSort((current) =>
      current?.key === key ? { key, dir: current.dir === 1 ? -1 : 1 } : { key, dir: 1 },
    );

  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className={tableClassName}>
        <thead>
          <tr className="border-b border-border bg-background text-xs text-muted">
            {columns.map((column) => {
              const active = sort?.key === column.key;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={active ? (sort?.dir === 1 ? "ascending" : "descending") : "none"}
                  className={`${headerCellClass} ${column.className ?? ""}`}
                >
                  {column.noSort ? (
                    column.label
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggle(column.key)}
                      title={`مرتب‌سازی بر اساس «${column.label}»`}
                      className={`inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:text-foreground ${
                        active ? "font-semibold text-foreground" : ""
                      }`}
                    >
                      {column.label}
                      {active ? (
                        sort?.dir === 1 ? (
                          <ChevronUp aria-hidden className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown aria-hidden className="h-3.5 w-3.5" />
                        )
                      ) : (
                        <ChevronsUpDown aria-hidden className="h-3 w-3 opacity-30" />
                      )}
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-6 text-center text-muted">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sorted.map((row) => (
              <tr key={row.key} className={rowClassName}>
                {row.cells.map((cell, index) => (
                  <Fragment key={index}>{cell}</Fragment>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
