import type { Debrief } from "@/lib/debrief";
import { num } from "@/lib/format";
import { Label } from "./brand";

export function DebriefView({ d }: { d: Debrief }) {
  const scores = [
    ["Structure", d.scores.structure],
    ["Math", d.scores.math],
    ["Insight", d.scores.insight],
  ] as const;
  return (
    <div className="animate-rise space-y-10">
      <div>
        <Label>Debrief</Label>
        <p className="mt-2 font-logo text-[22px] font-light leading-snug tracking-[-0.01em]">{d.summary}</p>
        <div className="mt-6 grid grid-cols-3 border-y border-line">
          {scores.map(([k, v]) => (
            <div key={k} className="border-line py-3 [&+&]:border-l [&+&]:pl-4">
              <Label>{k}</Label>
              <div className="mt-1 font-mono text-[26px] tabular">
                {v}
                <span className="text-[14px] text-faint">/5</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <Label className="mb-2">The math</Label>
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left font-mono text-[11px] text-faint">
              <th className="py-1.5 font-normal">Step</th>
              <th className="py-1.5 text-right font-normal">Answer</th>
              <th className="py-1.5 text-right font-normal">You</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody>
            {d.steps.map((st) => (
              <tr key={st.step} className="border-t border-line align-top">
                <td className="py-2 pr-3">
                  {st.label}
                  <div className="font-mono text-[11px] text-faint">{st.formula}</div>
                </td>
                <td className="whitespace-nowrap py-2 text-right font-mono tabular">
                  {num(st.expected)} <span className="text-faint">{st.unit}</span>
                </td>
                <td className="py-2 text-right font-mono tabular text-muted">{num(st.value)}</td>
                <td className="py-2 pl-2">
                  <span
                    title={st.correct === null ? "Not worked out" : st.correct ? "Right" : "Off"}
                    className={`mt-1.5 block size-2 rounded-full ${st.correct === null ? "bg-line-strong" : st.correct ? "bg-pastel-green" : "bg-pastel-red"}`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-8 sm:grid-cols-2">
        <div>
          <Label className="mb-2">What worked</Label>
          <ul className="space-y-4">
            {d.strengths.map((x, i) => (
              <li key={i}>
                <p>{x.point}</p>
                {x.quote && <p className="mt-1 border-l-2 border-pastel-green pl-2 text-muted">“{x.quote}”</p>}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <Label className="mb-2">To work on</Label>
          <ul className="space-y-4">
            {d.improvements.map((x, i) => (
              <li key={i}>
                <p>{x.point}</p>
                {x.quote && <p className="mt-1 border-l-2 border-pastel-orange pl-2 text-muted">“{x.quote}”</p>}
                <p className="mt-1 text-muted">{x.better}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
