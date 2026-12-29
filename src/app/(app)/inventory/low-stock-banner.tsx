"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { formatNumber } from "@/lib/format/numbers";

/**
 * بنر هشدار کم‌موجودی/ناموجود — کوتاه با سقف ۵ مورد در هر گروه و
 * دکمهٔ «نمایش همه» برای باز کردن کامل فهرست.
 */
export function LowStockBanner({
  outOfStock,
  lowStock,
}: {
  outOfStock: string[];
  lowStock: string[];
}) {
  const [expanded, setExpanded] = useState(false);

  if (outOfStock.length === 0 && lowStock.length === 0) return null;

  const cap = (list: string[]) => (expanded ? list : list.slice(0, 5));
  const shownOutOf = cap(outOfStock);
  const shownLow = cap(lowStock);
  const hidden = outOfStock.length - shownOutOf.length + (lowStock.length - shownLow.length);

  return (
    <div className="flex flex-wrap items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs leading-5 text-warning">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">
        {shownOutOf.length > 0 ? `ناموجود: ${shownOutOf.join("، ")}${shownOutOf.length < outOfStock.length ? " و …" : ""}. ` : ""}
        {shownLow.length > 0 ? `زیر حد هشدار: ${shownLow.join("، ")}${shownLow.length < lowStock.length ? " و …" : ""}.` : ""}
      </span>
      {!expanded && hidden > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="shrink-0 font-medium underline hover:brightness-90"
        >
          نمایش همه ({formatNumber(hidden)} مورد دیگر)
        </button>
      ) : null}
      {expanded && (outOfStock.length > 5 || lowStock.length > 5) ? (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="shrink-0 font-medium underline hover:brightness-90"
        >
          نمایش کمتر
        </button>
      ) : null}
    </div>
  );
}
