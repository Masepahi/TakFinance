import { Suspense } from "react";
import Link from "next/link";
import { PieChart, Receipt, Search, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { KpiCard } from "@/components/ui/kpi-card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SortableTable } from "@/components/ui/sortable-table";
import { SubmitButton } from "@/components/ui/submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { tehranMonthStartKey, tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import {
  EXPENSE_KIND_LABELS,
  expenseCategoryLabel,
} from "@/lib/expenses/categories";
import { getAdminClient } from "@/lib/supabase/admin";
import { ExpenseDeleteForm } from "./expense-delete-form";
import { ExpenseEditRow } from "./expense-edit-row";
import { ExpenseForm } from "./expense-form";

export const metadata = { title: "هزینه‌ها" };

interface ExpenseRow {
  id: string; title: string | null; category_id: string; amount: number;
  incurred_date: string; description: string | null; is_recurring: boolean;
}
interface CategoryRow { id: string; name: string; code: string; kind: string; is_active: boolean; }
interface PurchaseRow {
  id: string; purchase_date: string; invoice_no: string | null; grand_total: number; paid_amount: number;
  purchase_items: Array<{ quantity: number; unit_price: number; returned_quantity: number; ingredients: EmbeddedIngredient }>;
}
/** embed رابط many-to-one ممکن است آبجکت یا آرایه برگرداند — عادی‌سازی می‌شود */
type EmbeddedIngredient = { name: string } | Array<{ name: string }> | null;
function ingredientName(embedded: EmbeddedIngredient): string | null {
  if (!embedded) return null;
  return Array.isArray(embedded) ? (embedded[0]?.name ?? null) : embedded.name;
}

