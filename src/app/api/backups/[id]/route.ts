import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { csvWithBom, isBackupTable } from "@/lib/data/csv";
import { parseBackupJson } from "@/lib/data/backup";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * دانلود پشتیبان: JSON کامل یا CSV یک جدول (سازگار با اکسل فارسی).
 * فقط مدیر سیستم؛ فایل از فضای ذخیره‌سازی خصوصی Supabase خوانده می‌شود.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await ctx.params;
  const db = getAdminClient();
  const { data: row } = await db.from("backups").select("file_path, format").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });

  const downloaded = await db.storage.from("backups").download(row.file_path);
  if (downloaded.error || !downloaded.data) {
    return NextResponse.json({ error: "file missing" }, { status: 404 });
  }
  const text = await downloaded.data.text();
  const format = request.nextUrl.searchParams.get("format") ?? "json";

  if (format === "csv") {
    const table = request.nextUrl.searchParams.get("table") ?? "";
    if (!isBackupTable(table)) return NextResponse.json({ error: "invalid table" }, { status: 400 });
    const payload = parseBackupJson(text);
    if (!payload) return NextResponse.json({ error: "corrupt backup" }, { status: 422 });
    const rows = payload.data[table] ?? [];
    const csv = csvWithBom(rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${table}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return new NextResponse(text, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="backup-${id}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
