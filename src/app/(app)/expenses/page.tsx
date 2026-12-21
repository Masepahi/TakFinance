import { Suspense } from "react";
import Link from "next/link";
import { Loader2, PieChart, Receipt, Search, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmActionForm } from "@/components/ui/confirm-submit";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdminPage } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/date/jalali";
import { tehranMonthStartKey, tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import {
  EXPENSE_KIND_LABELS,
  expenseCategoryLabel,
} from "@/lib/expenses/categories";
import { getAdminClient } from "@/lib/supabase/admin";
import { deleteExpenseAction, updateExpenseAction } from "./actions";
import { ExpenseForm } from "./expense-form";

export const metadata = { title: "هزینه‌ها" };

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";
const btnSecondary = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-border-strong";
const btnTiny = "rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted hover:text-foreground";

const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  created: { ok: true, text: "هزینه ثبت شد." },
  updated: { ok: true, text: "هزینه ویرایش شد؛ گزارش‌ها به‌روز شدند." },
  deleted: { ok: true, text: "هزینه حذف شد؛ تاریخچه آن در Audit Log باقی مانده است." },
};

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
      <Suspense fallback={<div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری…</div>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const statusKey = typeof params.status === "string" ? params.status : "";
  const errorMsg = typeof params.error === "string" ? params.error : "";
  const status = errorMsg
    ? { ok: false, text: errorMsg }
    : statusKey
      ? MESSAGES[statusKey] ?? null
      : null;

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
      {status ? (
        <div className={`rounded-lg border px-3 py-2.5 text-sm ${status.ok ? "border-success/20 bg-success-soft text-success" : "border-danger/20 bg-danger-soft text-danger"}`}>{status.text}</div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardBody><p className="text-xs text-muted">جمع هزینه‌های فیلترشده</p><p className="mt-1 text-lg font-bold">{formatToman(total)}</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-muted">هزینه ثابت</p><p className="mt-1 text-lg font-bold">{formatToman(fixed)}</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-muted">هزینه متغیر</p><p className="mt-1 text-lg font-bold">{formatToman(variable)}</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-muted">خریدهای همین دوره (جریان نقدی)</p><p className="mt-1 text-lg font-bold">{formatToman(purchasesTotal)}</p></CardBody></Card>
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
              <form method="get" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <JalaliDateInput name="from" defaultValue={fromKey} label="از تاریخ" />
                <JalaliDateInput name="to" defaultValue={toKey} label="تا تاریخ" />
                <label className="block text-xs">
                  <span className="mb-1 block font-medium">دسته‌بندی</span>
                  <select name="cat" defaultValue={catCode} className={inputCls}>
                    <option value="">همه دسته‌ها</option>
                    <optgroup label={EXPENSE_KIND_LABELS.fixed}>
                      {fixedCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                    </optgroup>
                    <optgroup label={EXPENSE_KIND_LABELS.variable}>
                      {variableCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                    </optgroup>
                  </select>
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block font-medium">جست‌وجوی عنوان</span>
                  <input name="q" defaultValue={query} placeholder="مثلاً اجاره" className={inputCls} />
                </label>
                <div className="flex items-end gap-2">
                  <button className={btnSecondary}>اعمال فیلتر</button>
                  {(query || catCode || fromKey !== monthStart || toKey !== today) ? (
                    <Link href="/expenses" className={btnSecondary}>پاک‌سازی</Link>
                  ) : null}
                </div>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="جمع هر دسته‌بندی" />
            <CardBody>
              {categoryTotals.length === 0 ? <p className="text-xs text-muted">هزینه‌ای در این بازه ثبت نشده است.</p> : (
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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border bg-background text-xs text-muted">
                <th className="px-3 py-2.5 text-start font-medium">تاریخ</th>
                <th className="px-3 py-2.5 text-start font-medium">عنوان</th>
                <th className="px-3 py-2.5 text-start font-medium">دسته</th>
                <th className="px-3 py-2.5 text-start font-medium">مبلغ</th>
                <th className="px-3 py-2.5 text-start font-medium">توضیح</th>
                <th className="px-3 py-2.5 text-start font-medium">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {exps.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">هزینه‌ای مطابق فیلترها ثبت نشده است.</td></tr>
              ) : null}
              {exps.map((e) => {
                const cat = catMap.get(e.category_id);
                return (
                  <tr key={e.id} className="border-b border-border align-top last:border-0">
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(`${e.incurred_date}T12:00:00Z`, { style: "short" })}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-medium">{e.title ?? expenseCategoryLabel(cat?.code) ?? "هزینه"}</span>
                      {e.is_recurring ? <Badge tone="neutral">ماهانه</Badge> : null}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {cat ? expenseCategoryLabel(cat.code) ?? cat.name : "—"}
                      <span className="text-muted"> · {cat?.kind === "fixed" ? "ثابت" : "متغیر"}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">{formatToman(e.amount)}</td>
                    <td className="px-3 py-2.5 text-xs text-muted">{e.description ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <details>
                          <summary className="cursor-pointer text-[11px] text-primary">ویرایش</summary>
                          <form action={updateExpenseAction} className="mt-2 w-72 space-y-2 rounded-lg border border-border bg-background p-3">
                            <input type="hidden" name="id" value={e.id} />
                            <label className="block text-[11px]"><span className="mb-1 block">عنوان</span>
                              <input name="title" defaultValue={e.title ?? ""} required maxLength={120} className={inputCls} />
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <label className="block text-[11px]"><span className="mb-1 block">مبلغ</span>
                                <input name="amount" defaultValue={e.amount} dir="ltr" inputMode="decimal" required className={inputCls} />
                              </label>
                              <JalaliDateInput name="incurredDate" defaultValue={e.incurred_date} label="تاریخ" />
                            </div>
                            <label className="block text-[11px]"><span className="mb-1 block">دسته‌بندی</span>
                              <select name="categoryCode" defaultValue={cat?.code ?? "other"} className={inputCls}>
                                <optgroup label={EXPENSE_KIND_LABELS.fixed}>
                                  {fixedCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                                </optgroup>
                                <optgroup label={EXPENSE_KIND_LABELS.variable}>
                                  {variableCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                                </optgroup>
                              </select>
                            </label>
                            <label className="block text-[11px]"><span className="mb-1 block">توضیح</span>
                              <input name="description" defaultValue={e.description ?? ""} maxLength={200} className={inputCls} />
                            </label>
                            <SubmitButton pendingText="در حال ذخیره…" className={btnTiny}>ذخیره تغییرات</SubmitButton>
                          </form>
                        </details>
                        <ConfirmActionForm
                          action={deleteExpenseAction}
                          confirmMessage={`هزینه «${e.title ?? "بدون عنوان"}» حذف شود؟ این عملیات با تأیید نهایی انجام می‌شود و در Audit Log ثبت می‌ماند.`}
                          fields={{ id: e.id }}
                        >
                          حذف
                        </ConfirmActionForm>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader
          title={`خریدهای همین دوره (${formatNumber(purchases.length)})`}
          description="این مبالغ در بهای تمام‌شده محصولات لحاظ شده‌اند؛ جداگانه به هزینه‌های عملیاتی اضافه نمی‌شوند (بدون دوباره‌شماری)"
          actions={<Link href="/finance" className="text-xs font-medium text-primary hover:underline">گزارش مالی کامل</Link>}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-border bg-background text-xs text-muted">
                <th className="px-3 py-2.5 text-start font-medium">تاریخ</th>
                <th className="px-3 py-2.5 text-start font-medium">فاکتور</th>
                <th className="px-3 py-2.5 text-start font-medium">اقلام</th>
                <th className="px-3 py-2.5 text-start font-medium">مبلغ خرید</th>
                <th className="px-3 py-2.5 text-start font-medium">مرجوعی</th>
              </tr>
            </thead>
            <tbody>
              {purchases.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">خریدی در این بازه ثبت نشده است.</td></tr>
              ) : null}
              {purchases.map((p) => {
                const returned = p.purchase_items.reduce((s, it) => s + Number(it.returned_quantity) * Number(it.unit_price), 0);
                return (
                  <tr key={p.id} className="border-b border-border align-top last:border-0">
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">{formatJalali(`${p.purchase_date}T12:00:00Z`, { style: "short" })}</td>
                    <td className="px-3 py-2.5 text-xs text-muted" dir="ltr">{p.invoice_no ?? "—"}</td>
                    <td className="px-3 py-2.5 text-xs">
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
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">{formatToman(p.grand_total)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-danger">{returned > 0 ? formatToman(returned) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <CardBody className="border-t border-border text-[11px] text-muted">
          جمع خریدهای این دوره: {formatToman(purchasesTotal)} {purchasesReturns > 0 ? `· شامل مرجوعی ${formatToman(purchasesReturns)}` : ""} — این مبلغ «خروج نقدی» است؛ در صورت درآمد و هزینه صرفاً از مسیر بهای مواد در سود لحاظ می‌شود.
          <Link href="/finance" className="ms-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"><PieChart className="h-3 w-3" /> صورت مالی</Link>
        </CardBody>
      </Card>
    </div>
  );
}
