import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <span
        aria-hidden
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary"
      >
        <SearchX className="h-7 w-7" />
      </span>
      <div>
        <h1 className="text-xl font-bold text-foreground">صفحه پیدا نشد</h1>
        <p className="mt-1 max-w-md text-sm text-muted">
          آدرس واردشده وجود ندارد یا جابه‌جا شده است. اگر فکر می‌کنید این مشکل از
          برنامه است، به داشبورد برگردید.
        </p>
      </div>
      <Link
        href="/"
        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover"
      >
        بازگشت به داشبورد
      </Link>
    </main>
  );
}
