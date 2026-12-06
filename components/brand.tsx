import Link from "next/link";

// The Dynasty Labs mark, copied from Polaris (components/logo.tsx). Never redraw or recolor it; it takes the text color.
const MARK =
  "M47.97 0L0.4 23.21L12.06 28.9L30.37 21.15L30.37 29.01L20.68 33.11L47.97 46.42ZM50.96 46.42L98.53 23.21L86.88 17.52L68.56 25.27L68.56 17.41L78.25 13.32L50.96 0ZM0 42.68L49.47 66.82L98.94 42.68L82.59 34.7L76.99 37.44L87.74 42.68L49.47 61.36L11.19 42.68L21.94 37.44L16.35 34.7ZM0 60.09L49.47 84.23L98.94 60.09L82.59 52.12L76.99 54.85L87.74 60.09L49.47 78.77L11.19 60.09L21.94 54.85L16.35 52.12Z";

export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 98.94 84.23" height={size} width={(size * 98.94) / 84.23} fill="currentColor" aria-hidden className="shrink-0">
      <path d={MARK} />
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
