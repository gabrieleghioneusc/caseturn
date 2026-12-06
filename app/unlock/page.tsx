"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Mark } from "@/components/brand";

export default function Unlock() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await fetch("/api/unlock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passcode: code }) });
    if (r.ok) {
      const next = new URLSearchParams(location.search).get("next") || "/";
      location.href = next.startsWith("/") && !next.startsWith("//") ? next : "/";
      return;
    }
    setBusy(false);
    setError("Wrong passcode.");
  }

  return (
    <main className="bg-dots grid min-h-screen place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-xs">
        <div className="mb-8 flex items-center gap-2.5">
          <Mark />
          <span className="font-logo text-[17px]">CaseTurn</span>
        </div>
        <div className="flex">
          <input
            autoFocus
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Passcode"
            className="h-11 min-w-0 flex-1 border border-line-strong bg-transparent px-3 outline-none placeholder:text-faint focus:border-fg"
          />
          <button disabled={!code || busy} aria-label="Enter" className="grid size-11 place-items-center bg-accent text-on-accent hover:opacity-85 disabled:opacity-50">
            <ArrowRight size={16} />
          </button>
        </div>
        {error && <p className="mt-2 text-[13px] text-muted">{error}</p>}
      </form>
    </main>
  );
}
