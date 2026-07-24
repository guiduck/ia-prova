import type { ReactNode } from "react";

export type StatusBadgeTone = "neutral" | "good" | "warn";

export type StatusBadgeProps = {
  tone?: StatusBadgeTone;
  children: ReactNode;
};
