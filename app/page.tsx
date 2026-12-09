import { BrandMark } from "@/components/brand/brand-mark";
import { Hero } from "@/components/landing/hero";
import { ClosingCta, HowItWorksSection, SecuritySection } from "@/components/landing/sections";

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 sm:px-8">
          <BrandMark light />
          <a
            href="/rules"
            className="rounded-control border border-white/20 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10"
          >
            Start Quiz
          </a>
        </div>
      </header>

      <main id="main">
        <Hero />
        <SecuritySection />
        <HowItWorksSection />
        <ClosingCta />
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="font-medium text-primary-deep">Pakistani Culture Quiz</p>
          <p>Server-verified scoring · 15-minute timed attempt · No account required</p>
        </div>
      </footer>
    </div>
  );
}
