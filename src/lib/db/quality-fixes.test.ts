import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * قرارداد سه اصلاح کیفی:
 *  ۱) جست‌وجوی زنده انبار/مواد اولیه (Debounce، بدون Enter، بدون Reload، بدون درخواست شبکه)
 *  ۲) تاریخ شمسی: یک قرارداد واحد (فیلد پنهان ISO می‌فرستد؛ سرور فقط اعتبارسنجی می‌کند)
 *  ۳) دکمه‌های عملیاتی با Loading واقعی از طریق useFormStatus
 */
const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

describe("جست‌وجوی زنده — بدون Enter و بدون Reload", () => {
  const search = read("src/components/ui/debounced-search.tsx");
  const inventoryList = read("src/app/(app)/inventory/inventory-list.tsx");
  const ingredientsList = read("src/app/(app)/ingredients/ingredients-list.tsx");
  const inventoryPage = read("src/app/(app)/inventory/page.tsx");
  const ingredientsPage = read("src/app/(app)/ingredients/page.tsx");

  it("کامپوننت مشترک جست‌وجو Debounce واقعی با setTimeout/clearTimeout دارد", () => {
    expect(search).toContain("setTimeout(");
    expect(search).toContain("clearTimeout");
    expect(search).toContain("delay = 250");
    expect(search).toContain("در حال جست‌وجو");
    expect(search).toContain('aria-live="polite"');
    expect(search).toContain("پاک کردن جست‌وجو"); // دکمه X برای پاک کردن فوری
    expect(search).toContain('type="search"');
    // بدون فرم و بدون روتر — یعنی هیچ Reload یا ناوبری رخ نمی‌دهد
    expect(search).not.toContain("<form");
    expect(search).not.toContain("useRouter");
    expect(search).not.toContain("router.replace");
  });

  it("فیلتر انبار و مواد اولیه سمت کلاینت است و صفحه فرم GET ندارد", () => {
    for (const source of [inventoryList, ingredientsList]) {
      expect(source).toContain("DebouncedSearchInput");
      expect(source).toContain("useMemo");
      expect(source).toContain("useState");
      expect(source).not.toContain('method="get"');
      expect(source).not.toContain("useRouter");
    }
    expect(inventoryPage).not.toContain('method="get"');
    expect(inventoryPage).not.toContain('name="q"');
    expect(ingredientsPage).not.toContain('method="get"');
    expect(ingredientsPage).not.toContain('name="q"');
    // صفحات سروری فقط داده را می‌فرستند؛ رندر لیست در کلاینت است
    expect(inventoryPage).toContain("<InventoryList");
    expect(ingredientsPage).toContain("<IngredientsList");
  });

  it("پاک کردن جست‌وجو همه موارد را برمی‌گرداند و نتیجه خالی پیام فارسی دارد", () => {
    for (const source of [inventoryList, ingredientsList]) {
      expect(source).toContain('setText("")');
      expect(source).toContain('setQuery("")');
      expect(source).toContain("پیدا نشد");
      expect(source).toContain("پاک کردن جست‌وجو");
    }
  });

  it("جست‌وجو با فیلتر دسته‌بندی سازگار است", () => {
    expect(inventoryList).toContain('setCategory("all")');
    expect(ingredientsList).toContain('setCategory("all")');
    expect(inventoryList).toContain("r.category === category");
    expect(ingredientsList).toContain("r.category === category");
  });

  it("جست‌وجو در فرم اصلاح موجودی انبار زنده است (جایگزین کشویی بلند)", () => {
    const adjust = read("src/app/(app)/inventory/adjust-form.tsx");
    // جست‌وجوی زنده با Debounce مشترک
    expect(adjust).toContain("DebouncedSearchInput");
    expect(adjust).toContain("setSearchQuery");
    expect(adjust).toContain("i.name.includes(query)");
    // انتخاب با کلیک روی فهرست (نه select بلند) و فیلد پنهان برای سرور
    expect(adjust).not.toMatch(/<select[^>]*name="ingredientId"/);
    expect(adjust).toContain('type="hidden" name="ingredientId"');
    expect(adjust).toContain("setIngredientId(i.id)");
    expect(adjust).toContain("aria-pressed");
    // پیام نتیجه خالی + نمایش موجودی هر ردیف + محدودیت ارتفاع اسکرول
    expect(adjust).toContain("پیدا نشد");
    expect(adjust).toContain("max-h-[190px]");
    expect(adjust).toContain("ماده انتخابی");
    expect(adjust).toContain("موجودی فعلی");
  });

  it("لیست محصولات در صفحه رسپی جست‌وجوی زنده دارد", () => {
    const productList = read("src/app/(app)/recipes/product-list.tsx");
    const recipesPage = read("src/app/(app)/recipes/page.tsx");
    expect(productList).toContain("DebouncedSearchInput");
    expect(productList).toContain("p.name.includes(q)");
    expect(productList).toContain("پیدا نشد");
    expect(productList).toContain('setText("")');
    expect(productList).not.toContain('method="get"');
    expect(productList).not.toContain("useRouter");
    // صفحه سروری لیست را به کامپوننت کلاینت می‌سپارد
    expect(recipesPage).toContain("<RecipeProductList");
    expect(recipesPage).toContain("hasRecipe:");
  });
});

