import { ShieldCheck } from "lucide-react";
import Link from "next/link";

export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-3">
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
          light
            ? "border-accent/40 bg-white/10 text-accent"
            : "border-primary/15 bg-primary text-accent"
        }`}
      >
        <ShieldCheck className="h-5 w-5" />
      </span>
      <span className="leading-none">
        <span
          className={`block font-display text-lg font-semibold ${light ? "text-white" : "text-primary-deep"}`}
        >
          Pakistani Culture
        </span>
        <span
          className={`mt-1 block text-[11px] font-semibold uppercase tracking-[0.22em] ${
            light ? "text-accent-soft" : "text-ink-muted"
          }`}
        >
          Knowledge Quiz
        </span>
      </span>
    </Link>
  );
}
