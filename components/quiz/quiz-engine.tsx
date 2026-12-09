"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LoaderCircle,
  ShieldAlert,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { cn, formatSeconds } from "@/lib/utils";

type Question = {
  id: string;
  order: number;
  category: string;
  questionText: string;
  options: string[];
};

type SessionPayload = {
  sessionId: string;
  status: string;
  startedAt: string;
  expiresAt: string;
  serverNow: string;
  durationSeconds: number;
  totalQuestions: number;
  marksPerQuestion: number;
  passingScore: number;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  remainingTabSwitches: number;
  remainingFullscreenExits: number;
  questions?: Question[];
  answers?: Record<string, number>;
  resultUrl?: string;
};

type Phase = "loading" | "active" | "submitting" | "warning" | "invalidated" | "expired" | "error";

type ViolationDialogState = {
  title: string;
  message: string;
  blocking: boolean;
} | null;

const OPTION_LABELS = ["A", "B", "C", "D"] as const;

function categoryLabel(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

function getCsrf(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)qz_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function postJson<T>(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: T | null }> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-quiz-csrf": getCsrf(),
    },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as T | null;
  return { ok: response.ok, status: response.status, data };
}

export function QuizEngine() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("loading");
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSubmitDialog, setShowSubmitDialog] = useState(false);
  const [warning, setWarning] = useState<ViolationDialogState>(null);

  const sessionRef = useRef<SessionPayload | null>(null);
  const phaseRef = useRef<Phase>("loading");
  const answersRef = useRef<Record<string, number>>({});
  const submittedRef = useRef(false);
  const seenEventIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const progressPercent = useMemo(
    () => (questions.length === 0 ? 0 : (answeredCount / questions.length) * 100),
    [answeredCount, questions.length],
  );
  const currentQuestion = questions[currentIndex];
  const unansweredCount = Math.max(0, questions.length - answeredCount);

  const goToResult = useCallback(
    (sessionId: string) => {
      router.replace(`/result/${sessionId}`);
    },
    [router],
  );

  const finalizeAsInvalidated = useCallback((sessionId: string) => {
    submittedRef.current = true;
    setPhase("invalidated");
    setWarning({
      title: "Attempt invalidated",
      message:
        "A repeated security violation was detected. Your attempt has been invalidated and cannot continue.",
      blocking: true,
    });
    window.setTimeout(() => goToResult(sessionId), 1800);
  }, [goToResult]);

  const doSubmit = useCallback(
    async (reason: "user" | "timeout") => {
      const current = sessionRef.current;
      if (!current || submittedRef.current) return;
      submittedRef.current = true;
      setPhase("submitting");
      setShowSubmitDialog(false);

      const { ok, data } = await postJson<{
        sessionId?: string;
        resultUrl?: string;
        error?: { code?: string; message?: string; resultUrl?: string };
      }>("/api/quiz/submit", { reason });

      const resultSessionId =
        data?.sessionId ?? current.sessionId;
      const resultUrl =
        data?.resultUrl ?? data?.error?.resultUrl ?? `/result/${resultSessionId}`;

      if (ok || data?.error?.code === "DUPLICATE_SUBMISSION") {
        router.replace(resultUrl);
        return;
      }

      submittedRef.current = false;
      setPhase("active");
      setSaveError(data?.error?.message ?? "Submission failed. Your saved answers are safe — please try again.");
    },
    [router],
  );

  useEffect(() => {
    const sessionId = window.sessionStorage.getItem("qz_session_id");
    if (!sessionId) {
      router.replace("/rules");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/quiz/session/${sessionId}`, {
          cache: "no-store",
        });
        const data = (await response.json().catch(() => null)) as
          | SessionPayload
          | { error?: { message?: string } }
          | null;

        if (cancelled) return;

        if (!response.ok || !data || !("sessionId" in data)) {
          const message =
            data && "error" in data
              ? data.error?.message ?? "Could not load your quiz session."
              : "Could not load your quiz session.";
          setError(message);
          setPhase("error");
          return;
        }

        const payload = data as SessionPayload;

        if (payload.status !== "ACTIVE") {
          router.replace(payload.resultUrl ?? `/result/${payload.sessionId}`);
          return;
        }

        const serverNow = new Date(payload.serverNow).getTime();
        const expiresAt = new Date(payload.expiresAt).getTime();
        const offset = serverNow - Date.now();

        setSession(payload);
        setQuestions(payload.questions ?? []);
        setAnswers(payload.answers ?? {});
        setTimeLeftMs(Math.max(0, expiresAt - (Date.now() + offset)));
        // store offset in ref via closure below
        (window as Window & { __qzOffset?: number }).__qzOffset = offset;
        setPhase("active");
      } catch {
        if (!cancelled) {
          setError("We couldn't connect to the quiz server. Please check your connection and try again.");
          setPhase("error");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (phase !== "active" || !session) return;

    const tick = () => {
      const offset = (window as Window & { __qzOffset?: number }).__qzOffset ?? 0;
      const remaining = new Date(session.expiresAt).getTime() - (Date.now() + offset);
      const clamped = Math.max(0, remaining);
      setTimeLeftMs(clamped);
      if (clamped <= 0 && !submittedRef.current) {
        setPhase("expired");
        void doSubmit("timeout");
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase, session, doSubmit]);

  const reportViolation = useCallback(
    async (type: string, metadata?: Record<string, unknown>) => {
      const current = sessionRef.current;
      if (!current || phaseRef.current !== "active" || submittedRef.current) return;

      const eventId = crypto.randomUUID();
      if (seenEventIds.current.has(eventId)) return;
      seenEventIds.current.add(eventId);

      const { data } = await postJson<{
        status?: string;
        invalidated?: boolean;
        remainingTabSwitches?: number;
        remainingFullscreenExits?: number;
        violationCount?: number;
        tabSwitchCount?: number;
        fullscreenExitCount?: number;
      }>("/api/quiz/violation", { eventId, type, metadata });

      if (!data) return;

      setSession((prev) =>
        prev
          ? {
              ...prev,
              status: data.status ?? prev.status,
              violationCount: data.violationCount ?? prev.violationCount,
              tabSwitchCount: data.tabSwitchCount ?? prev.tabSwitchCount,
              fullscreenExitCount:
                data.fullscreenExitCount ?? prev.fullscreenExitCount,
              remainingTabSwitches:
                data.remainingTabSwitches ?? prev.remainingTabSwitches,
              remainingFullscreenExits:
                data.remainingFullscreenExits ?? prev.remainingFullscreenExits,
            }
          : prev,
      );

      if (data.invalidated || data.status === "INVALIDATED") {
        finalizeAsInvalidated(current.sessionId);
        return;
      }

      if (type === "TAB_SWITCH") {
        setWarning({
          title: "Security warning",
          message: `You left the quiz tab. This is warning ${Math.max(0, 2 - (data.remainingTabSwitches ?? 0))} of 2. Leaving again will invalidate this attempt.`,
          blocking: false,
        });
      } else if (type === "FULLSCREEN_EXIT") {
        setWarning({
          title: "Fullscreen warning",
          message: `You exited fullscreen. This is warning ${Math.max(0, 2 - (data.remainingFullscreenExits ?? 0))} of 2. Exiting again will invalidate this attempt.`,
          blocking: false,
        });
      }
    },
    [finalizeAsInvalidated],
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        void reportViolation("TAB_SWITCH", { hidden: true });
      }
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        void reportViolation("FULLSCREEN_EXIT", { fullscreen: false });
      }
    };
    const onCopy = (event: ClipboardEvent) => {
      if (phaseRef.current !== "active") return;
      event.preventDefault();
      void reportViolation("COPY");
    };
    const onCut = (event: ClipboardEvent) => {
      if (phaseRef.current !== "active") return;
      event.preventDefault();
      void reportViolation("CUT");
    };
    const onPaste = (event: ClipboardEvent) => {
      if (phaseRef.current !== "active") return;
      event.preventDefault();
      void reportViolation("PASTE");
    };
    const onContextMenu = (event: MouseEvent) => {
      if (phaseRef.current !== "active") return;
      event.preventDefault();
      void reportViolation("CONTEXT_MENU");
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (phaseRef.current !== "active") return;
      const key = event.key.toLowerCase();
      const blocked =
        key === "f12" ||
        (event.ctrlKey && event.shiftKey && ["i", "j", "c"].includes(key)) ||
        (event.ctrlKey && ["u", "s", "p"].includes(key)) ||
        (event.metaKey && event.altKey && ["i", "j", "c"].includes(key));
      if (blocked) {
        event.preventDefault();
        void reportViolation("DEVTOOLS_SHORTCUT", { key });
      }
    };
    const onOffline = () => {
      setOffline(true);
      void reportViolation("NETWORK_OFFLINE");
    };
    const onOnline = () => {
      setOffline(false);
      void reportViolation("NETWORK_ONLINE");
    };

    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("paste", onPaste);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [reportViolation]);

  async function selectOption(questionId: string, optionIndex: number) {
    if (phaseRef.current !== "active" || submittedRef.current) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
    setSaveError(null);
    setSaving(true);

    const { ok, data } = await postJson<{
      ok?: boolean;
      error?: { code?: string; message?: string; resultUrl?: string };
    }>("/api/quiz/answer", { questionId, selectedOption: optionIndex });

    setSaving(false);

    if (!ok) {
      if (data?.error?.code === "SESSION_EXPIRED" || data?.error?.code === "SESSION_FINALIZED") {
        const sid = sessionRef.current?.sessionId;
        if (sid) router.replace(data.error.resultUrl ?? `/result/${sid}`);
        return;
      }
      setSaveError(data?.error?.message ?? "Answer could not be saved. Please try again.");
    }
  }

  if (phase === "loading") {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10 sm:px-8">
        <div className="animate-pulse space-y-6">
          <div className="h-6 w-48 rounded bg-primary/10" />
          <div className="h-3 w-full rounded bg-primary/10" />
          <div className="h-80 rounded-card bg-primary/10" />
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 sm:px-8">
        <Card>
          <CardContent className="p-8">
            <ShieldAlert className="h-10 w-10 text-danger" />
            <h1 className="mt-4 font-display text-2xl font-semibold text-primary-deep">
              Could not load the quiz
            </h1>
            <p className="mt-2 text-sm leading-6 text-ink-muted">{error}</p>
            <div className="mt-6 flex gap-3">
              <Button onClick={() => window.location.reload()}>Try again</Button>
              <Button variant="outline" onClick={() => router.push("/rules")}>
                Back to rules
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const timeWarning = timeLeftMs <= 60_000;

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3 sm:px-8">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
              Pakistani Culture Quiz
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              Question <span className="font-semibold text-ink">{currentIndex + 1}</span> of {questions.length}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {(session?.violationCount ?? 0) > 0 ? (
              <Badge variant="warning" className="hidden sm:inline-flex">
                <AlertTriangle className="mr-1 h-3.5 w-3.5" />
                {session?.violationCount} flag{session?.violationCount === 1 ? "" : "s"}
              </Badge>
            ) : null}
            <div
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold tabular",
                timeWarning
                  ? "border-warning/30 bg-warning-soft text-warning"
                  : "border-primary/15 bg-primary/5 text-primary-deep",
              )}
              aria-live="polite"
            >
              <Clock3 className="h-4 w-4" />
              <span>{formatSeconds(Math.ceil(timeLeftMs / 1000))}</span>
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-6 pb-3 sm:px-8">
          <Progress value={progressPercent} aria-label="Quiz progress" />
        </div>
      </header>

      <main id="main" className="mx-auto grid max-w-6xl gap-6 px-6 py-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:py-8">
        <div className="space-y-5">
          {offline ? (
            <Alert variant="warning">
              <div className="flex gap-3">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
                <p>You&apos;re offline. Your saved answers are kept. Reconnect before submitting.</p>
              </div>
            </Alert>
          ) : null}
          {saveError ? <Alert variant="danger">{saveError}</Alert> : null}

          {currentQuestion ? (
            <Card className="no-select">
              <CardContent className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center gap-3">
                  <Badge variant="accent">{categoryLabel(currentQuestion.category)}</Badge>
                  <span className="text-xs font-medium uppercase tracking-[0.16em] text-ink-muted">
                    Question {currentQuestion.order}
                  </span>
                  {answers[currentQuestion.id] !== undefined ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Answered
                    </span>
                  ) : null}
                </div>

                <h1 className="mt-5 font-display text-2xl font-semibold leading-snug text-primary-deep sm:text-[2rem]">
                  {currentQuestion.questionText}
                </h1>

                <div className="mt-8 space-y-3" role="radiogroup" aria-label={`Question ${currentQuestion.order} options`}>
                  {currentQuestion.options.map((option, optionIndex) => {
                    const selected = answers[currentQuestion.id] === optionIndex;
                    return (
                      <button
                        key={`${currentQuestion.id}-${optionIndex}`}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={phase !== "active"}
                        onClick={() => void selectOption(currentQuestion.id, optionIndex)}
                        className={cn(
                          "flex w-full items-start gap-4 rounded-control border px-4 py-4 text-left transition-colors",
                          selected
                            ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                            : "border-line bg-white hover:border-primary/25 hover:bg-canvas",
                          phase !== "active" && "opacity-70",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold",
                            selected
                              ? "border-primary bg-primary text-white"
                              : "border-accent/40 bg-accent-soft/40 text-primary-deep",
                          )}
                        >
                          {OPTION_LABELS[optionIndex]}
                        </span>
                        <span className="pt-1 text-sm leading-6 text-ink sm:text-base">
                          {option}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={() => setCurrentIndex((value) => Math.max(0, value - 1))}
              disabled={currentIndex === 0 || phase !== "active"}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>

            {currentIndex < questions.length - 1 ? (
              <Button
                onClick={() =>
                  setCurrentIndex((value) => Math.min(questions.length - 1, value + 1))
                }
                disabled={phase !== "active"}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                variant="accent"
                onClick={() => setShowSubmitDialog(true)}
                disabled={phase !== "active"}
              >
                Submit Quiz
              </Button>
            )}
          </div>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardContent className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
                Progress
              </p>
              <div className="mt-4 flex items-end justify-between gap-4">
                <div>
                  <p className="font-display text-3xl font-semibold tabular text-primary-deep">
                    {answeredCount}/{questions.length}
                  </p>
                  <p className="mt-1 text-sm text-ink-muted">questions answered</p>
                </div>
                <p className="text-sm font-medium text-ink-muted">{Math.round(progressPercent)}%</p>
              </div>
              <div className="mt-5 grid grid-cols-5 gap-2">
                {questions.map((question, index) => {
                  const isCurrent = index === currentIndex;
                  const isAnswered = answers[question.id] !== undefined;
                  return (
                    <button
                      key={question.id}
                      type="button"
                      onClick={() => setCurrentIndex(index)}
                      className={cn(
                        "flex h-10 items-center justify-center rounded-lg border text-sm font-semibold transition-colors",
                        isCurrent && "border-accent bg-accent-soft text-primary-deep ring-1 ring-accent/40",
                        !isCurrent && isAnswered && "border-primary/20 bg-primary text-white",
                        !isCurrent && !isAnswered && "border-line bg-white text-ink-muted hover:border-primary/25",
                      )}
                      aria-label={`Go to question ${index + 1}${isAnswered ? ", answered" : ", unanswered"}`}
                      aria-current={isCurrent ? "true" : undefined}
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>
              <div className="mt-5 flex flex-wrap gap-3 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded bg-primary" />Answered</span>
                <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded border border-accent bg-accent-soft" />Current</span>
                <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded border border-line bg-white" />Unanswered</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
                Submission
              </p>
              <p className="mt-3 text-sm leading-6 text-ink-muted">
                {unansweredCount === 0
                  ? "All questions are answered. You can submit when ready."
                  : `${unansweredCount} question${unansweredCount === 1 ? "" : "s"} still unanswered.`}
              </p>
              <Button
                className="mt-4 w-full"
                variant="accent"
                onClick={() => setShowSubmitDialog(true)}
                disabled={phase !== "active"}
              >
                {saving ? "Saving…" : "Review & Submit"}
              </Button>
              <p className="mt-3 text-xs leading-5 text-ink-muted">
                Submission is final. Your score is calculated on the server.
              </p>
            </CardContent>
          </Card>
        </aside>
      </main>

      {showSubmitDialog && phase === "active" ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary-deep/35 px-6 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="Confirm submission">
          <div className="w-full max-w-md rounded-[1.25rem] border border-line bg-surface p-6 shadow-raised">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">Confirm submission</p>
            <h2 className="mt-3 font-display text-2xl font-semibold text-primary-deep">Submit your quiz?</h2>
            <p className="mt-3 text-sm leading-6 text-ink-muted">
              {unansweredCount === 0
                ? "You have answered all 20 questions."
                : `You have ${unansweredCount} unanswered question${unansweredCount === 1 ? "" : "s"}. Unanswered questions score 0.`}
            </p>
            <p className="mt-2 text-sm leading-6 text-ink-muted">After submitting, you cannot change your answers.</p>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setShowSubmitDialog(false)}>Go back</Button>
              <Button variant="default" onClick={() => void doSubmit("user")}>Submit quiz</Button>
            </div>
          </div>
        </div>
      ) : null}

      {warning ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary-deep/40 px-6 backdrop-blur-[2px]" role="alertdialog" aria-modal="true" aria-label={warning.title}>
          <div className="w-full max-w-md rounded-[1.25rem] border border-line bg-surface p-6 shadow-raised">
            <div className={cn("flex h-12 w-12 items-center justify-center rounded-xl", warning.blocking ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}>
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-semibold text-primary-deep">{warning.title}</h2>
            <p className="mt-3 text-sm leading-6 text-ink-muted">{warning.message}</p>
            <div className="mt-6 flex justify-end">
              {warning.blocking ? (
                <Button onClick={() => session && goToResult(session.sessionId)}>View result</Button>
              ) : (
                <Button onClick={() => setWarning(null)}>Return to quiz</Button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {(phase === "submitting" || phase === "expired") ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-canvas/70 backdrop-blur-sm" aria-live="polite">
          <div className="rounded-card border border-line bg-surface px-8 py-6 text-center shadow-raised">
            <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-primary" />
            <p className="mt-4 font-medium text-primary-deep">
              {phase === "expired" ? "Time is up. Submitting your answers…" : "Submitting your quiz…"}
            </p>
            <p className="mt-1 text-sm text-ink-muted">Please wait.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
