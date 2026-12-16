"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import { BACKUP_TABLES } from "@/lib/data/csv";
import { isUuid } from "@/lib/format/parse";
import { parseBackupJson, type BackupPayload } from "@/lib/data/backup";
import { getAdminClient } from "@/lib/supabase/admin";
import { APP_VERSION } from "@/lib/version";

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  return user;
}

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

function fail(msg: string): never {
  redirect("/backups?error=" + encodeURIComponent(msg.slice(0, 200)));
}

export async function createBackupAction(): Promise<void> {
  const user = await requireAdmin();
  const db = getAdminClient();
  const data: Record<string, Array<Record<string, unknown>>> = {};
  const counts: Record<string, number> = {};
  for (const table of BACKUP_TABLES) {
    const { rows, error } = await fetchAllRows(db, table);
    if (error) fail(`خواندن جدول ${table} ناموفق بود: ${error}`);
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
  if (uploaded.error) fail(`ذخیره فایل پشتیبان ناموفق بود: ${uploaded.error.message}`);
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
    fail("ثبت متادیتای پشتیبان ناموفق بود.");
  }
  await logAudit({ action: "create", entityType: "backup", after: { file: fileName, size, rows: counts } });
  revalidatePath("/backups");
  redirect("/backups?status=created");
}

export async function verifyBackupAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) fail("شناسه نامعتبر است.");
  const db = getAdminClient();
  const { data: row } = await db.from("backups").select("id, file_path, checksum").eq("id", id).maybeSingle();
  if (!row) fail("پشتیبان یافت نشد.");
  const downloaded = await db.storage.from("backups").download(row.file_path);
  if (downloaded.error || !downloaded.data) {
    await db.from("backups").update({ status: "corrupt" }).eq("id", id);
    fail("فایل پشتیبان در فضای ذخیره‌سازی یافت نشد یا خوانده نشد.");
  }
  const text = await downloaded.data.text();
  const parsed = parseBackupJson(text);
  const hash = createHash("sha256").update(text).digest("hex");
  const ok = Boolean(parsed) && (!row.checksum || hash === row.checksum);
  await db.from("backups").update({ status: ok ? "ok" : "corrupt" }).eq("id", id);
  revalidatePath("/backups");
  redirect(`/backups?status=${ok ? "verified" : "corrupt"}`);
}

export async function deleteBackupAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) fail("شناسه نامعتبر است.");
  const db = getAdminClient();
  const { data: row } = await db.from("backups").select("id, file_path, status").eq("id", id).maybeSingle();
  if (!row) fail("پشتیبان یافت نشد.");
  // محافظت: آخرین پشتیبان سالم هرگز حذف نمی‌شود
  if (row.status === "ok") {
    const { count } = await db.from("backups").select("id", { count: "exact", head: true }).eq("status", "ok");
    if ((count ?? 0) <= 1) fail("آخرین پشتیبان سالم قابل حذف نیست؛ ابتدا یک پشتیبان جدید بسازید.");
  }
  const removed = await db.storage.from("backups").remove([row.file_path]);
  if (removed.error) fail("حذف فایل از فضای ذخیره‌سازی ناموفق بود.");
  const { error } = await db.from("backups").delete().eq("id", id);
  if (error) fail("حذف رکورد پشتیبان ناموفق بود.");
  await logAudit({ action: "delete", entityType: "backup", entityId: id, before: { file: row.file_path } });
  revalidatePath("/backups");
  redirect("/backups?status=deleted");
}
