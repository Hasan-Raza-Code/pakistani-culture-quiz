"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
        Something went wrong
      </p>
      <h1 className="mt-3 font-display text-4xl font-semibold text-primary-deep">
        We hit an unexpected error
      </h1>
      <p className="mt-4 text-sm leading-7 text-ink-muted">
        Please try again. If you were in the middle of a quiz, your saved answers are still on the server.
      </p>
      <Button className="mt-8" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
