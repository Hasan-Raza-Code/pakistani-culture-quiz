import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface/90">
        <div className="mx-auto flex max-w-6xl items-center px-6 py-4 sm:px-8">
          <BrandMark />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-6 py-20 text-center sm:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">Not found</p>
        <h1 className="mt-3 font-display text-4xl font-semibold text-primary-deep">This page isn&apos;t available</h1>
        <p className="mt-4 text-sm leading-7 text-ink-muted">
          The page may not exist, or this quiz result may belong to a different session.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Button asChild>
            <Link href="/">Go home</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/rules">Start a quiz</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
