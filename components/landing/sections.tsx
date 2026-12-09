import { ClipboardX, Eye, Maximize, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const securityNotes = [
  {
    icon: Eye,
    title: "Tab switching monitored",
    body: "Leaving the quiz tab is recorded. You get one warning before an attempt is invalidated.",
  },
  {
    icon: Maximize,
    title: "Fullscreen encouraged",
    body: "The quiz asks to enter fullscreen at the start. Exiting fullscreen is monitored the same way.",
  },
  {
    icon: ClipboardX,
    title: "Copy and paste disabled",
    body: "Copy, paste, cut and right-click are blocked during the quiz to protect fairness.",
  },
  {
    icon: ShieldCheck,
    title: "Server-verified scoring",
    body: "Answers, timing and your final score are checked on the server. Correct answers are never sent to the browser.",
  },
];

const steps = [
  {
    number: "01",
    title: "Read and accept the rules",
    body: "You’ll see the rules clearly before the timer starts.",
  },
  {
    number: "02",
    title: "Answer 20 questions",
    body: "One question at a time, with a live timer and progress tracker.",
  },
  {
    number: "03",
    title: "Get your score",
    body: "Submit when you’re ready, or let the timer submit automatically.",
  },
];

export function SecuritySection() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
          Fair play
        </p>
        <h2 className="mt-3 font-display text-3xl font-semibold text-primary-deep sm:text-4xl">
          Built for a fair attempt
        </h2>
        <p className="mt-4 text-base leading-7 text-ink-muted">
          The quiz uses practical browser protections and server-side checks. These measures
          deter cheating and keep scoring reliable, but no browser can make cheating
          impossible.
        </p>
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {securityNotes.map((note) => {
          const Icon = note.icon;
          return (
            <Card key={note.title} className="h-full">
              <CardContent className="p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/6 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-5 text-base font-semibold text-primary-deep">
                  {note.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-ink-muted">{note.body}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="border-y border-line bg-white/70"
    >
      <div className="mx-auto max-w-6xl px-6 py-16 sm:px-8 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
            How it works
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold text-primary-deep sm:text-4xl">
            Simple, focused, timed
          </h2>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {steps.map((step) => (
            <div key={step.number} className="relative rounded-card border border-line bg-surface p-6">
              <span className="font-display text-3xl font-semibold text-accent/70">
                {step.number}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-primary-deep">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-muted">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ClosingCta() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:px-8 sm:py-20">
      <div className="relative overflow-hidden rounded-[1.5rem] bg-primary-deep px-6 py-10 text-white sm:px-10">
        <div className="absolute right-0 top-0 h-48 w-48 rounded-full bg-accent/15 blur-3xl" />
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent-soft">
          Ready when you are
        </p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-semibold sm:text-4xl">
          Celebrate what you know about Pakistan.
        </h2>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-white/75">
          20 questions across history, food, culture, famous places, languages, festivals and
          national symbols. Your result is shown as soon as you submit.
        </p>
        <a
          href="/rules"
          className="mt-7 inline-flex h-12 items-center justify-center rounded-control bg-accent px-7 text-base font-semibold text-primary-deep transition-colors hover:bg-[#c79f2e]"
        >
          Start the quiz
        </a>
      </div>
    </section>
  );
}
