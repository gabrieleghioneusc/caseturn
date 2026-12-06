import Link from "next/link";
import { notFound } from "next/navigation";
import { Header, Label } from "@/components/brand";
import { getSession } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trace" };

/** Everything that happened in a session: the fixed case, then every model call and check, in order. */
export default async function Trace({ params }: { params: Promise<{ id: string }> }) {
  const s = await getSession((await params).id);
  if (!s) notFound();
  const ms = s.trace.reduce((a, e) => a + (e.ms ?? 0), 0);
  return (
    <>
      <Header>
        <span className="h-4 w-px bg-line-strong" />
        <Link href={`/s/${s.id}`} className="truncate text-muted hover:text-fg">
          {s.packet?.title ?? s.industry}
        </Link>
      </Header>
      <main className="mx-auto max-w-5xl px-5 py-8 lg:px-8">
        <div className="flex flex-wrap gap-x-8 gap-y-2 font-mono text-[12px] text-muted">
          <span>session {s.id}</span>
          <span>context {s.contextMode}</span>
          <span>{s.trace.length} events</span>
          <span>{(ms / 1000).toFixed(1)}s in model calls</span>
          <span>revealed {s.revealed.join(", ") || "none"}</span>
          <span>hints {s.hintsUsed}</span>
        </div>

        {s.packet && (
          <details className="mt-6 border border-line">
            <summary className="cursor-pointer px-3 py-2 hover:bg-panel-2">Case packet</summary>
            <pre className="overflow-x-auto border-t border-line p-3 font-mono text-[12px] leading-relaxed">{JSON.stringify(s.packet, null, 2)}</pre>
          </details>
        )}

        <ol className="mt-6 border-t border-line">
          {s.trace.map((e, i) => (
            <li key={i} className="border-b border-line">
              <details>
                <summary className="flex cursor-pointer items-center gap-3 py-2 hover:bg-panel-2">
                  <span className={`size-2 shrink-0 rounded-full ${e.ok ? "bg-pastel-green" : "bg-pastel-red"}`} />
                  <span className="w-32 font-mono text-[12px]">{e.stage}</span>
                  <span className="min-w-0 flex-1 truncate text-muted">{summary(e)}</span>
                  <span className="font-mono text-[12px] text-faint">{e.ms ? `${(e.ms / 1000).toFixed(1)}s` : ""}</span>
                  <span className="w-16 text-right font-mono text-[12px] text-faint">{new Date(e.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}</span>
                </summary>
                <div className="space-y-3 pb-4 pl-5">
                  {e.error && <Block label="Error" value={e.error} />}
                  {e.tools?.length ? <Block label="Tool calls" value={e.tools} /> : null}
                  {e.output !== undefined && <Block label="Output" value={e.output} />}
                  {e.input !== undefined && <Block label="Input" value={e.input} />}
                  {e.usage !== undefined && <Block label="Usage" value={e.usage} />}
                </div>
              </details>
            </li>
          ))}
        </ol>
      </main>
    </>
  );
}

function summary(e: { output?: unknown; tools?: { name: string }[]; error?: string }) {
  if (e.error) return e.error;
  const tools = e.tools?.map((t) => t.name).join(", ");
  const o = e.output as Record<string, unknown> | string | undefined;
  if (typeof o === "string") return `${tools ? `[${tools}] ` : ""}${o}`;
  if (o && Array.isArray(o.errors)) return o.errors.length ? o.errors.join(" · ") : "all checks passed";
  if (o && Array.isArray(o.unsupported)) return o.unsupported.length ? `unsupported numbers: ${o.unsupported.join(", ")}` : "all numbers grounded";
  if (o && "title" in o) return String(o.title);
  if (o && "summary" in o) return String(o.summary);
  return tools ?? "";
}

function Block({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <Label className="mb-1">{label}</Label>
      <pre className="max-h-[28rem] overflow-auto bg-panel-2 p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
        {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}