describe("تاریخ شمسی — یک قرارداد واحد در کل پروژه", () => {
  const dateInput = read("src/components/ui/jalali-date-input.tsx");
  const inventoryActions = read("src/app/(app)/inventory/actions.ts");
  const purchaseActions = read("src/app/(app)/purchases/actions.ts");
  const expenseActions = read("src/app/(app)/expenses/actions.ts");
  const adjustForm = read("src/app/(app)/inventory/adjust-form.tsx");

  it("JalaliDateInput فقط یک‌بار تبدیل می‌کند و کلید میلادی ISO در فیلد پنهان می‌فرستد", () => {
    expect(dateInput).toContain("jalaliInputToGregorianKey");
    expect(dateInput).toContain('type="hidden"');
    expect(dateInput).toContain("parseJalaliInput");
    expect(dateInput).toContain("تاریخ شمسی را مانند");
  });

  it("همه Actionها فقط فرمت ISO را اعتبارسنجی می‌کنند و تبدیل مجدد ندارند", () => {
    for (const source of [inventoryActions, purchaseActions, expenseActions]) {
      expect(source).toContain("/^\\d{4}-\\d{2}-\\d{2}$/");
      expect(source).not.toContain("jalaliInputToGregorianKey");
      expect(source).not.toContain("toJalali(");
    }
    // پیام خطای واضح فارسی برای تاریخ نامعتبر
    expect(inventoryActions).toContain("تاریخ اصلاح معتبر نیست");
  });

  it("فرم اصلاح موجودی تاریخ امروز را پیش‌فرض و از ورودی شمسی استفاده می‌کند", () => {
    expect(adjustForm).toContain("JalaliDateInput");
    expect(adjustForm).toContain('name="adjustedDate"');
    expect(adjustForm).toContain("defaultValue={today}");
    expect(adjustForm).not.toContain('type="date"');
  });
});

describe("Loading دکمه‌ها — الگوی یکپارچه", () => {
  const submitButton = read("src/components/ui/submit-button.tsx");
  const confirmForm = read("src/components/ui/confirm-submit.tsx");

  it("SubmitButton از useFormStatus واقعی استفاده می‌کند (نه Loading نمایشی)", () => {
    expect(submitButton).toContain('from "react-dom"');
    expect(submitButton).toContain("useFormStatus");
    expect(submitButton).toContain("const { pending } = useFormStatus()");
    expect(submitButton).toContain("disabled={disabled || pending}");
    expect(submitButton).toContain("aria-busy={pending}");
    expect(submitButton).toContain("animate-spin");
    expect(submitButton).toContain("whitespace-nowrap");
    expect(submitButton).toContain("transition-all");
    expect(submitButton).toContain("pendingText");
    expect(submitButton).not.toContain("setTimeout"); // بدون تأخیر مصنوعی
  });

  it("دکمه تأیید حذف (ConfirmActionForm) هم Loading واقعی دارد", () => {
    expect(confirmForm).toContain("SubmitButton");
    expect(confirmForm).toContain("در حال حذف");
    expect(confirmForm).toContain("requestSubmit");
    expect(confirmForm).toContain("window.confirm");
  });

  it("پوشش SubmitButton در همه صفحات عملیاتی", () => {
    const files: Array<[string, string]> = [
      ["سفارش‌ها (پرداخت/تخفیف/لغو)", "src/app/(app)/orders/page.tsx"],
      ["خرید (برگشت/ویرایش)", "src/app/(app)/purchases/page.tsx"],
      ["فرم خرید", "src/app/(app)/purchases/purchase-form.tsx"],
      ["اصلاح موجودی", "src/app/(app)/inventory/adjust-form.tsx"],
      ["ضایعات", "src/app/(app)/waste/waste-form.tsx"],
      ["ثبت هزینه", "src/app/(app)/expenses/expense-form.tsx"],
      ["ویرایش/حذف هزینه", "src/app/(app)/expenses/page.tsx"],
      ["محصولات", "src/app/(app)/products/page.tsx"],
      ["رسپی‌ها", "src/app/(app)/recipes/page.tsx"],
      ["مواد اولیه", "src/app/(app)/ingredients/page.tsx"],
      ["دسته‌بندی‌ها", "src/app/(app)/categories/page.tsx"],
      ["پشتیبان‌گیری", "src/app/(app)/backups/page.tsx"],
      ["کاربران", "src/app/(app)/users/users-content.tsx"],
      ["تنظیمات (روش پرداخت)", "src/app/(app)/settings/settings-content.tsx"],
    ];
    for (const [label, file] of files) {
      expect(read(file), label).toContain("SubmitButton");
    }
  });

  it("فرم‌های client با useActionState از قبل pending واقعی دارند", () => {
    for (const file of [
      "src/app/(app)/users/create-user-form.tsx",
      "src/app/(app)/settings/settings-form.tsx",
      "src/app/(app)/settings/payment-method-form.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("useActionState");
      expect(source, file).toContain("pending");
      expect(source, file).toContain("disabled={");
    }
  });

  it("عملیات‌های حساس: POS و ثبت سفارش guardهای موجود را حفظ کرده‌اند", () => {
    const orderForm = read("src/app/(app)/orders/order-form.tsx");
    const purchaseForm = read("src/app/(app)/purchases/purchase-form.tsx");
    // POS: جلوگیری از کلیک دوباره + متن در حال ثبت (idempotency سمت سرور دست‌نخورده)
    expect(orderForm).toMatch(/disabled=\{pending/);
    expect(orderForm).toContain("در حال ثبت سفارش");
    expect(orderForm).toContain("submittingRef");
    // فرم خرید: دکمه فقط هنگام اجرای واقعی اکشن غیرفعال می‌شود
    expect(purchaseForm).toContain("formRef.current?.requestSubmit()");
    expect(purchaseForm).toContain("quickSaving");
    // اطلاعات فرم بعد از خطا حفظ می‌شود
    expect(purchaseForm).toContain("tak.purchase.draft");
  });
});
