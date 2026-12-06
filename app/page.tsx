import Link from "next/link";
import { Header, Label } from "@/components/brand";
import { StartCase } from "@/components/start-case";
import { INDUSTRIES } from "@/lib/case";
import { listSessions } from "@/lib/store";
import { when } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Home() {
  const sessions = (await listSessions()).filter((s) => s.stage !== "failed" && s.packet);
  return (
    <>
      <Header />
      <main className="bg-dots min-h-[calc(100vh-56px)]">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:px-8 lg:py-24">
          <section>
            <h1 className="text-fade max-w-xl font-logo text-[40px] font-light leading-[1.08] tracking-[-0.025em] sm:text-[52px]">
              Practice a case interview out loud.
            </h1>
            <StartCase industries={INDUSTRIES} />
          </section>

          {sessions.length > 0 && (
            <section className="lg:pt-3">
              <Label className="mb-3">Past cases</Label>
              <ul className="border-t border-line">
                {sessions.slice(0, 12).map((s) => (
                  <li key={s.id}>
                    <Link href={`/s/${s.id}`} className="flex items-baseline gap-3 border-b border-line py-3 transition-colors hover:bg-panel-2">
                      <span className="min-w-0 flex-1 truncate">{s.packet!.title}</span>
                      {s.debrief ? (
                        <span className="font-mono text-[12px] tabular text-muted">
                          {Math.round(((s.debrief.scores.structure + s.debrief.scores.math + s.debrief.scores.insight) / 3) * 10) / 10}/5
                        </span>
                      ) : (
                        <span className="font-mono text-[12px] text-faint">{s.ended ? "ended" : "open"}</span>
                      )}
                      <span className="w-16 text-right font-mono text-[12px] text-faint">{when(s.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
