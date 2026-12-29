"use server";

/**
 * Server Actions پشتیبان‌گیری — فقط مدیر سیستم (requireAdminAction).
 * نتیجهٔ همهٔ اکشن‌ها `ActionState` است و feedback با toast نشان داده می‌شود.
 * محافظت‌های سرور دست‌نخورده می‌مانند: آخرین پشتیبان سالم هرگز حذف نمی‌شود و
 * همهٔ عملیات‌ها در audit log ثبت می‌شوند. فرم حذف بدون تأیید کلاینتی است.
 */

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { logAudit } from "@/lib/auth/audit";
import { BACKUP_TABLES } from "@/lib/data/csv";
import { isUuid } from "@/lib/format/parse";
import { parseBackupJson, type BackupPayload } from "@/lib/data/backup";
import { friendlyError } from "@/lib/errors";
import { getAdminClient } from "@/lib/supabase/admin";
import { APP_VERSION } from "@/lib/version";

async function fetchAllRows(
  db: ReturnType<typeof getAdminClient>,
  table: string,
): Promise<{ rows: Array<Record<string, unknown>>; error: string | null }> {
  const rows: Array<Record<string, unknown>> = [];
  const pageSize = 1000;
  for (let from = 0; from < 200000; from += pageSize) {
    const { data, error } = await db.from(table).select("*").range(from, from + pageSize - 1);
    if (error) return { rows, error: error.message };
    const batch = (data ?? []) as Array<Record<string, unknown>>;
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return { rows, error: null };
}

/** خطا به شکل ActionState برمی‌گردد (بدون ?error= در آدرس). */
function fail(message: string): ActionState {
  return actionError(message);
}

export async function createBackupAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  // این اکشن فرم داده‌ای ندارد؛ امضا برای سازگاری با الگوی ActionState است.
  void formData;
  const user = await requireAdminAction();
  const db = getAdminClient();
  const data: Record<string, Array<Record<string, unknown>>> = {};
  const counts: Record<string, number> = {};
  for (const table of BACKUP_TABLES) {
    const { rows, error } = await fetchAllRows(db, table);
    if (error) return fail(friendlyError(error, `خواندن جدول ${table} ناموفق بود.`));
    data[table] = rows;
    counts[table] = rows.length;
  }
  const payload: BackupPayload = {
    meta: { createdAt: new Date().toISOString(), appVersion: APP_VERSION, tables: counts },
    data,
  };
  const content = JSON.stringify(payload);
  const checksum = createHash("sha256").update(content).digest("hex");
  const fileName = `backups/backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  const uploaded = await db.storage.from("backups").upload(fileName, content, {
    contentType: "application/json",
    upsert: false,
  });
  if (uploaded.error) {
    return fail(friendlyError(uploaded.error.message, "ذخیره فایل پشتیبان ناموفق بود."));
  }
  const size = Buffer.byteLength(content, "utf8");
  const { error } = await db.from("backups").insert({
    file_path: fileName,
    format: "json",
    size_bytes: size,
    row_counts: counts,
    status: "ok",
    checksum,
    app_version: APP_VERSION,
    created_by: user.id,
    note: "پشتیبان دستی کامل",
  });
  if (error) {
    await db.storage.from("backups").remove([fileName]);
    return fail("ثبت متادیتای پشتیبان ناموفق بود.");
  }
  await logAudit({ action: "create", entityType: "backup", after: { file: fileName, size, rows: counts } });
  revalidatePath("/backups");
  return actionSuccess("پشتیبان جدید ساخته شد و در فضای ذخیره‌سازی قرار گرفت.");
}

export async function verifyBackupAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) return fail("شناسه نامعتبر است.");
  const db = getAdminClient();
  const { data: row } = await db.from("backups").select("id, file_path, checksum").eq("id", id).maybeSingle();
  if (!row) return fail("پشتیبان یافت نشد.");
  const downloaded = await db.storage.from("backups").download(row.file_path);
  if (downloaded.error || !downloaded.data) {
    await db.from("backups").update({ status: "corrupt" }).eq("id", id);
    return fail("فایل پشتیبان در فضای ذخیره‌سازی یافت نشد یا خوانده نشد.");
  }
  const text = await downloaded.data.text();
  const parsed = parseBackupJson(text);
  const hash = createHash("sha256").update(text).digest("hex");
  const ok = Boolean(parsed) && (!row.checksum || hash === row.checksum);
  await db.from("backups").update({ status: ok ? "ok" : "corrupt" }).eq("id", id);
  revalidatePath("/backups");
  return ok
    ? actionSuccess("اعتبارسنجی فایل پشتیبان موفق بود.")
    : fail("فایل پشتیبان معتبر نیست یا با چک‌سام مطابقت ندارد.");
}

export async function deleteBackupAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) return fail("شناسه نامعتبر است.");
  const db = getAdminClient();
  const { data: row } = await db.from("backups").select("id, file_path, status").eq("id", id).maybeSingle();
  if (!row) return fail("پشتیبان یافت نشد.");
  // محافظت: آخرین پشتیبان سالم هرگز حذف نمی‌شود
  if (row.status === "ok") {
    const { count } = await db.from("backups").select("id", { count: "exact", head: true }).eq("status", "ok");
    if ((count ?? 0) <= 1) {
      return fail("آخرین پشتیبان سالم قابل حذف نیست؛ ابتدا یک پشتیبان جدید بسازید.");
    }
  }
  const removed = await db.storage.from("backups").remove([row.file_path]);
  if (removed.error) return fail("حذف فایل از فضای ذخیره‌سازی ناموفق بود.");
  const { error } = await db.from("backups").delete().eq("id", id);
  if (error) return fail("حذف رکورد پشتیبان ناموفق بود.");
  await logAudit({ action: "delete", entityType: "backup", entityId: id, before: { file: row.file_path } });
  revalidatePath("/backups");
  return actionSuccess("پشتیبان حذف شد.");
}
