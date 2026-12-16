import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { APP_VERSION } from "./version";

describe("نسخه برنامه", () => {
  it("با نسخه ثبت‌شده در package.json یکسان است", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(process.cwd(), "package.json"), "utf8"),
    ) as { version: string };

    expect(APP_VERSION).toBe(pkg.version);
  });

  it("قالب نسخه درست است", () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("پیکربندی محیطی — امنیت", () => {
  it("با متغیرهای خالی، Supabase پیکربندی‌نشده گزارش می‌شود", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.resetModules();

    const env = await import("./env");
    expect(env.isSupabaseConfigured).toBe(false);
    expect(env.getPublicConfigStatus().supabaseReady).toBe(false);

    vi.unstubAllEnvs();
  });

  it("با پر شدن هر دو متغیر، پیکربندی کامل تشخیص داده می‌شود", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-anon-key");
    vi.resetModules();

    const env = await import("./env");
    expect(env.isSupabaseConfigured).toBe(true);
    expect(env.getPublicConfigStatus().supabaseReady).toBe(true);

    vi.unstubAllEnvs();
  });

  it("داشتن فقط یکی از دو متغیر یعنی پیکربندی ناقص است", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.resetModules();

    const env = await import("./env");
    expect(env.isSupabaseConfigured).toBe(false);
    expect(env.getPublicConfigStatus().supabaseUrlConfigured).toBe(true);
    expect(env.getPublicConfigStatus().supabaseAnonKeyConfigured).toBe(false);

    vi.unstubAllEnvs();
  });

  it("وضعیت پیکربندی فقط وجود/نبود می‌گوید و هیچ کلیدی برنمی‌گرداند", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "secret-anon-value-123");
    vi.resetModules();

    const env = await import("./env");
    const status = env.getPublicConfigStatus();

    expect(Object.keys(status).sort()).toEqual([
      "appName",
      "supabaseAnonKeyConfigured",
      "supabaseReady",
      "supabaseUrlConfigured",
      "timezone",
    ]);
    expect(JSON.stringify(status)).not.toContain("secret-anon-value-123");

    vi.unstubAllEnvs();
  });

  it("پیش‌فرض‌ها بدون متغیر محیطی هم کار می‌کنند", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_NAME", "");
    vi.stubEnv("NEXT_PUBLIC_TIMEZONE", "");
    vi.resetModules();

    const env = await import("./env");
    expect(env.APP_NAME).toBe("کافه تاک‌یارد");
    expect(env.TIMEZONE).toBe("Asia/Tehran");

    vi.unstubAllEnvs();
  });
});
