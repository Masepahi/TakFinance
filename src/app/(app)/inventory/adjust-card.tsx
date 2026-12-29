"use client";

import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { EmptyState } from "@/components/ui/empty-state";
import { AdjustForm } from "./adjust-form";

type AdjustIngredient = { id: string; name: string; unit: string; currentQty: number };

/**
 * کارت «اصلاح موجودی» — پیش‌فرض بسته (جمع‌وجور) و با کلیک باز می‌شود.
 * فرم نهایی پیش از ثبت، مقدار نهایی را پیش‌نمایش می‌کند (همان رفتار قبلی).
 */
export function AdjustCard({
  ingredients,
  today,
}: {
  ingredients: AdjustIngredient[];
  today: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 text-start sm:px-5">
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <SlidersHorizontal aria-hidden className="h-4 w-4 text-muted" />
            اصلاح موجودی
            <span className="text-[11px] font-normal text-muted">
              — بر اساس مقدار واقعی به واحد پایه
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="px-4 py-4 sm:px-5">
            {ingredients.length === 0 ? (
              <EmptyState>ابتدا از صفحه مواد اولیه یک ماده ثبت کنید.</EmptyState>
            ) : (
              <AdjustForm ingredients={ingredients} today={today} />
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
