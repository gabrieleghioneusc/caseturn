"use client";

import { ArrowRight, Mic, Shuffle, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { remember } from "./past-cases";
import { useDictation } from "./voice";

export function StartCase({ industries }: { industries: string[] }) {
  const router = useRouter();
  const [pick, setPick] = useState<string>("");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const dict = useDictation();
  // While dictating, the words go into the box live; what was typed before stays in front.
  const [before, setBefore] = useState("");
  useEffect(() => {
    if (dict.listening) setCustom([before, dict.heard].filter(Boolean).join(" ").slice(0, 300));
  }, [dict.heard, dict.listening, before]);
  const toggleMic = () => {
    if (dict.listening) return dict.stop();
    setBefore(custom.trim());
    setPick("");
    dict.start();
  };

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
    remember(j.id);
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
      </div>

      <div className={`mt-4 flex items-start gap-2 border transition-colors ${custom.trim() || dict.listening ? "border-fg" : "border-line-strong focus-within:border-fg"}`}>
        <textarea
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), !busy && start());
          }}
          placeholder={dict.listening ? "Listening…" : "Or describe your own case: an industry, a company type, a news story…"}
          maxLength={300}
          rows={2}
          className="min-h-16 flex-1 resize-none bg-transparent px-3 py-2.5 text-[14px] leading-relaxed outline-none placeholder:text-faint"
        />
        {dict.supported && (
          <button
            type="button"
            onClick={toggleMic}
            aria-label={dict.listening ? "Stop dictating" : "Describe it out loud"}
            className={`m-2 grid size-9 shrink-0 place-items-center rounded-full transition-colors ${dict.listening ? "bg-pastel-red text-fg" : "text-muted hover:bg-panel-2 hover:text-fg"}`}
          >
            {dict.listening ? <Square size={12} fill="currentColor" /> : <Mic size={16} />}
          </button>
        )}
      </div>

      <div className="mt-8 flex items-center gap-4">
        <button
          onClick={() => (dict.stop(), start())}
          disabled={busy}
          className="inline-flex h-11 items-center gap-2 bg-accent px-5 text-[14px] font-medium text-on-accent transition-opacity hover:opacity-85 disabled:opacity-50"
        >
          {busy ? "Starting…" : custom.trim() ? "Build this case" : "Start a profitability case"}
          <ArrowRight size={16} />
        </button>
        {error && <span className="text-[13px] text-muted">{error}</span>}
      </div>
    </div>
  );
}
