import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock3, RotateCcw, ShieldAlert, Trophy, XCircle } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/db";
import { readSessionIdentity, tokensMatch } from "@/lib/auth/session";
import { getResultPayload } from "@/lib/quiz/result-service";
import { ensureFinalized } from "@/lib/quiz/finalize";
import { formatSeconds } from "@/lib/utils";

export const metadata = {
  title: "Result",
};

type Props = {
  params: Promise<{ id: string }>;
};

function StatusBlock({
  status,
  passed,
}: {
  status: string;
  passed: boolean;
}) {
  if (status === "INVALIDATED") {
    return {
      icon: ShieldAlert,
      tone: "border-danger/20 bg-danger-soft text-danger",
      title: "Attempt invalidated",
      message:
        "This attempt was invalidated because of repeated security violations. The score for an invalidated attempt is 0.",
    };
  }
  if (status === "EXPIRED") {
    return {
      icon: Clock3,
      tone: "border-warning/25 bg-warning-soft text-warning",
      title: "Time expired",
      message:
        "Your time ran out. Any answers saved before the deadline were scored automatically.",
    };
  }
  if (passed) {
    return {
      icon: Trophy,
      tone: "border-primary/15 bg-primary-soft text-primary",
      title: "Congratulations — you passed",
      message:
        "You met the passing mark for the Pakistani Culture Quiz. A great showing.",
    };
  }
  return {
    icon: XCircle,
    tone: "border-accent/30 bg-accent-soft/60 text-primary-deep",
    title: "Keep exploring",
    message:
      "You didn't reach the passing mark this time. Review the topics and try again when you're ready.",
  };
}

export default async function ResultPage({ params }: Props) {
  const { id } = await params;
  const identity = await readSessionIdentity();

  if (!identity || identity.sessionId !== id) {
    notFound();
  }

  const session = await prisma.quizSession.findUnique({
    where: { id },
    include: { quiz: true },
  });

  if (!session || !tokensMatch(identity.token, session.tokenHash)) {
    notFound();
  }

  await ensureFinalized(session.id, session.quiz);
  const fresh = await prisma.quizSession.findUnique({
    where: { id },
    include: { quiz: true },
  });
  if (!fresh) notFound();

  if (fresh.status === "ACTIVE") {
    notFound();
  }

  const result = await getResultPayload(fresh);
  const status = StatusBlock({ status: result.status, passed: result.passed });
  const Icon = status.icon;

  const stats = [
    { label: "Correct", value: String(result.correct), tone: "text-primary" },
    { label: "Incorrect", value: String(result.incorrect), tone: "text-danger" },
    { label: "Unanswered", value: String(result.unanswered), tone: "text-ink-muted" },
    { label: "Time taken", value: formatSeconds(result.timeTakenSeconds), tone: "text-primary-deep" },
    { label: "Pass mark", value: String(result.passingScore), tone: "text-primary-deep" },
    { label: "Violations", value: String(result.violationCount), tone: "text-ink-muted" },
  ];

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4 sm:px-8">
          <BrandMark />
          <p className="text-sm text-ink-muted">Quiz result</p>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl px-6 py-10 sm:px-8 sm:py-14">
        <h1 className="sr-only">Quiz result</h1>
        <div className={`rounded-card border px-5 py-4 ${status.tone}`}>
          <div className="flex gap-4">
            <Icon className="mt-0.5 h-6 w-6 shrink-0" />
            <div>
              <p className="font-semibold">{status.title}</p>
              <p className="mt-1 text-sm leading-6 opacity-90">{status.message}</p>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <Card className="overflow-hidden">
            <CardContent className="p-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
                Your score
              </p>
              <div className="mt-6 flex items-end gap-3">
                <span className="font-display text-7xl font-semibold tabular text-primary-deep">
                  {result.score}
                </span>
                <span className="mb-3 text-2xl font-medium text-ink-muted">/ 100</span>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Badge variant={result.passed && !result.invalidated ? "default" : "muted"}>
                  {result.percentage}%
                </Badge>
                <Badge variant={result.passed && !result.invalidated ? "accent" : "danger"}>
                  {result.invalidated ? "Invalidated" : result.passed ? "Passed" : "Not passed"}
                </Badge>
                <Badge variant="muted">{result.status}</Badge>
              </div>

              <p className="mt-8 text-sm leading-7 text-ink-muted">
                Score is based on {result.totalQuestions} questions × {result.marksPerQuestion} marks.
                Correct answers are verified on the server.
                {result.invalidated
                  ? " Invalidated attempts receive a score of 0."
                  : ""}
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild>
                  <Link href="/rules">
                    <RotateCcw className="h-4 w-4" />
                    Retake quiz
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/">Back to home</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
                Summary
              </p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-control border border-line bg-canvas/60 px-4 py-4"
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                      {stat.label}
                    </p>
                    <p className={`mt-2 font-display text-3xl font-semibold tabular ${stat.tone}`}>
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-xs leading-5 text-ink-muted">
                For fairness, correct answers and explanations are not shown after the attempt.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
