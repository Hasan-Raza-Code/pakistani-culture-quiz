"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, LoaderCircle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert } from "@/components/ui/alert";

const RULES = [
  "The quiz contains 20 multiple-choice questions.",
  "Each question carries 5 marks. Total marks are 100.",
  "Total duration is 15 minutes. The timer starts when you begin.",
  "Only one option can be selected for each question.",
  "Switching browser tabs or windows is monitored.",
  "Exiting fullscreen is monitored.",
  "Copy, paste, cut and right-click are disabled during the quiz.",
  "Repeated security violations can invalidate your attempt.",
  "Refreshing the page does not reset the timer or lose saved answers.",
  "Quiz submission is final. Your score is calculated on the server.",
];

async function requestFullscreenBestEffort(): Promise<void> {
  if (typeof document === "undefined") return;
  const root = document.documentElement as HTMLElement & {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => Promise<void>;
  };
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
  if (!request) return;
  try {
    await request.call(root);
  } catch {
    // Best-effort: unsupported or denied. The quiz still starts.
  }
}

export function StartPanel() {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStart() {
    setError(null);
    setLoading(true);

    try {
      await requestFullscreenBestEffort();

      const response = await fetch("/api/quiz/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-quiz-csrf": "start",
        },
        body: JSON.stringify({ acceptRules: true }),
      });

      const data = (await response.json().catch(() => null)) as
        | { sessionId?: string; error?: { message?: string } }
        | null;

      if (!response.ok || !data?.sessionId) {
        throw new Error(
          data?.error?.message ?? "Could not start the quiz. Please try again.",
        );
      }

      window.sessionStorage.setItem("qz_session_id", data.sessionId);
      router.push("/quiz");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the quiz.");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="rounded-[1.25rem] border border-line bg-surface p-6 shadow-card sm:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
          Before you begin
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-primary-deep sm:text-4xl">
          Quiz rules
        </h1>
        <p className="mt-3 text-sm leading-7 text-ink-muted">
          Please read these rules carefully. The timer starts as soon as you begin and cannot
          be paused or reset.
        </p>

        <ol className="mt-8 space-y-4">
          {RULES.map((rule, index) => (
            <li key={rule} className="flex gap-4 text-sm leading-6 text-ink">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-primary-deep">
                {index + 1}
              </span>
              <span className="pt-0.5">{rule}</span>
            </li>
          ))}
        </ol>

        <div className="mt-8 rounded-control border border-warning/20 bg-warning-soft/50 px-4 py-3 text-sm text-warning">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Security monitoring is active during the quiz. It helps keep the attempt fair,
              but it cannot make browser-based cheating impossible.
            </p>
          </div>
        </div>

        {error ? (
          <Alert variant="danger" className="mt-6">
            <div className="flex gap-3">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Could not start the quiz</p>
                <p className="mt-1 text-danger/90">{error}</p>
              </div>
            </div>
          </Alert>
        ) : null}

        <label className="mt-8 flex cursor-pointer items-start gap-3 rounded-control border border-line bg-canvas px-4 py-4">
          <Checkbox
            checked={accepted}
            onCheckedChange={(value) => setAccepted(value === true)}
            aria-label="I have read and accept the rules"
            className="mt-0.5"
          />
          <span className="text-sm leading-6 text-ink">
            I have read and accept the rules. I understand the timer will start immediately.
          </span>
        </label>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            size="lg"
            onClick={handleStart}
            disabled={!accepted || loading}
            className="min-w-52"
          >
            {loading ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Starting…
              </>
            ) : (
              "Start Quiz & Enter Fullscreen"
            )}
          </Button>
          <p className="text-xs leading-5 text-ink-muted">
            Fullscreen is requested when you start. If your browser blocks it, you can still continue.
          </p>
        </div>
      </div>
    </div>
  );
}
