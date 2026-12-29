<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## UI قراردادها (shadcn)

- همهٔ پرایمتیوهای UI از `@/components/ui` (shadcn + لایهٔ اپ) استفاده می‌شوند؛ استایل دستیِ `bg-primary …`/`inputCls`/`btnPrimary` در صفحات ممنوع است.
- دکمه: `<Button>` (variants: default/outline/secondary/ghost/destructive/link)، دکمهٔ ارسال فرم: `<SubmitButton>` (با `useFormStatus`)، حذف با تأیید: `<ConfirmActionForm>`.
- ورودی‌ها: `<Input>`/`<Textarea>`/`<NativeSelect>`/`<Checkbox>` + `<Field>`/`<Label>`؛ فیلتر فرم‌های GET هم از همین‌ها استفاده می‌کنند.
- پیام خطای فرم: `<FormError message={state.error}>`؛ feedback موفقیت/خطا فقط با `useActionToast` (sonner) — بنر `?status=` و رکوردهای MESSAGES ممنوع.
- شکل برگشتی همهٔ Server Action های فرم: `ActionState` از `@/lib/action-state` با امضای `(prev, formData)`؛ گارد دسترسی: `requireAdminAction`/`requireStaffOrAdminAction` از `@/lib/auth/action-guards`.
- RTL: فقط کلاس‌های منطقی (`ps-/pe-/start-/end-`)؛ هرگز left/right.
- کامپوننت‌های اپ: `KpiCard`، `EmptyState`، `SuspenseLoader`، `ChipGroup`/`ChipLink`، `KeyValueRow`/`MiniRow`.
