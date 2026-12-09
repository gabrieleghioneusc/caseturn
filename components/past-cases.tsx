"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { when } from "@/lib/format";
import { Label } from "./brand";

/** Cases are listed per browser: their ids live in localStorage, nothing is tied to an account. Opening a case's link
 *  adds it here too. */
const KEY = "caseturn.mine";

function mine(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function remember(id: string) {
  try {
    const ids = [id, ...mine().filter((x) => x !== id)].slice(0, 30);
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {}
}

type Past = { id: string; title: string; createdAt: string; ended: boolean; score: number | null };

export function PastCases() {
  const [cases, setCases] = useState<Past[]>([]);
  useEffect(() => {
    const ids = mine();
    if (!ids.length) return;
    fetch(`/api/sessions?ids=${ids.join(",")}`)
      .then((r) => r.json())
      .then((j) => setCases(j.cases ?? []))
      .catch(() => {});
  }, []);
  if (!cases.length) return null;
  return (
    <section className="lg:pt-3">
      <Label className="mb-3">Past cases</Label>
      <ul className="border-t border-line">
        {cases.slice(0, 12).map((s) => (
          <li key={s.id}>
            <Link href={`/s/${s.id}`} className="flex items-baseline gap-3 border-b border-line py-3 transition-colors hover:bg-panel-2">
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              {s.score !== null ? (
                <span className="font-mono text-[12px] tabular text-muted">{s.score}/5</span>
              ) : (
                <span className="font-mono text-[12px] text-faint">{s.ended ? "ended" : "open"}</span>
              )}
              <span className="w-16 text-right font-mono text-[12px] text-faint">{when(s.createdAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
