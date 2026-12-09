import * as React from "react";
import { cn } from "@/lib/utils";

type AlertVariant = "default" | "danger" | "warning" | "success";

const styles: Record<AlertVariant, string> = {
  default: "border-primary/15 bg-primary/5 text-primary-deep",
  danger: "border-danger/20 bg-danger-soft text-danger",
  warning: "border-warning/25 bg-warning-soft text-warning",
  success: "border-primary/15 bg-primary-soft text-primary-deep",
};

export function Alert({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { variant?: AlertVariant }) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-control border px-4 py-3 text-sm leading-6",
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}
