import { BrandMark } from "@/components/brand/brand-mark";
import { StartPanel } from "@/components/rules/start-panel";

export const metadata = {
  title: "Rules",
};

export default function RulesPage() {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4 sm:px-8">
          <BrandMark />
          <p className="text-sm text-ink-muted">15 minutes · 20 questions</p>
        </div>
      </header>
      <main id="main" className="px-6 py-10 sm:px-8 sm:py-14">
        <StartPanel />
      </main>
    </div>
  );
}
