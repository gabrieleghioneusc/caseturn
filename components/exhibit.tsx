import type { Exhibit } from "@/lib/case";
import { num } from "@/lib/format";

export function ExhibitTable({ e }: { e: Exhibit }) {
  return (
    <figure className="animate-rise border border-line">
      <figcaption className="flex items-baseline gap-2 border-b border-line px-3 py-2">
        <span className="font-mono text-[11px] text-faint">{e.id}</span>
        <span className="font-medium">{e.title}</span>
        <span className="ml-auto font-mono text-[11px] text-faint">{e.unit}</span>
      </figcaption>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-faint">
              <th className="px-3 py-1.5 text-left font-normal" />
              {e.columns.map((c) => (
                <th key={c} className="px-3 py-1.5 text-right font-mono text-[11px] font-normal">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {e.rows.map((r) => (
              <tr key={r.label} className="border-t border-line">
                <td className="px-3 py-1.5 text-muted">{r.label}</td>
                {r.values.map((v, i) => (
                  <td key={i} className="px-3 py-1.5 text-right font-mono tabular">
                    {num(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
