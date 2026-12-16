/**
 * ثبت تاریخچه ممیزی (Audit Log) — فقط سمت سرور.
 *
 * از تابع SQL به نام log_audit استفاده می‌کند که actor را همیشه از روی
 * auth.uid() کاربر جاری می‌گذارد (قابل جعل نیست). خطای ثبت ممیزی نباید
 * جریان اصلی کاربر را متوقف کند، پس best-effort است.
 */

import "server-only";
import { isSupabaseConfigured } from "@/lib/env";
import { getServerClient } from "@/lib/supabase/server";

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

export async function logAudit(entry: AuditEntry): Promise<void> {
  if (!isSupabaseConfigured) return;

  try {
    const supabase = await getServerClient();
    await supabase.rpc("log_audit", {
      p_action: entry.action,
      p_entity_type: entry.entityType,
      p_entity_id: entry.entityId ?? null,
      p_before: entry.before ?? null,
      p_after: entry.after ?? null,
    });
  } catch (error) {
    console.error(
      "logAudit failed:",
      error instanceof Error ? error.message : "unknown error",
    );
  }
}