export default function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  return (
    <>
      <PageHeader
        title="هزینه‌ها"
        description="ثبت، ویرایش و حذف هزینه‌های ثابت و متغیر؛ خریدهای همان دوره همین‌جا قابل پیگیری‌اند"
      />
      <Suspense fallback={<SuspenseLoader />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;

  const today = tehranTodayKey();
  const monthStart = tehranMonthStartKey();
  const fromKey = typeof params.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.from) ? params.from : monthStart;
  const toKey = typeof params.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.to) ? params.to : today;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const catCode = typeof params.cat === "string" ? params.cat : "";

  const db = getAdminClient();
  const [catsRes, expsRes, purchasesRes] = await Promise.all([
    db.from("expense_categories").select("id, name, code, kind, is_active").eq("is_active", true).order("kind").order("name"),
    db.from("expenses").select("id, title, category_id, amount, incurred_date, description, is_recurring").gte("incurred_date", fromKey).lte("incurred_date", toKey).order("incurred_date", { ascending: false }).limit(300),
    db.from("purchases").select("id, purchase_date, invoice_no, grand_total, paid_amount, purchase_items(quantity, unit_price, returned_quantity, ingredients(name))").gte("purchase_date", fromKey).lte("purchase_date", toKey).order("purchase_date", { ascending: false }).limit(100),
  ]);
  const cats = (catsRes.data ?? []) as CategoryRow[];
  const allExps = (expsRes.data ?? []) as ExpenseRow[];
  const purchases = (purchasesRes.data ?? []) as PurchaseRow[];
  const catMap = new Map(cats.map((c) => [c.id, c]));
  const catIdByCode = new Map(cats.map((c) => [c.code, c.id]));

  // فیلتر جست‌وجو (عنوان/توضیح) و دسته‌بندی در سمت سرور روی بازه انتخابی
  const safeQuery = query.toLowerCase();
  const catId = catCode ? catIdByCode.get(catCode) ?? "" : "";
  const exps = allExps.filter((e) => {
    const matchesCat = !catId || e.category_id === catId;
    const matchesQuery =
      !safeQuery ||
      (e.title ?? "").toLowerCase().includes(safeQuery) ||
      (e.description ?? "").toLowerCase().includes(safeQuery);
    return matchesCat && matchesQuery;
  });

  const total = exps.reduce((s, e) => s + Number(e.amount), 0);
  const fixed = exps.filter((e) => catMap.get(e.category_id)?.kind === "fixed").reduce((s, e) => s + Number(e.amount), 0);
  const variable = total - fixed;
  const byCategory = new Map<string, number>();
  for (const e of exps) {
    const key = e.category_id;
    byCategory.set(key, (byCategory.get(key) ?? 0) + Number(e.amount));
  }
  const categoryTotals = [...byCategory.entries()]
    .map(([id, amount]) => ({ cat: catMap.get(id), amount }))
    .sort((a, b) => b.amount - a.amount);
  const purchasesTotal = purchases.reduce((s, p) => s + Number(p.grand_total), 0);
  const purchasesReturns = purchases.reduce(
    (s, p) => s + p.purchase_items.reduce((t, it) => t + Number(it.returned_quantity) * Number(it.unit_price), 0),
    0,
  );

  const fixedCats = cats.filter((c) => c.kind === "fixed");
  const variableCats = cats.filter((c) => c.kind === "variable");

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="جمع هزینه‌های فیلترشده" value={formatToman(total)} tone="brand" />
        <KpiCard label="هزینه ثابت" value={formatToman(fixed)} />
        <KpiCard label="هزینه متغیر" value={formatToman(variable)} />
        <KpiCard label="خریدهای همین دوره (جریان نقدی)" value={formatToman(purchasesTotal)} tone="info" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="ثبت هزینه جدید" actions={<Wallet className="h-4 w-4 text-muted" />} />
          <CardBody>
            <ExpenseForm today={today} />
          </CardBody>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="جست‌وجو و فیلتر" description="بازه تاریخ شمسی، دسته‌بندی و عنوان" actions={<Search className="h-4 w-4 text-muted" />} />
            <CardBody>
              {/* فرم فیلتر GET است تا بازه (?from/to/q/cat) در آدرس بماند و قابل اشتراک باشد */}
              <form method="get" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <JalaliDateInput name="from" defaultValue={fromKey} label="از تاریخ" />
                <JalaliDateInput name="to" defaultValue={toKey} label="تا تاریخ" />
                <div className="text-xs">
                  <Label htmlFor="expense-filter-cat" className="mb-1 block">دسته‌بندی</Label>
                  <NativeSelect id="expense-filter-cat" name="cat" defaultValue={catCode} className="w-full">
                    <option value="">همه دسته‌ها</option>
                    <optgroup label={EXPENSE_KIND_LABELS.fixed}>
                      {fixedCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                    </optgroup>
                    <optgroup label={EXPENSE_KIND_LABELS.variable}>
                      {variableCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                    </optgroup>
                  </NativeSelect>
                </div>
                <div className="text-xs">
                  <Label htmlFor="expense-filter-q" className="mb-1 block">جست‌وجوی عنوان</Label>
                  <Input id="expense-filter-q" name="q" defaultValue={query} placeholder="مثلاً اجاره" />
                </div>
                <div className="flex items-end gap-2">
                  <SubmitButton variant="outline" size="sm">اعمال فیلتر</SubmitButton>
                  {(query || catCode || fromKey !== monthStart || toKey !== today) ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href="/expenses">پاک‌سازی</Link>
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="جمع هر دسته‌بندی" />
            <CardBody>
              {categoryTotals.length === 0 ? (
                <EmptyState>هزینه‌ای در این بازه ثبت نشده است.</EmptyState>
              ) : (
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {categoryTotals.map(({ cat, amount }) => (
                    <li key={cat?.id ?? "unknown"} className="flex items-center justify-between rounded border border-border bg-background px-2.5 py-1.5 text-xs">
                      <span>
                        {cat ? expenseCategoryLabel(cat.code) ?? cat.name : "دسته حذف‌شده"}
                        {cat ? <span className="text-muted"> · {cat.kind === "fixed" ? "ثابت" : "متغیر"}</span> : null}
                      </span>
                      <span className="font-semibold">{formatToman(amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title={`هزینه‌های ثبت‌شده (${formatNumber(exps.length)})`} description="بر اساس تاریخ تحقق هزینه؛ ویرایش و حذف با ثبت Audit" actions={<Receipt className="h-4 w-4 text-muted" />} />
        <SortableTable
          tableClassName="w-full min-w-[720px] text-sm"
          rowClassName="border-b border-border align-top last:border-0"
          emptyMessage="هزینه‌ای مطابق فیلترها ثبت نشده است."
          columns={[
            { key: "date", label: "تاریخ" },
            { key: "title", label: "عنوان" },
            { key: "category", label: "دسته" },
            { key: "amount", label: "مبلغ" },
            { key: "description", label: "توضیح" },
            { key: "actions", label: "عملیات", noSort: true },
          ]}
          rows={exps.map((e) => {
            const cat = catMap.get(e.category_id);
            return {
              key: e.id,
              sort: {
                date: e.incurred_date,
                title: e.title ?? "",
                category: cat ? (expenseCategoryLabel(cat.code) ?? cat.name) : "",
                amount: Number(e.amount),
                description: e.description ?? "",
              },
              cells: [
                <td key="date" className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(`${e.incurred_date}T12:00:00Z`, { style: "short" })}</td>,
                <td key="title" className="px-3 py-2.5">
                  <span className="font-medium">{e.title ?? expenseCategoryLabel(cat?.code) ?? "هزینه"}</span>
                  {e.is_recurring ? <Badge tone="neutral">ماهانه</Badge> : null}
                </td>,
                <td key="category" className="px-3 py-2.5 text-xs">
                  {cat ? expenseCategoryLabel(cat.code) ?? cat.name : "—"}
                  <span className="text-muted"> · {cat?.kind === "fixed" ? "ثابت" : "متغیر"}</span>
                </td>,
                <td key="amount" className="whitespace-nowrap px-3 py-2.5">{formatToman(e.amount)}</td>,
                <td key="desc" className="px-3 py-2.5 text-xs text-muted">{e.description ?? "—"}</td>,
                <td key="actions" className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ExpenseEditRow
                      expense={{
                        id: e.id,
                        title: e.title,
                        amount: Number(e.amount),
                        incurred_date: e.incurred_date,
                        description: e.description,
                      }}
                      categoryCode={cat?.code ?? "other"}
                      fixedCats={fixedCats}
                      variableCats={variableCats}
                    />
                    {/* حذف با تأیید در ExpenseDeleteForm انجام می‌شود؛ ConfirmActionForm مشترک
                        فعلاً امضای اکشن‌های جدید ((prev, formData) => Promise<ActionState>) را
                        نمی‌پذیرد (type prop: (formData) => void) و بسته‌شدن دیالوگش به ناوبری
                        redirect وابسته است — تا گسترش آن در لایهٔ مشترک، معادل محلی با همان UX
                        به‌کار می‌رود (یادداشت در گزارش مهاجرت). */}
                    <ExpenseDeleteForm id={e.id} title={e.title} />
                  </div>
                </td>,
              ],
            };
          })}
        />
      </Card>

      <Card>
        <CardHeader
          title={`خریدهای همین دوره (${formatNumber(purchases.length)})`}
          description="این مبالغ در بهای تمام‌شده محصولات لحاظ شده‌اند؛ جداگانه به هزینه‌های عملیاتی اضافه نمی‌شوند (بدون دوباره‌شماری)"
          actions={<Link href="/finance" className="text-xs font-medium text-primary hover:underline">گزارش مالی کامل</Link>}
        />
        <SortableTable
          tableClassName="w-full min-w-[680px] text-sm"
          rowClassName="border-b border-border align-top last:border-0"
          emptyMessage="خریدی در این بازه ثبت نشده است."
          columns={[
            { key: "date", label: "تاریخ" },
            { key: "invoice", label: "فاکتور" },
            { key: "items", label: "اقلام", noSort: true },
            { key: "amount", label: "مبلغ خرید" },
            { key: "returned", label: "مرجوعی" },
          ]}
          rows={purchases.map((p) => {
            const returned = p.purchase_items.reduce((s, it) => s + Number(it.returned_quantity) * Number(it.unit_price), 0);
            return {
              key: p.id,
              sort: {
                date: p.purchase_date,
                invoice: p.invoice_no ?? "",
                amount: Number(p.grand_total),
                returned,
              },
              cells: [
                <td key="date" className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" })}</td>,
                <td key="invoice" className="px-3 py-2.5 text-xs text-muted" dir="ltr">{p.invoice_no ?? "—"}</td>,
                <td key="items" className="px-3 py-2.5 text-xs">
                  <details>
                    <summary className="cursor-pointer text-primary">جزئیات ({formatNumber(p.purchase_items.length)} قلم)</summary>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-muted">
                      {p.purchase_items.map((it, idx) => (
                        <li key={idx} className="flex justify-between gap-2">
                          <span>{ingredientName(it.ingredients) ?? "ماده"} × {formatNumber(it.quantity, { fractionDigits: 3 })}</span>
                          <span>{formatToman(Number(it.quantity) * Number(it.unit_price))}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </td>,
                <td key="amount" className="whitespace-nowrap px-3 py-2.5">{formatToman(p.grand_total)}</td>,
                <td key="returned" className="whitespace-nowrap px-3 py-2.5 text-danger">{returned > 0 ? formatToman(returned) : "—"}</td>,
              ],
            };
          })}
        />
        <CardBody className="border-t border-border text-[11px] text-muted">
          جمع خریدهای این دوره: {formatToman(purchasesTotal)} {purchasesReturns > 0 ? `· شامل مرجوعی ${formatToman(purchasesReturns)}` : ""} — این مبلغ «خروج نقدی» است؛ در صورت درآمد و هزینه صرفاً از مسیر بهای مواد در سود لحاظ می‌شود.
          <Link href="/finance" className="ms-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"><PieChart className="h-3 w-3" /> صورت مالی</Link>
        </CardBody>
      </Card>
    </div>
  );
}
