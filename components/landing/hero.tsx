import Link from "next/link";
import { ArrowRight, BookOpen, Clock3, Shield, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeritagePattern } from "@/components/brand/heritage-pattern";

const stats = [
  { label: "Questions", value: "20", icon: BookOpen },
  { label: "Minutes", value: "15", icon: Clock3 },
  { label: "Total marks", value: "100", icon: Star },
  { label: "Pass mark", value: "50", icon: Shield },
];

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-primary-deep text-white">
      <HeritagePattern className="absolute inset-0 h-full w-full text-accent opacity-[0.14]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(212,175,55,0.22),_transparent_45%),radial-gradient(ellipse_at_bottom_left,_rgba(16,92,70,0.9),_transparent_55%)]" />

      <div className="relative mx-auto grid max-w-6xl gap-12 px-6 py-16 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end lg:py-24">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-white/5 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-accent-soft">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Heritage · History · Culture
          </p>
          <h1 className="mt-6 max-w-3xl font-display text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
            Pakistani Culture <span className="text-accent">Quiz</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-white/78 sm:text-lg">
            Test your knowledge of Pakistan&apos;s history, food, traditions, famous places,
            languages, festivals and national symbols. Twenty questions. Fifteen minutes.
            A fair, secure challenge.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button asChild size="lg" variant="accent">
              <Link href="/rules">
                Start Quiz
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"
            >
              <Link href="#how-it-works">See how it works</Link>
            </Button>
          </div>

          <p className="mt-6 text-sm text-white/60">
            Score is calculated on the server. Your timer cannot be reset by refreshing.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-card border border-white/10 bg-white/6 p-5 backdrop-blur-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">
                    {stat.label}
                  </span>
                  <Icon className="h-4 w-4 text-accent" />
                </div>
                <p className="mt-4 font-display text-4xl font-semibold tabular text-white">
                  {stat.value}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="relative border-t border-white/10 bg-black/10">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-x-8 gap-y-2 px-6 py-4 text-sm text-white/70 sm:px-8">
          <span>20 multiple-choice questions</span>
          <span className="text-accent/60">•</span>
          <span>5 marks each</span>
          <span className="text-accent/60">•</span>
          <span>One attempt at a time</span>
          <span className="text-accent/60">•</span>
          <span>Results shown after submission</span>
        </div>
      </div>
    </section>
  );
}
