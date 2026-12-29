"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CircleCheck, KeyRound, TriangleAlert } from "lucide-react";
import {
  translatePasswordUpdateError,
  validateNewPassword,
} from "@/lib/auth/password";
import { getBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { SuspenseLoader } from "@/components/ui/suspense-loader";

type Phase = "checking" | "ready" | "invalid" | "success";

/**
 * پردازش لینک بازیابی و فرم رمز جدید (سمت مرورگر):
 *  - جریان PKCE (@supabase/ssr): پارامتر ?code=… با exchangeCodeForSession
 *  - قالب ایمیل با token_hash: verifyOtp(type=recovery)
 *  - جریان hash/implicit: تشخیص خودکار توکن در URL + رویداد PASSWORD_RECOVERY
 * پس از موفقیت، رمز با updateUser تغییر می‌کند و نشست بازیابی بسته می‌شود.
 */
export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const [phase, setPhase] = useState<Phase>("checking");
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const initStarted = useRef(false);

  // مشترک شدن در رویدادهای احراز هویت (PASSWORD_RECOVERY / SIGNED_IN)
  useEffect(() => {
    const supabase = getBrowserClient();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setPhase((prev) => (prev === "success" ? prev : "ready"));
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // پردازش یک‌باره توکن/کد موجود در آدرس
  useEffect(() => {
    if (initStarted.current) return;
    initStarted.current = true;

    async function init() {
      const errParam =
        searchParams.get("error_description") ||
        searchParams.get("error_code") ||
        searchParams.get("error");
      if (errParam) {
        setLinkError(
          "لینک بازیابی رمز نامعتبر یا منقضی شده است. لطفاً دوباره درخواست بازیابی دهید.",
        );
        setPhase("invalid");
        return;
      }

      const code = searchParams.get("code");
      const tokenHash = searchParams.get("token_hash");
      const type = searchParams.get("type");
      const supabase = getBrowserClient();

      try {
        if (tokenHash && type === "recovery") {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (error) throw error;
        } else if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else {
          // جریان hash (implicit): supabase-js توکن‌های URL را خودش پردازش می‌کند
          const { data, error } = await supabase.auth.getSession();
          if (error || !data.session) throw new Error("no-session");
        }
        setPhase("ready");
        // حذف پارامترهای حساس از نوار آدرس
        if (typeof window !== "undefined") {
          window.history.replaceState(null, "", window.location.pathname);
        }
      } catch {
        setLinkError(
          "لینک بازیابی رمز نامعتبر یا منقضی شده است. لطفاً دوباره درخواست بازیابی دهید.",
        );
        setPhase("invalid");
      }
    }

    void init();
  }, [searchParams]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const validationError = validateNewPassword(password, confirmPassword);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setPending(true);
    try {
      const supabase = getBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setFormError(translatePasswordUpdateError(error.message));
        return;
      }
      // بستن نشست بازیابی تا ورود بعدی با رمز جدید انجام شود
      try {
        await supabase.auth.signOut();
      } catch {
        // خطای خروج نباید پیام موفقیت را از بین ببرد
      }
      setPassword("");
      setConfirmPassword("");
      setPhase("success");
    } catch {
      setFormError("ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید.");
    } finally {
      setPending(false);
    }
  }

  if (phase === "checking") {
    return <SuspenseLoader text="در حال بررسی لینک بازیابی…" />;
  }

  if (phase === "invalid") {
    return (
      <Card className="p-5 text-center">
        <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-danger">
          <TriangleAlert className="h-5 w-5" />
        </span>
        <p className="mt-3 text-sm font-semibold text-foreground">لینک بازیابی معتبر نیست</p>
        <p role="alert" className="mt-1 text-xs leading-6 text-muted">{linkError}</p>
        <div className="mt-4 flex flex-col gap-2">
          <Button asChild size="sm">
            <Link href="/forgot-password">درخواست لینک جدید</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/login">بازگشت به ورود</Link>
          </Button>
        </div>
      </Card>
    );
  }

  if (phase === "success") {
    return (
      <Card className="p-5 text-center">
        <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-success-soft text-success">
          <CircleCheck className="h-5 w-5" />
        </span>
        <p role="status" className="mt-3 text-sm font-semibold text-foreground">رمز عبور با موفقیت تغییر کرد</p>
        <p className="mt-1 text-xs leading-6 text-muted">اکنون می‌توانید با رمز جدید وارد حساب خود شوید.</p>
        <Button asChild size="lg" className="mt-4">
          <Link href="/login">ورود با رمز جدید</Link>
        </Button>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field>
          <FieldLabel htmlFor="reset-password">رمز عبور جدید</FieldLabel>
          <Input
            id="reset-password"
            name="password"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="reset-confirm">تکرار رمز عبور جدید</FieldLabel>
          <Input
            id="reset-confirm"
            name="confirmPassword"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <FieldDescription>حداقل ۸ کاراکتر، شامل حروف و عدد.</FieldDescription>
        </Field>

        <FormError message={formError} />

        <Button
          type="submit"
          variant="default"
          size="lg"
          className="w-full"
          disabled={pending}
          aria-busy={pending}
        >
          {pending ? (
            <>
              <Spinner aria-hidden className="size-4" />
              در حال تغییر رمز…
            </>
          ) : (
            <>
              <KeyRound aria-hidden className="h-4 w-4" />
              تغییر رمز عبور
            </>
          )}
        </Button>
      </form>
    </Card>
  );
}
