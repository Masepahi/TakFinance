"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CircleCheck, KeyRound, Loader2, TriangleAlert } from "lucide-react";
import {
  translatePasswordUpdateError,
  validateNewPassword,
} from "@/lib/auth/password";
import { getBrowserClient } from "@/lib/supabase/client";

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
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-8 text-sm text-muted shadow-card">
        <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> در حال بررسی لینک بازیابی…
      </div>
    );
  }

  if (phase === "invalid") {
    return (
      <div className="rounded-xl border border-border bg-surface p-5 text-center shadow-card">
        <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-danger">
          <TriangleAlert className="h-5 w-5" />
        </span>
        <p className="mt-3 text-sm font-semibold text-foreground">لینک بازیابی معتبر نیست</p>
        <p role="alert" className="mt-1 text-xs leading-6 text-muted">{linkError}</p>
        <div className="mt-4 flex flex-col gap-2">
          <Link href="/forgot-password" className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover">درخواست لینک جدید</Link>
          <Link href="/login" className="inline-flex items-center justify-center rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground hover:border-border-strong">بازگشت به ورود</Link>
        </div>
      </div>
    );
  }

  if (phase === "success") {
    return (
      <div className="rounded-xl border border-border bg-surface p-5 text-center shadow-card">
        <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-success-soft text-success">
          <CircleCheck className="h-5 w-5" />
        </span>
        <p role="status" className="mt-3 text-sm font-semibold text-foreground">رمز عبور با موفقیت تغییر کرد</p>
        <p className="mt-1 text-xs leading-6 text-muted">اکنون می‌توانید با رمز جدید وارد حساب خود شوید.</p>
        <Link href="/login" className="mt-4 inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-fg hover:bg-primary-hover">ورود با رمز جدید</Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-xl border border-border bg-surface p-5 shadow-card">
      <div className="space-y-4">
        <div>
          <label htmlFor="reset-password" className="mb-1.5 block text-sm font-medium text-foreground">رمز عبور جدید</label>
          <input
            id="reset-password"
            name="password"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="reset-confirm" className="mb-1.5 block text-sm font-medium text-foreground">تکرار رمز عبور جدید</label>
          <input
            id="reset-confirm"
            name="confirmPassword"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-muted">حداقل ۸ کاراکتر، شامل حروف و عدد.</p>
        </div>

        {formError ? (
          <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs leading-5 text-danger">{formError}</p>
        ) : null}

        <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60">
          {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <KeyRound aria-hidden className="h-4 w-4" />}
          {pending ? "در حال تغییر رمز…" : "تغییر رمز عبور"}
        </button>
      </div>
    </form>
  );
}
