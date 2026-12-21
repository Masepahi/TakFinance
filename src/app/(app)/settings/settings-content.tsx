import { redirect } from "next/navigation";
import {
  CircleAlert,
  CircleCheck,
  CreditCard,
  Info,
  Power,
  PowerOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { AccessDenied } from "@/components/ui/access-denied";
import { UnconfiguredNotice } from "@/components/ui/unconfigured-notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { canManageSettings } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import { getServerClient } from "@/lib/supabase/server";
import { PaymentMethodForm } from "./payment-method-form";
import { SettingsForm } from "./settings-form";
import { togglePaymentMethodAction } from "./actions";

interface SettingsRow {
  cafe_name: string;
  low_stock_alert: boolean;
  timezone: string;
  currency: string;
}

interface PaymentMethodRow {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
  sort_order: number;
}

const STATUS_MESSAGES: Record<
  string,
  { tone: "success" | "danger"; text: string }
> = {
  "settings-saved": { tone: "success", text: "تنظیمات کافه ذخیره شد." },
  "payment-created": { tone: "success", text: "روش پرداخت جدید اضافه شد." },
  "payment-toggled": { tone: "success", text: "وضعیت روش پرداخت به‌روزرسانی شد." },
  "error-denied": { tone: "danger", text: "شما اجازه انجام این عملیات را ندارید." },
  "error-invalid": { tone: "danger", text: "ورودی نامعتبر است." },
  "error-not-found": { tone: "danger", text: "روش پرداخت موردنظر پیدا نشد." },
  "error-save": { tone: "danger", text: "ذخیره تغییرات ناموفق بود." },
};

export async function SettingsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isSupabaseConfigured) {
    return (
      <UnconfiguredNotice
        description="تنظیمات کافه در پایگاه داده Supabase ذخیره می‌شود. آدرس و کلید عمومی پروژه را در فایل ‎.env.local وارد کنید و برنامه را دوباره اجرا کنید."
      />
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (!canManageSettings(user.role)) {
    return (
      <AccessDenied description="فقط مدیر سیستم می‌تواند تنظیمات کافه را ببیند و تغییر دهد." />
    );
  }

  const params = await searchParams;
  const statusKey = typeof params.status === "string" ? params.status : "";
  const statusMessage = STATUS_MESSAGES[statusKey];

  const supabase = await getServerClient();
  const [settingsResult, methodsResult] = await Promise.all([
    supabase
      .from("settings")
      .select("cafe_name, low_stock_alert, timezone, currency")
      .eq("id", true)
      .maybeSingle<SettingsRow>(),
    supabase
      .from("payment_methods")
      .select("id, name, code, is_active, sort_order")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (settingsResult.error || methodsResult.error) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardBody className="space-y-2 text-sm">
          <p className="font-semibold text-danger">خواندن تنظیمات ناموفق بود.</p>
          <p className="text-muted">
            بررسی کنید که مهاجرت‌های پایگاه داده اجرا شده‌اند. جزئیات فنی در لاگ
            سرور ثبت شد.
          </p>
        </CardBody>
      </Card>
    );
  }

  const settings: SettingsRow = settingsResult.data ?? {
    cafe_name: "کافه تاک‌یارد",
    low_stock_alert: true,
    timezone: "Asia/Tehran",
    currency: "IRT",
  };
  const methods = (methodsResult.data ?? []) as PaymentMethodRow[];

  return (
    <div className="space-y-4">
      {statusMessage ? (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
            statusMessage.tone === "success"
              ? "border-success/20 bg-success-soft text-success"
              : "border-danger/20 bg-danger-soft text-danger"
          }`}
        >
          {statusMessage.tone === "success" ? (
            <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="اطلاعات پایه کافه"
          description="این اطلاعات در رابط کاربری، گزارش‌ها و پشتیبان‌گیری‌ها استفاده می‌شود."
        />
        <CardBody>
          <SettingsForm
            cafeName={settings.cafe_name}
            lowStockAlert={settings.low_stock_alert}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={`روش‌های پرداخت (${methods.length})`}
          description="روش‌های پرداخت فعال در صندوق فروش قابل انتخاب هستند."
        />
        <CardBody className="space-y-4">
          <ul className="divide-y divide-border rounded-lg border border-border">
            {methods.map((method) => (
              <li
                key={method.id}
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
                  >
                    <CreditCard className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <span className="truncate">{method.name}</span>
                      {method.is_active ? (
                        <Badge tone="success">فعال</Badge>
                      ) : (
                        <Badge tone="neutral">غیرفعال</Badge>
                      )}
                    </p>
                    <p className="text-[11px] text-muted">برای دریافت پرداخت در صندوق</p>
                  </div>
                </div>

                <form action={togglePaymentMethodAction}>
                  <input type="hidden" name="methodId" value={method.id} />
                  <SubmitButton
                    type="submit"
                    pendingText="در حال تغییر…"
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-muted hover:border-border-strong hover:text-foreground"
                  >
                    {method.is_active ? (
                      <>
                        <PowerOff aria-hidden className="h-3.5 w-3.5" />
                        غیرفعال‌سازی
                      </>
                    ) : (
                      <>
                        <Power aria-hidden className="h-3.5 w-3.5" />
                        فعال‌سازی
                      </>
                    )}
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="افزودن روش پرداخت"
          description="روش‌های پرداخت حذف نمی‌شوند؛ فقط فعال یا غیرفعال می‌شوند تا سفارش‌های قبلی سالم بمانند."
        />
        <CardBody>
          <PaymentMethodForm />
        </CardBody>
      </Card>

      <p className="flex items-start gap-1.5 text-xs text-muted">
        <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        واحدهای اندازه‌گیری و اندازه‌های بسته‌بندی در بخش انبار مدیریت می‌شوند. ارز پیش‌فرض تومان است.
      </p>
    </div>
  );
}
