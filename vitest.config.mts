import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // گزارش‌ها و تبدیل تاریخ باید روی همه دستگاه‌ها یکسان باشند
    globals: false,
  },
});
