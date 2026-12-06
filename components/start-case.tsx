"use client";

import { ArrowRight, Shuffle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function StartCase({ industries }: { industries: string[] }) {
  const router = useRouter();
  const [pick, setPick] = useState<string>("");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const industry = custom.trim() || pick;

  async function start() {
    setBusy(true);
    setError("");
    const mode = new URLSearchParams(location.search).get("mode");
    const r = await fetch("/api/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ industry, mode }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setBusy(false);
      setError(j.error || "Couldn't start a case.");
      return;
    }
    router.push(`/s/${j.id}`);
  }

  const chip = (active: boolean) =>
    `h-8 border px-3 text-[13px] transition-colors ${active ? "border-fg bg-fg text-bg" : "border-line-strong text-muted hover:border-fg hover:text-fg"}`;

  return (
    <div className="mt-10 max-w-xl">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${chip(!industry)} inline-flex items-center gap-1.5`} onClick={() => (setPick(""), setCustom(""))}>
          <Shuffle size={13} strokeWidth={2} /> Surprise me
        </button>
        {industries.map((i) => (
          <button key={i} type="button" className={chip(!custom.trim() && pick === i)} onClick={() => (setPick(i), setCustom(""))}>
            {i}
          </button>
        ))}
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !busy && start()}
          placeholder="Other industry"
          maxLength={60}
          className={`h-8 w-40 border bg-transparent px-3 text-[13px] outline-none placeholder:text-faint ${custom.trim() ? "border-fg" : "border-line-strong focus:border-fg"}`}
        />
      </div>

      <div className="mt-8 flex items-center gap-4">
        <button
          onClick={start}
          disabled={busy}
          className="inline-flex h-11 items-center gap-2 bg-accent px-5 text-[14px] font-medium text-on-accent transition-opacity hover:opacity-85 disabled:opacity-50"
        >
          {busy ? "Starting…" : "Start a profitability case"}
          <ArrowRight size={16} />
        </button>
        {error && <span className="text-[13px] text-muted">{error}</span>}
      </div>
    </div>
  );
}
