import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * JSON records by kind and id. With SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set (the deployed app) they live in
 * the Supabase `records` table; otherwise in .data/<kind>/<id>.json on this computer.
 */

let client: SupabaseClient | null = null;
function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return (client ??= createClient(url, key, { auth: { persistSession: false } }));
}

const safe = (s: string) => s.replace(/[^a-z0-9-]/gi, "");
const dir = (kind: string) => path.join(process.cwd(), ".data", safe(kind));

export async function getRecord<T>(kind: string, id: string): Promise<T | null> {
  const d = db();
  if (d) {
    const { data, error } = await d.from("records").select("data").eq("kind", kind).eq("id", id).maybeSingle();
    if (error) throw new Error(`Database read failed: ${error.message}`);
    return (data?.data as T) ?? null;
  }
  try {
    return JSON.parse(await readFile(path.join(dir(kind), `${safe(id)}.json`), "utf8"));
  } catch {
    return null;
  }
}

export async function putRecord(kind: string, id: string, data: unknown) {
  const d = db();
  if (d) {
    const { error } = await d.from("records").upsert({ kind, id, data });
    if (error) throw new Error(`Database write failed: ${error.message}`);
    return;
  }
  await mkdir(dir(kind), { recursive: true });
  // Atomic: a crash mid-write never leaves half a file.
  const file = path.join(dir(kind), `${safe(id)}.json`);
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2));
  await rename(tmp, file);
}

/** Newest first. */
export async function listRecords<T>(kind: string, limit = 50): Promise<T[]> {
  const d = db();
  if (d) {
    const { data, error } = await d.from("records").select("data").eq("kind", kind).order("created_at", { ascending: false }).limit(limit);
    if (error) throw new Error(`Database read failed: ${error.message}`);
    return (data ?? []).map((r) => r.data as T);
  }
  try {
    const names = (await readdir(dir(kind))).filter((n) => n.endsWith(".json"));
    const all = await Promise.all(names.map((n) => getRecord<T>(kind, n.slice(0, -5))));
    return all.filter((x): x is NonNullable<typeof x> => !!x) as T[];
  } catch {
    return [];
  }
}
