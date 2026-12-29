import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { APP_NAME } from "@/lib/env";
import "./globals.css";
import { cn } from "@/lib/utils";
import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

/**
 * فونت وزیرمتن — به‌صورت محلی (self-host) بارگذاری می‌شود.
 * دلیل: دسترسی به سرور گوگل فونت در زمان ساخت یا اجرا نباید شرط کارکرد برنامه باشد.
 * فایل از بسته npm «vazirmatn» (license: OFL) گرفته شده؛ متن مجوز در OFL-Vazirmatn.txt.
 */
const vazirmatn = localFont({
  src: "./fonts/Vazirmatn-Variable.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-vazirmatn",
  fallback: ["Tahoma", "Segoe UI", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: {
    default: APP_NAME,
    template: `%s | ${APP_NAME}`,
  },
  description: "سیستم مدیریت کافه: فروش، انبار، ضایعات، امور مالی و گزارش",
  applicationName: APP_NAME,
  manifest: "/manifest.json",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#74472f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fa" dir="rtl" className={cn("h-full", vazirmatn.variable, "font-sans")}>
      <body className="min-h-full flex flex-col antialiased">
        <DirectionProvider dir="rtl" direction="rtl">
          <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
          <Toaster position="top-center" richColors />
        </DirectionProvider>
      </body>
    </html>
  );
}
