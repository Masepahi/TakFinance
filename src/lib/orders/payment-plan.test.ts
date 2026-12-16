import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolvePayments } from "./payment-plan";

const methods = [
  { id: "m-cash", code: "cash", name: "نقدی" },
  { id: "m-card", code: "card", name: "کارت‌خوان" },
  { id: "m-other", code: "other", name: "سایر" },
];

describe("ساخت ردیف‌های پرداخت — نقدی، کارتی، ترکیبی", () => {
  it("پرداخت نقدی یک ردیف کامل با روش نقدی می‌سازد", () => {
    const r = resolvePayments({ mode: "cash", total: 250000, methods });
    expect(r.error).toBeUndefined();
    expect(r.payments).toEqual([{ method_id: "m-cash", amount: 250000 }]);
  });

  it("پرداخت کارت‌خوان یک ردیف کامل با روش کارت می‌سازد", () => {
    const r = resolvePayments({ mode: "card", total: 180000, methods });
    expect(r.payments).toEqual([{ method_id: "m-card", amount: 180000 }]);
  });

  it("پرداخت ترکیبی چند ردیف با جمع دقیق می‌سازد", () => {
    const r = resolvePayments({
      mode: "split",
      total: 300000,
      methods,
      splitAmounts: { "m-cash": "100000", "m-card": "200000", "m-other": "" },
    });
    expect(r.error).toBeUndefined();
    expect(r.payments).toEqual([
      { method_id: "m-cash", amount: 100000 },
      { method_id: "m-card", amount: 200000 },
    ]);
  });

  it("پرداخت ترکیبی با جمع ناقص یا بیشتر را رد می‌کند", () => {
    expect(
      resolvePayments({ mode: "split", total: 300000, methods, splitAmounts: { "m-cash": "100000", "m-card": "150000" } }).error,
    ).toContain("دقیقاً برابر");
    expect(
      resolvePayments({ mode: "split", total: 300000, methods, splitAmounts: { "m-cash": "200000", "m-card": "200000" } }).error,
    ).toContain("دقیقاً برابر");
  });

  it("مبلغ صفر بدون پرداخت قابل ثبت است", () => {
    expect(resolvePayments({ mode: "cash", total: 0, methods })).toEqual({ payments: [] });
  });
});

describe("idempotency پرداخت چندردیفی — قرارداد Migration", () => {
  const migrationPath = path.join(
    process.cwd(),
    "supabase/migrations/20261217170000_payment_request_idempotency.sql",
  );
  const sql = readFileSync(migrationPath, "utf8").toLowerCase();
  const fn = sql.slice(sql.indexOf("create or replace function public.add_order_payment"));

  it("ایندکس یکتای قبلی را حذف و ایندکس غیریکتا می‌سازد (چند ردیف با یک توکن)", () => {
    expect(sql).toMatch(/drop index if exists public\.idx_order_payments_client_token;/);
    expect(sql).toMatch(/create index if not exists idx_order_payments_client_token\s+on public\.order_payments \(client_token\);/);
    expect(sql).not.toMatch(/create unique index[^;]*order_payments_cl?ient_token/);
  });

  it("جدول درخواست‌های پرداخت با کلید اصلی توکن ساخته می‌شود", () => {
    expect(sql).toContain("create table if not exists public.order_payment_requests");
    expect(sql).toMatch(/client_token uuid primary key/);
    expect(sql).toContain("enable row level security");
  });

  it("تابع پرداخت، تکرار درخواست را با ON CONFLICT بدون خطا نادیده می‌گیرد", () => {
    expect(fn).toContain("insert into public.order_payment_requests");
    expect(fn).toMatch(/on conflict \(client_token\) do nothing/);
    expect(fn).toMatch(/returning client_token into v_claimed/);
    expect(fn).toMatch(/if v_claimed is null then\s+return;/);
    // هیچ catch دور زدن خطای unique برای هر ردیف وجود ندارد؛ تکراری‌ها با جدول درخواست مدیریت می‌شوند
    expect(fn).not.toContain("exception when unique_violation");
  });

  it("همه ردیف‌های پرداخت در یک فراخوانی تابع (یک تراکنش) درج می‌شوند", () => {
    expect(fn).toContain("for v_pay in select elem from jsonb_array_elements(p_payments)");
    expect(fn).toContain("insert into public.order_payments");
    // خطا در هر ردیف با raise exception کل تراکنش را برمی‌گرداند
    expect(fn).toContain("raise exception 'مبلغ پرداخت نامعتبر است'");
    expect(fn).toContain("raise exception 'جمع پرداخت‌ها بیشتر از مبلغ سفارش است'");
  });
});
