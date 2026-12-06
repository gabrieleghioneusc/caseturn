import Link from "next/link";

/** CaseTurn's mark: two offset bars, one turn each side of a conversation. Same drawing as app/icon.svg. */
export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" height={size} width={size} aria-hidden className="shrink-0">
      <rect width="32" height="32" fill="currentColor" />
      <rect x="6" y="9" width="14" height="5" fill="var(--bg)" />
      <rect x="12" y="18" width="14" height="5" fill="var(--bg)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <Mark />
      <span className="font-logo text-[17px] font-normal tracking-[-0.01em]">CaseTurn</span>
    </Link>
  );
}

export function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
      <div className="flex h-14 items-center gap-4 px-5 lg:px-8">
        <Wordmark />
        {children}
      </div>
    </header>
  );
}

/** Small mono label, the brand's way of naming things. */
export function Label({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`font-mono text-[11px] uppercase tracking-[0.08em] text-faint ${className}`}>{children}</div>;
}
